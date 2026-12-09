-- TripSplit: chỉ ĐỌC, không đổi gì. Chạy khi file 01/02 báo "Dừng", rồi gửi kết quả cho Claude.
select table_name, column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
 order by table_name, ordinal_position;
