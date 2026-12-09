-- TripSplit: cho hàm dọn tự chạy mỗi tháng
-- Chỉ chạy file này SAU KHI đã xem danh sách bằng:  select * from public.cleanup_test_trips();
-- và thấy đúng là toàn chuyến thử.
--
-- Cần bật pg_cron: Supabase > Database > Extensions > tìm "pg_cron" > Enable (nếu dòng dưới báo lỗi quyền).

create extension if not exists pg_cron;

-- 03:00 giờ UTC (10:00 sáng giờ Việt Nam) ngày 1 mỗi tháng. Chạy lại file này chỉ cập nhật lịch, không tạo trùng.
select cron.schedule(
  'tripsplit-cleanup-test-trips',
  '0 3 1 * *',
  $$select public.cleanup_test_trips(true)$$
);

-- Tắt lịch:   select cron.unschedule('tripsplit-cleanup-test-trips');
-- Xem lịch:   select * from cron.job;
-- Xem lần chạy: select * from cron.job_run_details order by start_time desc limit 10;
