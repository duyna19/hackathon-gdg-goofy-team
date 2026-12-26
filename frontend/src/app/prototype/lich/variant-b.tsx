"use client";
// PROTOTYPE B "Lịch là nền": không có màn Lịch nháp riêng. Việc chờ duyệt là khối nét đứt nằm ngay trên lịch tuần.
import { useState } from "react";
import { FormSua, type Lich } from "./chung";
import { BAY_GIO, choDuyet, duyetDuoc, gioMoi, khiNao, khoang, nm, phut, thieu, thu, TUAN, xepTheoGap, xungDot, type Gio, type Muc } from "./du-lieu";

const CAO = 50, DAU = 7, CUOI = 21;
type Khoi = { m: Muc; g: Gio; kieu: "chinh" | "nhap" | "cu" };

export function VariantB({ lich }: { lich: Lich }) {
  const [chon, setChon] = useState<string | null>(null);
  const [ngay, setNgay] = useState(TUAN[1]);
  const cho = xepTheoGap(lich.muc.filter(choDuyet));
  const m = lich.muc.find((k) => k.id === chon);
  const mo = (k?: Muc) => { setChon(k?.id ?? null); const n = k && gioMoi(k).ngay; if (n) setNgay(n); };
  const khongNgay = cho.filter((k) => !gioMoi(k).ngay);
  const sauKhi = (f: (id: string) => void) => (id: string) => { const i = cho.findIndex((k) => k.id === id); f(id); mo(cho[i + 1]); };

  return (
    <div className="min-h-dvh bg-(--giay) pb-28">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 md:px-6">
        <h1 className="text-xl font-bold text-(--muc) md:text-2xl">Tuần 4/1 – 10/1</h1>
        <span className="order-last w-full text-sm text-(--chi) md:order-none md:w-auto">Đồng bộ lúc {BAY_GIO.gio}. <button className="font-medium text-(--muc) underline underline-offset-4">Đồng bộ ngay</button></span>
        {cho.length > 0 ? (
          <button onClick={() => mo(cho[0])} className="ml-auto rounded-md border-2 border-dashed border-(--muc) px-4 py-2 text-sm font-semibold text-(--muc) hover:bg-(--muc-nhat)">Duyệt {cho.length} việc</button>
        ) : <span className="ml-auto text-sm text-(--chi)">Không còn việc chờ duyệt</span>}
      </header>
      {khongNgay.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-(--da) px-4 py-2 text-sm md:px-6">
          <span>Chưa đặt lên lịch được vì thiếu ngày:</span>
          {khongNgay.map((k) => <button key={k.id} onClick={() => mo(k)} className="font-semibold underline underline-offset-4">{k.tieuDe}</button>)}
        </div>
      )}
      {/* điện thoại: dải ngày + một cột */}
      <div className="grid grid-cols-7 border-y border-(--ke) md:hidden">
        {TUAN.map((n) => {
          const co = cho.some((k) => gioMoi(k).ngay === n);
          return <button key={n} onClick={() => setNgay(n)} aria-pressed={n === ngay} className={`py-2 text-center text-xs ${n === ngay ? "bg-(--muc) text-white" : ""}`}>
            {thu(n).replace("Thứ ", "").replace("Chủ nhật", "CN")}<b className="block text-lg leading-tight">{Number(n.slice(8))}</b>
            <span className={`mx-auto mt-0.5 block h-0 w-5 border-t-2 border-dashed ${co ? "border-current" : "border-transparent"}`} /></button>;
        })}
      </div>
      <div className="flex">
        <div className="min-w-0 flex-1">
          <div className="md:hidden"><Luoi ngay={[ngay]} muc={lich.muc} chon={chon} mo={mo} /></div>
          <div className="hidden md:block"><Luoi ngay={TUAN} muc={lich.muc} chon={chon} mo={mo} dauCot /></div>
        </div>
        {m && choDuyet(m) && <Phieu key={m.id} m={m} lich={lich} duyet={sauKhi(lich.duyet)} boQua={sauKhi(lich.boQua)} dong={() => setChon(null)} />}
      </div>
    </div>
  );
}

