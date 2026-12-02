import type { Metadata } from "next";
import "./globals.css";
import "./storefront.css";

export const metadata: Metadata = {
  title: "PhoneStore | Điện thoại & phụ kiện",
  description:
    "Tìm điện thoại, so sánh phiên bản và chọn phụ kiện tương thích. Đặt hàng trực tuyến và thanh toán khi nhận hàng.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
