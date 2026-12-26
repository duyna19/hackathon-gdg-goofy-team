"use client";
// PROTOTYPE - trạng thái trong bộ nhớ, không gọi máy chủ.
import { useState } from "react";
import { DU_LIEU, gioMoi, type Gio, type Muc } from "./du-lieu";

export function useLich() {
  const [muc, setMuc] = useState(DU_LIEU);
  const [truoc, setTruoc] = useState<{ muc: Muc[]; loi: string } | null>(null);
  const doi = (id: string, loi: string, f: (m: Muc) => Muc) => {
    setTruoc({ muc, loi: `${loi}: ${muc.find((m) => m.id === id)?.tieuDe}` });
    setMuc(muc.map((m) => (m.id === id ? { ...f(m), moi: false } : m)));
  };
  return {
    muc,
    vuaLam: truoc?.loi,
    duyet: (id: string) =>
      doi(id, "Đã duyệt", ({ capNhat, ...m }) => {
        if (!capNhat) return { ...m, trangThai: "approved" };
        const { trichDan, huy, ...g } = capNhat;
        return { ...m, ...(huy ? { huy } : g), trichDan: [...m.trichDan, trichDan] };
      }),
    boQua: (id: string) =>
      doi(id, "Đã bỏ qua", (m) => (m.capNhat ? { ...m, capNhat: undefined } : { ...m, trangThai: "ignored" })),
    khoiPhuc: (id: string) => doi(id, "Đã khôi phục", (m) => ({ ...m, trangThai: "pending_review" })),
    sua: (id: string, g: Gio) =>
      doi(id, "Đã sửa", (m) => (m.capNhat ? { ...m, capNhat: { ...m.capNhat, ...g } } : { ...m, ...g })),
    hoanTac: () => { if (truoc) { setMuc(truoc.muc); setTruoc(null); } },
    lamLai: () => { setMuc(DU_LIEU); setTruoc(null); },
  };
}
export type Lich = ReturnType<typeof useLich>;

export function FormSua({ m, onLuu, onHuy }: { m: Muc; onLuu: (g: Gio) => void; onHuy: () => void }) {
  const g = gioMoi(m);
  const o = "mt-1 w-full rounded-md border border-(--ke) bg-(--giay) px-2.5 py-2 text-base text-(--chu) md:text-sm";
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const v = (k: string) => (f.get(k) as string) || undefined;
        onLuu({ ngay: v("ngay"), bd: v("bd"), kt: v("kt"), diaDiem: v("diaDiem") });
      }}
    >
      <div className="grid grid-cols-2 gap-3 text-sm font-medium">
        <label className="col-span-2">{m.loai === "deadline" ? "Ngày nộp" : "Ngày"}
          <input name="ngay" type="date" defaultValue={g.ngay} className={o} /></label>
        <label>{m.loai === "deadline" ? "Giờ nộp (nếu có)" : "Bắt đầu"}
          <input name="bd" type="time" defaultValue={g.bd} className={o} /></label>
        {m.loai === "sukien" && <>
          <label>Kết thúc<input name="kt" type="time" defaultValue={g.kt} className={o} /></label>
          <label className="col-span-2">Địa điểm<input name="diaDiem" defaultValue={g.diaDiem} className={o} /></label>
        </>}
      </div>
      <div className="flex gap-2">
        <button className="rounded-md bg-(--muc) px-4 py-2 text-sm font-semibold text-white">Lưu</button>
        <button type="button" onClick={onHuy} className="rounded-md px-3 py-2 text-sm font-medium text-(--chi) hover:bg-(--ban)">Thôi</button>
      </div>
    </form>
  );
}
