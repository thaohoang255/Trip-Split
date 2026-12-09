-- TripSplit: dọn chuyến thử bị bỏ quên
-- Chạy MỘT lần trong Supabase > SQL Editor. File này CHƯA xóa gì: chỉ tạo hàm dọn và bảng nhật ký.
--
-- Một chuyến bị coi là "chuyến thử bị bỏ quên" khi CẢ BA điều sau đều đúng:
--   1. Có 0 hoặc 1 khoản (khoản chi + trả nợ).
--   2. Không ai đụng tới trong 6 tháng: tạo từ hơn 6 tháng trước VÀ khoản gần nhất (nếu có) cũng hơn 6 tháng.
--   3. Không nằm trong bảng nào khác ngoài entries/members (vd ai đó đã Lưu chuyến vào tài khoản Google).
--      Bảng nào có cột trip_id đều được tính, nên thêm bảng mới sau này cũng tự được giữ an toàn.
--
-- Cách dùng:
--   select * from public.cleanup_test_trips();       -- XEM danh sách sẽ bị xóa, không xóa gì
--   select * from public.cleanup_test_trips(true);   -- xóa thật, và ghi vào bảng trip_cleanup_log
--   select * from public.trip_cleanup_log order by deleted_at desc;   -- xem những gì đã xóa

begin;

-- 1) Kiểm tra trước: bảng không đúng như giả định thì dừng, không đổi gì
do $$
declare missing text := '';
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips'   and column_name='created_at') then missing := missing || ' trips.created_at'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='entries' and column_name='trip_id')    then missing := missing || ' entries.trip_id';  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='entries' and column_name='created_at') then missing := missing || ' entries.created_at'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='members' and column_name='trip_id')    then missing := missing || ' members.trip_id';  end if;
  if missing <> '' then
    raise exception 'Dừng: không thấy cột%. Chưa đổi gì. Chạy file 00-inspect.sql và gửi kết quả cho Claude.', missing;
  end if;
end $$;

-- 2) Nhật ký những chuyến đã xóa (chỉ admin xem được trong dashboard)
create table if not exists public.trip_cleanup_log (
  code            text,
  name            text,
  trip_created_at timestamptz,
  entry_count     int,
  deleted_at      timestamptz not null default now()
);
alter table public.trip_cleanup_log enable row level security;  -- không có policy = app không đọc được

-- 3) Hàm dọn. Mặc định chỉ XEM; truyền true mới xóa.
create or replace function public.cleanup_test_trips(p_delete boolean default false)
returns table (code text, name text, created_at timestamptz, last_activity timestamptz, entry_count int)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_keep text := '';
  r record;
begin
  -- Chuyến có mặt ở bảng khác (lưu vào tài khoản, ...) thì giữ lại
  for r in
    select c.table_name
      from information_schema.columns c
      join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
     where c.table_schema = 'public' and c.column_name = 'trip_id' and tb.table_type = 'BASE TABLE'
       and c.table_name not in ('entries', 'members')
  loop
    v_keep := v_keep || format(' and not exists (select 1 from public.%I x where x.trip_id = t.id)', r.table_name);
  end loop;

  drop table if exists _tripsplit_cleanup;
  execute format($q$
    create temp table _tripsplit_cleanup on commit drop as
    select t.id,
           t.code::text  as code,
           t.name::text  as name,
           t.created_at  as created_at,
           coalesce(max(e.created_at), t.created_at) as last_activity,
           count(e.trip_id)::int as entry_count
      from public.trips t
      left join public.entries e on e.trip_id = t.id
     where t.created_at < now() - interval '6 months' %s
     group by t.id
    having count(e.trip_id) <= 1
       and coalesce(max(e.created_at), t.created_at) < now() - interval '6 months'
  $q$, v_keep);

  if p_delete then
    insert into public.trip_cleanup_log (code, name, trip_created_at, entry_count)
      select code, name, created_at, entry_count from _tripsplit_cleanup;
    delete from public.entries where trip_id in (select id from _tripsplit_cleanup);
    delete from public.members where trip_id in (select id from _tripsplit_cleanup);
    delete from public.trips   where id      in (select id from _tripsplit_cleanup);
  end if;

  return query select code, name, created_at, last_activity, entry_count from _tripsplit_cleanup order by created_at;
end $$;

-- Không ai gọi được từ app hay từ link chuyến đi, chỉ admin trong SQL Editor và lịch tự chạy
revoke all on function public.cleanup_test_trips(boolean) from public, anon, authenticated;

commit;
