// Bảng màu "Tangerine" của TripSplit: định nghĩa MỘT lần, mọi trang dùng chung.
// Một màu nhấn duy nhất (cam) cho hành động; đỏ = phải trả, xanh lá = được nhận lại; còn lại là xám ấm.
// Thêm màu mới ở đây chứ không viết mã màu trực tiếp trong trang, để giao diện không trôi thành nhiều tông gần giống nhau.
// (app/globals.css lặp lại vài giá trị cho viền focus, chữ gợi ý và vùng bôi đen vì CSS không đọc được file JS.)

export const COLORS = {
  // Cấu trúc
  ink: "#1C1B19",       // chữ chính, nút tối, lớp phủ sau hộp thoại
  text2: "#5E5D58",     // chữ phụ, ghi chú (đạt 4.5:1 trên nền trắng và nền fill)
  white: "#FFFFFF",

  // Nhấn: chỉ một màu
  action: "#C4470A",    // CHỈ cho nút hành động chính (chữ trắng, 4.9:1), tab đang chọn, khoản đang sửa
  actionText: "#A33A07",// chữ cam trên nền cam nhạt (link, nút phụ)

  // Ý nghĩa tiền
  oweText: "#B42318",   // "phải trả" (đỏ, đạt 4.5:1)
  getText: "#137A52",   // "được nhận lại", "đã trả" (xanh lá, đạt 4.5:1)
  warn: "#F2A93B",      // chỉ biểu tượng cảnh báo trên thông báo nền tối

  // Nền
  paper: "#FFFFFF",     // nền trang
  fill: "#F4F4F1",      // nền thẻ, ô nhập trên nền trắng, chip, nút sáng
  selected: "#FCE9DC",  // cam nhạt: dòng của bạn, dòng trả nợ, nút phụ, vùng bôi đen chữ
  line: "#E4E3DE",      // đường kẻ, viền
  done: "#E8F3EC",      // xanh lá nhạt: thẻ "Đã chuyển xong" / "Bạn đã cân bằng" (chữ getText 4.7:1, text2 5.8:1)

  // Chú ý và nhãn
  attention: "#FFF3E0", // nhắc nhở, lỗi form, khung đang sửa
  tag: "#FCE9DC",       // nhãn "CHI TRƯỚC"
  tagText: "#8A3306",   // chữ trên nhãn
};

// Phẳng: không dùng bóng đổ cho thẻ. Thẻ tách khỏi trang bằng nền xám ấm (fill).
// Ô nhập / nút sáng NẰM TRONG một thẻ fill thì chuyển sang trắng: dùng var(--ctl) thay cho fill,
// và đặt "--ctl": "#fff" trên thẻ đó (CARD_TONAL bên dưới làm sẵn cả hai).
export const CTL = "var(--ctl)";
export const CARD_TONAL = { background: COLORS.fill, "--ctl": COLORS.white };
