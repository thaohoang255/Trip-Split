import { Nunito } from "next/font/google";
import "./globals.css";

// Nunito: chữ bo tròn, có đủ bộ chữ tiếng Việt. Tự host font qua next/font: không gọi Google lúc tải trang, chữ không bị nhảy khi font về
const nunito = Nunito({
  subsets: ["latin", "vietnamese"],
  // Nunito là font biến thiên (variable): một file chứa mọi độ đậm, không cần liệt kê weight
  variable: "--font-sans",
  display: "swap",
});

export const metadata = {
  title: "TripSplit — Chia tiền du lịch nhóm",
  description: "Nhập khoản chi chung, app tự tính ai nợ ai khi kết thúc chuyến đi",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi" className={nunito.variable}>
      <body>{children}</body>
    </html>
  );
}
