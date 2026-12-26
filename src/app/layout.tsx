import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  appleWebApp: { capable: true, title: "UniFlow" },
  title: "UniFlow — Lịch học tập thông minh",
  description:
    "Gom thông báo học tập thành lịch nháp có trích dẫn nguyên văn, giúp sinh viên duyệt nhanh vào lịch chính thức.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.className}>
      <body className="min-h-dvh bg-(--ban) text-(--chu) antialiased">
        {children}
      </body>
    </html>
  );
}
