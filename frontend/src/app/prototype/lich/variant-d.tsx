"use client";
// PROTOTYPE D "Theo mẫu": thanh biểu tượng tối bên trái, lưới tuần ở giữa, danh sách việc bên phải. Bố cục theo ảnh mẫu của nhóm.
import { useEffect, useRef, useState } from "react";
import { FormSua, type Lich } from "./chung";
import { BAY_GIO, choDuyet, duyetDuoc, gioMoi, khiNao, khoang, nm, phut, thieu, thu, TUAN, TUAN_SAU, xepTheoGap, xungDot, type Gio, type Muc } from "./du-lieu";

// --thanh: thanh trái. --dai: dải tiêu đề và cột giờ. --qua: đã qua. --nhap: chờ duyệt. --muc: chính thức, nút chính.
export const MAU_SAGE = {
  "--thanh": "#4b5548", "--dai": "#dce8d5", "--ban": "#f5f2e9", "--giay": "#fdfcf8", "--ke": "#ddd9cb",
  "--muc": "#4b5548", "--muc-nhat": "#dce8d5", "--qua": "#dce8d5", "--nhap": "#c9b99f", "--vien-nhap": "#7d6a4a",
  "--chu": "#2c332a", "--chi": "#636a5e", "--do": "#a23b29", "--do-nhat": "#f7e6e0", "--da": "#eadfc9",
} as React.CSSProperties;
export const MAU_NGOC = {
  "--thanh": "#466e73", "--dai": "#d6edea", "--ban": "#f1f8f7", "--giay": "#ffffff", "--ke": "#cfe0de",
  "--muc": "#207335", "--muc-nhat": "#d9efdc", "--qua": "#a9d9d4", "--nhap": "#6ebf49", "--vien-nhap": "#3f8a22",
  "--chu": "#1c3336", "--chi": "#4d696c", "--do": "#b3341f", "--do-nhat": "#fbe7e2", "--da": "#d3efc6",
} as React.CSSProperties;

const CAO = 58, DAU = 7, CUOI = 22;
const daQua = (g: Gio) => !!g.ngay && g.ngay + (g.kt ?? g.bd ?? "23:59") < BAY_GIO.ngay + BAY_GIO.gio;