function Luoi({ ngay, muc, chon, mo, dauCot }: { ngay: string[]; muc: Muc[]; chon: string | null; mo: (m: Muc) => void; dauCot?: boolean }) {
  const cot = { gridTemplateColumns: `3.25rem repeat(${ngay.length}, minmax(0,1fr))` };
  const song = muc.filter((m) => m.trangThai !== "ignored");
  return (
    <div>
      {dauCot && <div className="grid border-y border-(--ke)" style={cot}><span />
        {ngay.map((n) => <div key={n} className={`border-l border-(--ke) px-2 py-2 text-sm ${n === BAY_GIO.ngay ? "font-bold text-(--muc)" : ""}`}>{thu(n)} <b>{nm(n)}</b></div>)}</div>}
      <div className="grid min-h-9 border-b border-(--ke)" style={cot}>
        <span className="py-2 pr-2 text-right text-xs text-(--chi)">Hạn</span>
        {ngay.map((n) => <div key={n} className="space-y-1 border-l border-(--ke) p-1">
          {song.filter((m) => m.loai === "deadline" && gioMoi(m).ngay === n).map((m) => {
            const nhap = choDuyet(m);
            return <button key={m.id} disabled={!nhap} onClick={() => mo(m)} className={`block w-full px-1.5 py-1 text-left text-xs leading-snug ${nhap ? "border-2 border-dashed border-(--muc) text-(--muc) hover:bg-(--muc-nhat)" : "border-l-4 border-(--muc) bg-(--muc-nhat)"} ${chon === m.id ? "bg-(--muc-nhat)" : ""}`}>
              <b>{gioMoi(m).bd ?? `Trước ${nm(n)}`}</b> {m.tieuDe}</button>;
          })}</div>)}
      </div>
      <div className="grid" style={cot}>
        <div className="relative" style={{ height: (CUOI - DAU) * CAO }}>
          {Array.from({ length: CUOI - DAU }, (_, i) => <span key={i} className="absolute right-2 text-xs text-(--chi)" style={{ top: i * CAO + 2 }}>{DAU + i}:00</span>)}
        </div>
        {ngay.map((n) => <Cot key={n} n={n} song={song} tatCa={muc} chon={chon} mo={mo} />)}
      </div>
    </div>
  );
}

function Cot({ n, song, tatCa, chon, mo }: { n: string; song: Muc[]; tatCa: Muc[]; chon: string | null; mo: (m: Muc) => void }) {
  const khoi: Khoi[] = song.filter((m) => m.loai === "sukien").flatMap((m) => {
    const ra: Khoi[] = [];
    if (m.capNhat && !m.capNhat.huy) {
      if (m.ngay === n) ra.push({ m, g: m, kieu: "cu" });
      if (m.capNhat.ngay === n) ra.push({ m, g: m.capNhat, kieu: "nhap" });
    } else if (m.ngay === n) ra.push({ m, g: m, kieu: choDuyet(m) ? "nhap" : "chinh" });
    return ra;
  });
  return (
    <div className="relative border-l border-(--ke)" style={{ height: (CUOI - DAU) * CAO, backgroundImage: `linear-gradient(var(--ke) 1px, transparent 1px), linear-gradient(color-mix(in srgb, var(--ke) 45%, transparent) 1px, transparent 1px)`, backgroundSize: `100% ${CAO}px, 100% ${CAO / 4}px` }}>
      {n === BAY_GIO.ngay && <span className="absolute inset-x-0 z-10 border-t-2 border-(--do)" style={{ top: ((phut(BAY_GIO.gio) - DAU * 60) / 60) * CAO }} />}
      {khoi.map(({ m, g, kieu }) => {
        const d = phut(g.bd!), dai = g.kt ? phut(g.kt) - d : 60;
        const xd = kieu === "cu" ? [] : xungDot(m, tatCa);
        const lech = xd.length > 0 ? (xd.every((k) => (g.bd! + m.id) < gioMoi(k).bd! + k.id) ? { left: "2px", width: "calc(50% - 3px)" } : { left: "50%", width: "calc(50% - 2px)" }) : { left: 2, right: 2 };
        const huy = m.huy || m.capNhat?.huy;
        const k = kieu === "cu" ? "border border-(--ke) bg-white/80 text-(--chi) line-through"
          : kieu === "nhap" ? `border-2 border-dashed bg-(--giay) ${huy || xd.length ? "border-(--do) text-(--do)" : "border-(--muc) text-(--muc)"} ${g.kt ? "" : "border-b-0"}`
          : huy ? "border border-(--ke) bg-(--giay) text-(--chi) line-through" : `bg-(--muc) text-white ${xd.some((k) => !choDuyet(k)) ? "border-l-4 border-(--do)" : ""}`;
        const cho = kieu === "nhap" || kieu === "cu";
        return (
          <button key={m.id + kieu} disabled={!cho} onClick={() => mo(m)} style={{ top: ((d - DAU * 60) / 60) * CAO + 1, height: (dai / 60) * CAO - 2, ...lech }}
            className={`absolute flex flex-col items-start justify-start overflow-hidden px-1.5 py-1 text-left text-xs leading-tight ${k} ${cho ? "hover:bg-(--muc-nhat)" : ""} ${chon === m.id && kieu === "nhap" ? "ring-2 ring-(--muc) ring-offset-1" : ""}`}>
            <b className={m.capNhat?.huy ? "line-through" : ""}>{m.tieuDe}</b><span>{khoang(g)}{kieu === "nhap" && !g.kt && " – ?"}</span><span className="block">{m.capNhat?.huy ? "Báo hủy" : m.huy ? "Đã hủy" : g.diaDiem}</span>
          </button>
        );
      })}
    </div>
  );
}

