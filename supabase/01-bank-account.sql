-- TripSplit: thêm số tài khoản ngân hàng cho từng thành viên
-- Chạy MỘT lần: Supabase > SQL Editor > New query > dán cả file > Run.
-- Không sửa hàm nào đang có. Chỉ thêm 3 cột vào bảng members và 2 hàm mới.
-- Nếu bảng không đúng như giả định, file dừng ở bước kiểm tra và KHÔNG đổi gì.

begin;

-- 1) Kiểm tra trước
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'members' and column_name = 'trip_id') then
    raise exception 'Dừng: không thấy cột members.trip_id. Chưa đổi gì. Chạy file 00-inspect.sql và gửi kết quả cho Claude.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'trips' and column_name = 'code') then
    raise exception 'Dừng: không thấy cột trips.code. Chưa đổi gì. Chạy file 00-inspect.sql và gửi kết quả cho Claude.';
  end if;
end $$;

-- 2) Ba cột mới (để trống được)
alter table public.members
  add column if not exists bank_name    text,
  add column if not exists bank_account text,
  add column if not exists bank_holder  text;

alter table public.members drop constraint if exists members_bank_fields_check;
alter table public.members add constraint members_bank_fields_check check (
  (bank_account is null or bank_account ~ '^[0-9]{6,20}$')
  and (bank_name is null or char_length(bank_name) <= 60)
  and (bank_holder is null or char_length(bank_holder) <= 80)
);

-- 3) Đọc số tài khoản của cả chuyến (ai có link đều đọc được, giống mã QR)
create or replace function public.get_member_banks(p_code text)
returns table (member_id text, bank_name text, bank_account text, bank_holder text)
language sql stable security definer set search_path = public
as $$
  select m.id::text, m.bank_name, m.bank_account, m.bank_holder
  from public.members m
  join public.trips t on t.id = m.trip_id
  where t.code = p_code and m.bank_account is not null;
$$;

-- 4) Lưu / xóa số tài khoản của một người (gửi số trống = xóa)
create or replace function public.set_member_bank(
  p_code text, p_member_id text, p_bank_name text, p_bank_account text, p_bank_holder text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_acc text := nullif(regexp_replace(coalesce(p_bank_account, ''), '[^0-9]', '', 'g'), '');
begin
  update public.members m
     set bank_account = v_acc,
         bank_name    = case when v_acc is null then null else nullif(left(btrim(coalesce(p_bank_name, '')), 60), '') end,
         bank_holder  = case when v_acc is null then null else nullif(upper(left(btrim(coalesce(p_bank_holder, '')), 80)), '') end
    from public.trips t
   where t.id = m.trip_id and t.code = p_code and m.id::text = p_member_id;
  if not found then
    raise exception 'Không tìm thấy thành viên này trong chuyến';
  end if;
end $$;

revoke all on function public.get_member_banks(text) from public;
revoke all on function public.set_member_bank(text, text, text, text, text) from public;
grant execute on function public.get_member_banks(text) to anon, authenticated;
grant execute on function public.set_member_bank(text, text, text, text, text) to anon, authenticated;

commit;