const HINH = {
  lich: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", dan: "M8 5H5v16h14V5h-3M9 3h6v4H9zM8.5 14l2.5 2.5 4.5-5", loc: "M4 5h16l-6 8v6l-4-2v-4z",
  nguon: "M4 6h16v12H4zM4 7l8 6 8-6", chinh: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4", trai: "M14 6l-6 6 6 6", phai: "M10 6l6 6-6 6",
  tim: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20", cong: "M12 5v14M5 12h14", dong: "M7 7l10 10M17 7L7 17", lam: "M5 12a7 7 0 0 1 12-5l2 2M19 4v5h-5M19 12a7 7 0 0 1-12 5l-2-2M5 20v-5h5", tick: "M7 12.5l3.5 3.5L17 9",
};
const I = ({ h, c = "h-5 w-5" }: { h: keyof typeof HINH; c?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`${c} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={HINH[h]} /></svg>
);

export function VariantD({ lich }: { lich: Lich }) {
  const [tuan, setTuan] = useState(0);
  const [kieu, setKieu] = useState<"tuan" | "ngay">("tuan");
  const [thuMay, setThuMay] = useState(1);
  const [chon, setChon] = useState<string | null>(null);
  const [moDs, setMoDs] = useState(false); // chỉ dùng trên điện thoại
  const ngayTuan = tuan ? TUAN_SAU : TUAN;
  const ngay = ngayTuan[thuMay];
  const cho = xepTheoGap(lich.muc.filter(choDuyet));
  const dangXem = cho.find((m) => m.id === chon);
  const mo = (m?: Muc) => {
    setChon(m?.id ?? null);
    const n = m && gioMoi(m).ngay;
    if (!n) return;
    const s = TUAN_SAU.indexOf(n), t = TUAN.indexOf(n);
    if (s >= 0) { setTuan(1); setThuMay(s); } else if (t >= 0) { setTuan(0); setThuMay(t); }
  };
  const xong = (f: (id: string) => void) => (id: string) => { const i = cho.findIndex((k) => k.id === id); f(id); mo(cho[i + 1]); };
  const dich = (b: number, theoNgay: boolean) => {
    if (!theoNgay) return setTuan(Math.min(1, Math.max(0, tuan + b)));
    const v = Math.min(13, Math.max(0, tuan * 7 + thuMay + b));
    setTuan(v > 6 ? 1 : 0); setThuMay(v % 7);
  };
  const homNay = () => { setTuan(0); setThuMay(0); };
  const theoNgay = kieu === "ngay";
  const nut = "grid h-9 w-10 place-items-center hover:bg-(--muc-nhat) disabled:opacity-35";

  return (
    <div className="flex h-dvh overflow-hidden bg-(--ban) text-(--chu)">
      <nav aria-label="Chính" className="hidden w-[4.5rem] shrink-0 flex-col items-center bg-(--thanh) pb-5 text-white md:flex">
        <span className="grid h-20 place-items-center text-xl font-bold" aria-label="UniFlow">Uf</span>
        {([["lich", "Lịch"], ["dan", "Dán nhanh"], ["loc", "Đã lọc"], ["nguon", "Nguồn"]] as const).map(([h, ten], i) => (
          <button key={h} aria-current={i === 0 ? "page" : undefined} className={`flex w-full flex-col items-center gap-1 py-3 text-[11px] font-medium ${i === 0 ? "bg-black/25" : "text-white/85 hover:bg-black/10"}`}><I h={h} />{ten}</button>
        ))}
        <button className="mt-auto flex w-full flex-col items-center gap-1 py-3 text-[11px] font-medium text-white/85 hover:bg-black/10"><I h="chinh" />Cài đặt</button>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-(--ke) bg-(--giay) px-4 md:h-20 md:px-6">
          <h1 className="text-2xl md:text-[1.75rem]">Lịch</h1>
          <span className="ml-auto hidden text-sm text-(--chi) sm:block">Đồng bộ lúc {BAY_GIO.gio}</span>
          <button className="ml-auto flex h-10 items-center gap-2 rounded-full border border-(--muc) px-3 text-sm font-medium text-(--muc) hover:bg-(--muc-nhat) sm:ml-0 sm:px-4"><I h="lam" c="h-4 w-4" /><span className="sr-only sm:not-sr-only">Đồng bộ ngay</span></button>
          <button className="flex h-10 items-center gap-1.5 rounded-full bg-(--muc) px-4 text-sm font-semibold text-white hover:brightness-110 md:px-5"><I h="cong" c="h-4 w-4" />Dán nhanh</button>
        </header>
        <div className="flex min-h-0 flex-1">
          <main className="flex min-w-0 flex-1 flex-col bg-(--giay)">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-4 md:px-6 md:pt-5">
              <h2 className="mr-auto text-lg font-bold md:text-2xl">
                {!theoNgay && <span className="hidden md:inline">{nm(ngayTuan[0])} – {nm(ngayTuan[6])}/2027</span>}
                <span className={theoNgay ? "" : "md:hidden"}>{thu(ngay)}, {nm(ngay)}/2027</span>
              </h2>
              <button onClick={() => setMoDs(true)} className="rounded-full bg-(--nhap) px-4 py-2 text-sm font-semibold xl:hidden">Chờ duyệt {cho.length}</button>
              {[false, true].map((dt) => {
                const tn = dt || theoNgay, v = tn ? tuan * 7 + thuMay : tuan;
                return (
                  <div key={String(dt)} className={`${dt ? "flex md:hidden" : "hidden md:flex"} overflow-hidden rounded-full border border-(--muc) text-(--muc)`}>
                    <button aria-label={tn ? "Ngày trước" : "Tuần trước"} disabled={v === 0} onClick={() => dich(-1, tn)} className={nut}><I h="trai" c="h-4 w-4" /></button>
                    <button onClick={homNay} className="border-x border-(--muc) px-4 text-sm font-medium hover:bg-(--muc-nhat)">Hôm nay</button>
                    <button aria-label={tn ? "Ngày sau" : "Tuần sau"} disabled={v === (tn ? 13 : 1)} onClick={() => dich(1, tn)} className={nut}><I h="phai" c="h-4 w-4" /></button>
                  </div>
                );
              })}
              <select aria-label="Kiểu xem" value={kieu} onChange={(e) => setKieu(e.target.value as typeof kieu)} className="hidden h-[2.375rem] rounded-full border border-(--muc) bg-(--giay) px-4 text-sm font-medium text-(--muc) md:block">
                <option value="tuan">Xem tuần</option><option value="ngay">Xem ngày</option>
              </select>
            </div>
            <TyLe muc={lich.muc} ngay={ngayTuan} />
            <div className="min-h-0 flex-1 md:hidden"><Luoi ngay={[ngay]} dai={ngayTuan} chonNgay={(n) => setThuMay(ngayTuan.indexOf(n))} muc={lich.muc} chon={chon} mo={(m) => { mo(m); setMoDs(true); }} /></div>
            <div className="hidden min-h-0 flex-1 md:block"><Luoi ngay={theoNgay ? [ngay] : ngayTuan} dai={ngayTuan} chonNgay={theoNgay ? (n) => setThuMay(ngayTuan.indexOf(n)) : undefined} muc={lich.muc} chon={chon} mo={(m) => { mo(m); setMoDs(true); }} /></div>
          </main>
          <aside aria-label="Lịch nháp" className={`${moDs ? "fixed inset-0 z-40 block" : "hidden"} overflow-y-auto border-l border-(--ke) bg-(--ban) px-4 pb-28 pt-4 md:left-auto md:w-[23rem] xl:static xl:block xl:w-[22.5rem] xl:shrink-0`}>
            <button onClick={() => { setMoDs(false); setChon(null); }} className="mb-3 flex items-center gap-1 text-sm font-semibold text-(--muc) xl:hidden"><I h="trai" c="h-4 w-4" />Về lịch</button>
            {dangXem ? <ChiTiet key={dangXem.id} m={dangXem} lich={lich} duyet={xong(lich.duyet)} boQua={xong(lich.boQua)} ve={() => setChon(null)} /> : <DanhSach lich={lich} cho={cho} mo={mo} />}
          </aside>
        </div>
      </div>
    </div>
  );
}

function TyLe({ muc, ngay }: { muc: Muc[]; ngay: string[] }) {
  const ds = muc.filter((m) => m.trangThai !== "ignored" && ngay.includes(gioMoi(m).ngay ?? ""));
  const chinh = ds.filter((m) => !choDuyet(m) && !m.huy);
  const o = [
    { ten: "Đã qua", so: chinh.filter((m) => daQua(m)).length, mau: "var(--qua)" },
    { ten: "Chính thức", so: chinh.filter((m) => !daQua(m)).length, mau: "var(--muc)" },
    { ten: "Chờ duyệt", so: ds.filter(choDuyet).length, mau: "var(--nhap)" },
    { ten: "Đã hủy", so: ds.filter((m) => m.huy).length, mau: "var(--ke)" },
  ].filter((x) => x.so > 0);
  return (
    <div className="px-4 pb-4 pt-4 md:px-6 md:pb-6 md:pt-5">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm md:gap-x-8">
        {o.map((x) => <li key={x.ten} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15" style={{ background: x.mau }} />{x.ten} <span className="text-(--chi)">{x.so}</span></li>)}
      </ul>
      <div aria-hidden className="mt-3 flex h-2 overflow-hidden rounded-full bg-(--ban)">{o.map((x) => <span key={x.ten} style={{ flexGrow: x.so, background: x.mau }} />)}</div>
    </div>
  );
}

function Luoi({ ngay, dai, chonNgay, muc, chon, mo }: { ngay: string[]; dai: string[]; chonNgay?: (n: string) => void; muc: Muc[]; chon: string | null; mo: (m: Muc) => void }) {
  const cuon = useRef<HTMLDivElement>(null);
  const [rongCuon, setRongCuon] = useState(0); // thanh cuộn chiếm chỗ, bù vào hàng tiêu đề cho thẳng cột
  useEffect(() => {
    const e = cuon.current; if (!e) return;
    const o = new ResizeObserver(() => setRongCuon(e.offsetWidth - e.clientWidth));
    o.observe(e); return () => o.disconnect();
  }, []);
  const song = muc.filter((m) => m.trangThai !== "ignored");
  const cot = (n: number) => ({ gridTemplateColumns: `3.75rem repeat(${n}, minmax(0,1fr))` });
  const hanChot = song.filter((m) => m.loai === "deadline" && ngay.includes(gioMoi(m).ngay ?? ""));
  return (
    <div className="flex h-full flex-col">
      <div style={{ paddingRight: rongCuon }} className="shrink-0 border-y border-(--ke) bg-(--dai)">
        <div className="grid" style={chonNgay ? { gridTemplateColumns: "repeat(7, minmax(0,1fr))" } : cot(ngay.length)}>
          {!chonNgay && <span />}
          {(chonNgay ? dai : ngay).map((n) => {
            const nay = n === BAY_GIO.ngay, dang = chonNgay && n === ngay[0];
            const ruot = <><span className="block text-xs md:text-[13px]">{chonNgay ? thu(n).replace("Thứ ", "").replace("Chủ nhật", "CN") : thu(n)}</span><span className="block text-2xl leading-tight md:text-[1.75rem]">{Number(n.slice(8))}</span></>;
            const c = `border-l border-(--giay) py-1.5 text-center ${nay ? "font-bold text-(--muc) shadow-[inset_0_-4px_var(--muc)]" : ""}`;
            return chonNgay ? <button key={n} onClick={() => chonNgay(n)} aria-pressed={!!dang} className={`${c} ${dang ? "bg-(--giay)" : ""}`}>{ruot}</button> : <div key={n} className={c}>{ruot}</div>;
          })}
        </div>
      </div>
      {hanChot.length > 0 && <div style={{ paddingRight: rongCuon }} className="shrink-0 border-b border-(--ke)">
        <div className="grid" style={cot(ngay.length)}>
          <span className="bg-(--dai) py-2 pr-1.5 text-right text-[11px]">Deadline</span>
          {ngay.map((n) => <div key={n} className="space-y-1 border-l border-(--ke) p-1">
            {hanChot.filter((m) => gioMoi(m).ngay === n).map((m) => {
              const nhap = choDuyet(m);
              return <button key={m.id} disabled={!nhap} onClick={() => mo(m)} title={m.tieuDe} className={`block w-full rounded-md px-2 py-1 text-left text-xs leading-snug ${nhap ? "border border-dashed border-(--vien-nhap) bg-(--nhap) hover:brightness-95" : "bg-(--muc) text-white"} ${chon === m.id ? "ring-2 ring-(--chu)" : ""}`}><b className="block font-semibold">{m.tieuDe}</b>{gioMoi(m).bd ?? `Trước ${nm(n)}`}</button>;
            })}</div>)}
        </div>
      </div>}
      <div ref={cuon} className="min-h-0 flex-1 overflow-y-auto pb-20">
        <div className="grid" style={cot(ngay.length)}>
          <div className="relative bg-(--dai)" style={{ height: (CUOI - DAU) * CAO }}>
            {Array.from({ length: CUOI - DAU }, (_, i) => <span key={i} className="absolute right-2 text-xs" style={{ top: i * CAO + (i ? -8 : 3) }}>{String(DAU + i).padStart(2, "0")}:00</span>)}
          </div>
          {ngay.map((n) => <Cot key={n} n={n} song={song} chon={chon} mo={mo} />)}
        </div>
      </div>
    </div>
  );
}

function Cot({ n, song, chon, mo }: { n: string; song: Muc[]; chon: string | null; mo: (m: Muc) => void }) {
  const khoi = song.filter((m) => m.loai === "sukien").flatMap((m) => {
    const doi = m.capNhat && !m.capNhat.huy;
    return [
      ...(m.ngay === n && m.bd ? [{ m, g: m as Gio, cu: !!doi }] : []),
      ...(doi && m.capNhat!.ngay === n && m.capNhat!.bd ? [{ m, g: m.capNhat as Gio, cu: false }] : []),
    ];
  }).sort((a, b) => a.g.bd!.localeCompare(b.g.bd!));
  const y = (g: string) => ((phut(g) - DAU * 60) / 60) * CAO;
  return (
    <div className="relative border-l border-(--ke)" style={{ backgroundImage: "linear-gradient(var(--ke) 1px, transparent 1px)", backgroundSize: `100% ${CAO}px` }}>
      {n === BAY_GIO.ngay && <span className="absolute inset-x-0 z-20 h-0.5 bg-(--do)" style={{ top: y(BAY_GIO.gio) }}><span className="absolute -left-1.5 -top-[5px] h-3 w-3 rounded-full bg-(--do)" /></span>}
      {khoi.map(({ m, g, cu }) => {
        const xd = cu ? [] : xungDot(m, song), nhap = choDuyet(m), huy = m.huy || m.capNhat?.huy;
        const truoc = xd.length > 0 && xd.every((k) => g.bd! + m.id < gioMoi(k).bd! + k.id);
        // Giao giờ thì xếp gối lên nhau như mẫu: việc bắt đầu sau nằm trên, lệch sang phải.
        const cho = xd.length === 0 ? { left: 3, right: 4 } : truoc ? { left: 3, width: "72%" } : { left: "44%", right: 4, zIndex: 10 };
        const mau = cu ? "border border-(--ke) bg-(--giay) text-(--chi) line-through"
          : nhap ? `border-[1.5px] border-dashed bg-(--nhap) ${xd.length || huy ? "border-(--do)" : "border-(--vien-nhap)"}`
          : huy ? "border border-(--ke) bg-(--ban) text-(--chi) line-through"
          : daQua(g) ? "bg-(--qua) text-(--chu)" : `bg-(--muc) text-white ${xd.some((k) => !choDuyet(k)) ? "border-l-[5px] border-(--do)" : ""}`; // vạch đỏ: xung đột đã nằm trong lịch chính thức
        return (
          <button key={m.id + cu} disabled={!nhap} onClick={() => mo(m)} style={{ top: y(g.bd!) + 1, height: ((g.kt ? phut(g.kt) - phut(g.bd!) : 60) / 60) * CAO - 2, ...cho }}
            className={`absolute flex flex-col items-start overflow-hidden rounded-md px-2 py-1.5 text-left text-xs leading-snug ${mau} ${nhap ? "hover:brightness-95" : ""} ${xd.length ? "shadow-[0_0_0_2px_var(--giay)]" : ""} ${chon === m.id && !cu ? "outline-2 outline-offset-1 outline-(--chu)" : ""}`}>
            <b className={`text-[13px] font-semibold leading-tight ${m.capNhat?.huy ? "line-through" : ""}`}>{m.tieuDe}</b>
            <span>{khoang(g)}{!g.kt && " – ?"}</span>
            <span>{m.capNhat?.huy ? "Báo hủy" : m.huy ? "Đã hủy" : g.diaDiem}</span>
          </button>
        );
      })}
    </div>
  );
}

function DanhSach({ lich, cho, mo }: { lich: Lich; cho: Muc[]; mo: (m: Muc) => void }) {
  const [tim, setTim] = useState("");
  const chuan = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
  const hop = (m: Muc) => chuan([m.tieuDe, ...m.trichDan.map((t) => t.nguoi), m.capNhat?.trichDan.nguoi].join(" ")).includes(chuan(tim));
  const kq = cho.filter(hop), boQua = lich.muc.filter((m) => m.trangThai === "ignored" && hop(m));
  const hang = (m: Muc) => {
    const xd = xungDot(m, lich.muc).length > 0, xem = !xd && thieu(m).length > 0;
    return (
      <li key={m.id} className="flex items-center border-b border-(--ke) last:border-0">
        <button disabled={!duyetDuoc(m)} onClick={() => lich.duyet(m.id)} aria-label={`Duyệt ${m.tieuDe}`} title={duyetDuoc(m) ? "Duyệt" : "Cần chọn ngày trước"}
          className="group grid h-14 w-12 shrink-0 place-items-center text-(--giay) disabled:cursor-not-allowed">
          <span className="grid h-6 w-6 place-items-center rounded-full border-2 border-(--vien-nhap) group-enabled:group-hover:bg-(--muc) group-disabled:border-dashed group-disabled:opacity-60"><I h="tick" c="h-4 w-4" /></span></button>
        <button onClick={() => mo(m)} className="min-w-0 flex-1 py-3 pr-3 text-left hover:text-(--muc)">
          <span className="flex items-baseline gap-2"><b className="min-w-0 flex-1 text-[15px] font-medium leading-snug">{m.tieuDe}</b>{m.moi && <span className="rounded-full bg-(--muc-nhat) px-2 text-xs font-semibold">mới</span>}</span>
          <span className="block text-[13px] text-(--chi)">{m.capNhat?.huy ? `Báo hủy, ${khiNao(m)}` : khiNao(m)}</span>
          {(xd || xem) && <span className={`block text-[13px] font-medium ${xd ? "text-(--do)" : "text-(--vien-nhap)"}`}>{xd ? "Xung đột" : "Cần xem lại"}</span>}
        </button>
      </li>
    );
  };
  const nhom = (ten: string, ds: Muc[]) => ds.length > 0 && <section className="mt-6"><h3 className="mb-2 text-sm font-bold">{ten}</h3><ul className="overflow-hidden rounded-lg border border-(--ke) bg-(--giay)">{ds.map(hang)}</ul></section>;
  return (
    <>
      <label className="flex h-10 items-center gap-2 rounded-full border border-(--chi) bg-(--giay) px-3 text-(--chi) focus-within:outline-2 focus-within:outline-(--muc)"><I h="tim" />
        <input value={tim} onChange={(e) => setTim(e.target.value)} aria-label="Tìm việc hoặc người gửi" placeholder="Tìm việc hoặc người gửi" className="min-w-0 flex-1 bg-transparent text-base text-(--chu) outline-none placeholder:text-(--chi) md:text-sm" />
        {tim && <button aria-label="Xóa tìm kiếm" onClick={() => setTim("")}><I h="dong" /></button>}</label>
      {nhom("Chưa có ngày", kq.filter((m) => !gioMoi(m).ngay))}
      {nhom("Chờ duyệt", kq.filter((m) => gioMoi(m).ngay))}
      {kq.length === 0 && <p className="mt-8 text-center text-(--chi)">{tim ? `Không có việc nào khớp “${tim}”.` : "Đã duyệt hết. Có thông báo mới, việc sẽ hiện ở đây."}</p>}
      {boQua.length > 0 && <section className="mt-6"><h3 className="mb-2 text-sm font-bold">Đã bỏ qua</h3><ul className="rounded-lg border border-(--ke) bg-(--giay)">{boQua.map((m) => <li key={m.id} className="flex items-center gap-3 border-b border-(--ke) px-4 py-3 text-sm last:border-0"><span className="flex-1 text-(--chi)">{m.tieuDe}</span><button onClick={() => lich.khoiPhuc(m.id)} className="font-semibold text-(--muc) underline underline-offset-4">Khôi phục</button></li>)}</ul></section>}
    </>
  );
}

function ChiTiet({ m, lich, duyet, boQua, ve }: { m: Muc; lich: Lich; duyet: (id: string) => void; boQua: (id: string) => void; ve: () => void }) {
  const [sua, setSua] = useState(false);
  const c = m.capNhat, g = gioMoi(m), xd = xungDot(m, lich.muc), con = thieu(m);
  return (
    <>
      <button onClick={ve} className="flex items-center gap-1 text-sm font-semibold text-(--muc)"><I h="trai" c="h-4 w-4" />Tất cả việc chờ duyệt</button>
      <div className="mt-3 rounded-lg border border-(--ke) bg-(--giay) p-5">
        <p className="text-[13px] text-(--chi)">{c?.huy ? "Báo hủy" : c ? "Bản cập nhật" : m.loai === "deadline" ? "Deadline mới" : "Sự kiện mới"}, AI đề xuất</p>
        <h3 className="mt-1 text-xl font-bold leading-snug">{m.tieuDe}</h3>
        {sua ? <div className="mt-4"><FormSua m={m} onHuy={() => setSua(false)} onLuu={(v) => { lich.sua(m.id, v); setSua(false); }} /></div> : <>
          {c && <p className="mt-3 text-sm text-(--chi) line-through">{khiNao(m, m)}{m.diaDiem && `, ${m.diaDiem}`}</p>}
          <p className={`mt-1 font-semibold ${c?.huy ? "text-(--do)" : ""}`}>{c?.huy ? "Không diễn ra" : khiNao(m)}{!c?.huy && g.diaDiem && `, ${g.diaDiem}`}</p>
          {xd.length > 0 && <p className="mt-3 rounded-md bg-(--do-nhat) px-3 py-2 text-sm font-medium text-(--do)">Xung đột với {xd.map((k) => `${k.tieuDe} (${khoang(gioMoi(k))})`).join(", ")}</p>}
          {con.length > 0 && <p className="mt-3 rounded-md bg-(--da) px-3 py-2 text-sm"><b className="font-semibold">Cần xem lại:</b> chưa có {con.join(", ")}</p>}
          <div className="mt-5 flex gap-2 text-sm">
            <button disabled={!duyetDuoc(m)} onClick={() => duyet(m.id)} className="flex-1 rounded-full bg-(--muc) px-4 py-2.5 font-semibold text-white hover:brightness-110 disabled:bg-(--ke) disabled:text-(--chi)">Duyệt</button>
            {!c?.huy && <button onClick={() => setSua(true)} className="rounded-full border border-(--muc) px-4 py-2.5 font-medium text-(--muc) hover:bg-(--muc-nhat)">{g.ngay ? "Sửa" : "Chọn ngày"}</button>}
            <button onClick={() => boQua(m.id)} className="rounded-full px-3 py-2.5 font-medium text-(--chi) hover:bg-(--ban)">{c ? "Giữ cũ" : "Bỏ qua"}</button>
          </div>
        </>}
      </div>
      <h4 className="mb-2 mt-6 text-sm font-bold">Thông báo gốc</h4>
      <ul className="rounded-lg border border-(--ke) bg-(--giay)">{(c ? [c.trichDan] : m.trichDan).map((t) => (
        <li key={t.cau} className="border-b border-(--ke) p-5 last:border-0"><p className="text-[15px] leading-relaxed">“{t.cau}”</p><p className="mt-2 text-[13px] text-(--chi)">{t.nguoi}, {t.nguon}{t.dan && " (dán nhanh)"}, {t.luc}</p></li>
      ))}</ul>
    </>
  );
}