function Phieu({ m, lich, duyet, boQua, dong }: { m: Muc; lich: Lich; duyet: (id: string) => void; boQua: (id: string) => void; dong: () => void }) {
  const [sua, setSua] = useState(false);
  const c = m.capNhat, g = gioMoi(m), xd = xungDot(m, lich.muc), con = thieu(m);
  return (
    <aside className="fixed inset-x-0 bottom-0 z-30 max-h-[78dvh] overflow-y-auto border-t-2 border-(--muc) bg-(--giay) p-5 pb-24 shadow-2xl md:sticky md:top-0 md:h-dvh md:max-h-none md:w-80 md:shrink-0 md:border-l md:border-t-0 md:border-(--ke) md:shadow-none">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-bold leading-snug">{m.tieuDe}</h2>
        <button aria-label="Đóng" onClick={dong} className="-mr-2 -mt-1 px-3 py-1 text-xl text-(--chi)">×</button>
      </div>
      {sua ? <div className="mt-4"><FormSua m={m} onHuy={() => setSua(false)} onLuu={(v) => { lich.sua(m.id, v); setSua(false); }} /></div> : <>
        {c && <p className="mt-2 text-(--chi) line-through">{khiNao(m, m)}, {m.diaDiem}</p>}
        <p className={`mt-1 font-semibold ${c?.huy ? "text-(--do)" : ""}`}>{c?.huy ? "Báo hủy" : khiNao(m)}{!c?.huy && g.diaDiem && `, ${g.diaDiem}`}</p>
        {xd.length > 0 && <p className="mt-3 text-sm font-medium text-(--do)">Giao giờ với {xd.map((k) => k.tieuDe).join(", ")}</p>}
        {con.length > 0 && <p className="mt-3 text-sm"><mark className="bg-(--da) px-1 text-(--chu)">Cần xem lại</mark> Chưa có {con.join(", ")}</p>}
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <button disabled={!duyetDuoc(m)} onClick={() => duyet(m.id)} className="flex-1 rounded-md bg-(--muc) px-4 py-2.5 font-semibold text-white hover:brightness-125 disabled:bg-(--ke) disabled:text-(--chi)">Duyệt</button>
          {!c?.huy && <button onClick={() => setSua(true)} className="rounded-md border border-(--ke) px-3 py-2.5 font-medium">Sửa</button>}
          <button onClick={() => boQua(m.id)} className="rounded-md px-3 py-2.5 font-medium text-(--chi) hover:bg-(--ban)">{c ? "Giữ cũ" : "Bỏ qua"}</button>
        </div>
      </>}
      <div className="mt-6 space-y-4 border-t border-(--ke) pt-4 text-sm">
        {(c ? [c.trichDan] : m.trichDan).map((t) => <div key={t.cau}><p className="text-(--chi)">{t.nguoi}, {t.nguon}{t.dan && " (dán nhanh)"}, {t.luc}</p><p className="mt-1 leading-relaxed">“{t.cau}”</p></div>)}
        <p className="text-(--chi)">AI đề xuất từ thông báo trên.</p>
      </div>
    </aside>
  );
}
