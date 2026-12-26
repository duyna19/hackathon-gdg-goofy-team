// PROTOTYPE - dùng xong bỏ. Không đưa vào main.
import { Be_Vietnam_Pro } from "next/font/google";

const chu = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
});

// Nháp = nét chì đứt. Chính thức = mực tím. Xung đột, hủy = bút đỏ. Cần xem lại = bút dạ vàng.
const mau = {
  "--giay": "#ffffff",
  "--ban": "#eef1f8",
  "--ke": "#d5ddee",
  "--muc": "#35297d",
  "--muc-nhat": "#e7e4f7",
  "--chu": "#1d1a33",
  "--chi": "#595f78",
  "--do": "#bb2436",
  "--do-nhat": "#fdecee",
  "--da": "#ffe873",
} as React.CSSProperties;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div
      lang="vi"
      style={mau}
      className={`${chu.className} min-h-dvh bg-(--ban) text-(--chu) [font-variant-numeric:tabular-nums]`}
    >
      {children}
    </div>
  );
}
