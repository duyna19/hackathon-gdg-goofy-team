"use client";
// PROTOTYPE - thanh chuyển phiên bản, không thuộc thiết kế đang xem.
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Lich } from "./chung";

export function PrototypeSwitcher({ ds, dang, lich }: { ds: { key: string; ten: string }[]; dang: string; lich: Lich }) {
  const router = useRouter();
  const path = usePathname();
  const i = Math.max(0, ds.findIndex((d) => d.key === dang));
  const toi = (b: number) => router.replace(`${path}?variant=${ds[(i + b + ds.length) % ds.length].key}`, { scroll: false });
  useEffect(() => {
    const nghe = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) return;
      if (e.key === "ArrowLeft") toi(-1);
      if (e.key === "ArrowRight") toi(1);
    };
    window.addEventListener("keydown", nghe);
    return () => window.removeEventListener("keydown", nghe);
  });
  if (process.env.NODE_ENV === "production") return null;
  const nut = "grid h-10 w-10 place-items-center rounded-full text-lg hover:bg-white/15";
  return (
    <div className="fixed inset-x-0 bottom-3 z-50 flex flex-col items-center gap-2 px-3">
      {lich.vuaLam && (
        <div role="status" className="flex max-w-full items-center gap-3 rounded-md bg-(--giay) px-4 py-2 text-sm shadow-lg ring-1 ring-(--ke)">
          <span className="truncate">{lich.vuaLam}</span>
          <button onClick={lich.hoanTac} className="shrink-0 font-semibold text-(--muc) underline underline-offset-2">Hoàn tác</button>
        </div>
      )}
      <div className="flex items-center rounded-full bg-black px-1 text-white shadow-xl">
        <button aria-label="Phiên bản trước" onClick={() => toi(-1)} className={nut}>←</button>
        <span className="min-w-36 text-center text-sm">
          <b>{ds[i].key}</b> {ds[i].ten}
          <span className="block text-[11px] leading-tight text-white/70">Bản thử, dữ liệu giả lập</span>
        </span>
        <button aria-label="Phiên bản sau" onClick={() => toi(1)} className={nut}>→</button>
        <button onClick={lich.lamLai} className="mr-2 rounded-full px-2 py-1 text-xs text-white/80 hover:bg-white/15">Làm lại</button>
      </div>
    </div>
  );
}
