"use client";
// PROTOTYPE C "Dòng thời gian": một dòng duy nhất, nháp và chính thức xen nhau theo ngày. Việc cần quyết viết thành câu, trả lời tại chỗ.
import { useState } from "react";
import { FormSua, type Lich } from "./chung";
import { BAY_GIO, choDuyet, duyetDuoc, gioMoi, khoang, nm, tenNgay, thieu, thu, TUAN, TUAN_SAU, xungDot, type Muc } from "./du-lieu";

const mocNgay = (m: Muc) => [m.ngay, m.capNhat?.ngay].filter(Boolean).sort()[0] as string | undefined;
const mocGio = (m: Muc) => [m.bd, m.capNhat?.bd].filter(Boolean).sort()[0] ?? "";

export function VariantC({ lich }: { lich: Lich }) {
  const [chiCho, setChiCho] = useState(false);
  const song = lich.muc.filter((m) => m.trangThai !== "ignored" && (!chiCho || choDuyet(m)));
  const cho = lich.muc.filter(choDuyet);
  const ngay = [...TUAN, ...TUAN_SAU].map((n) => ({ n, ds: song.filter((m) => mocNgay(m) === n).sort((a, b) => mocGio(a).localeCompare(mocGio(b))) })).filter((x) => x.ds.length);
  return (
    <div className="min-h-dvh bg-(--giay)">
      <div className="mx-auto max-w-3xl px-5 pb-40 pt-8 md:pt-14">
        <header>
          <h1 className="max-w-xl text-3xl font-bold leading-tight md:text-[2.75rem] md:leading-[1.12]">
            {cho.length ? <>Tuần này có <span className="text-(--muc)">{cho.length} việc</span> chờ bạn quyết.</> : "Tuần này không còn gì phải quyết."}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-(--chi)">
            <span>Đồng bộ lúc {BAY_GIO.gio}. <button className="font-medium text-(--muc) underline underline-offset-4">Đồng bộ ngay</button></span>
            <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={chiCho} onChange={(e) => setChiCho(e.target.checked)} className="h-4 w-4 accent-(--muc)" />Chỉ hiện việc chờ duyệt</label>
          </div>
          {cho.length > 0 && <p className="mt-3 text-sm text-(--chi)">Phần có nền màu là AI đề xuất, chưa vào lịch chính thức.</p>}
        </header>
        {song.filter((m) => !mocNgay(m)).map((m) => (
          <section key={m.id} className="mt-8 bg-(--da) p-5 md:p-6">
            <h2 className="text-xl font-bold">{m.tieuDe}: nộp ngày nào?</h2>
            <TrichDan m={m} />
            <div className="mt-4 flex flex-wrap gap-2">
              {TUAN_SAU.map((n) => <button key={n} onClick={() => lich.sua(m.id, { ngay: n })} className="rounded-md bg-(--giay) px-3 py-2 text-sm font-medium hover:bg-(--muc) hover:text-white">{thu(n).replace("Thứ ", "T. ")} {nm(n)}</button>)}
              <button onClick={() => lich.boQua(m.id)} className="px-3 py-2 text-sm font-medium underline underline-offset-4">Bỏ qua</button>
            </div>
          </section>
        ))}
        {ngay.map(({ n, ds }) => (
          <section key={n} className="mt-10">
            <h2 className="sticky top-0 z-10 flex items-baseline gap-3 border-b-2 border-(--chu) bg-(--giay) py-2 text-xl font-bold">{tenNgay(n)}<span className="text-base font-normal text-(--chi)">{tenNgay(n) !== thu(n) && `${thu(n)} `}{nm(n)}</span></h2>
            <ul>{ds.map((m) => (choDuyet(m) ? <CanQuyet key={m.id} m={m} lich={lich} /> : <DaCo key={m.id} m={m} tatCa={lich.muc} />))}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}

const hang = "grid grid-cols-[4rem_1fr] gap-x-3 border-b border-(--ke) md:grid-cols-[6.5rem_1fr]";

function DaCo({ m, tatCa }: { m: Muc; tatCa: Muc[] }) {
  const xd = xungDot(m, tatCa.filter((k) => k.trangThai === "approved" && !k.capNhat));
  return (
    <li className={`${hang} py-3 ${m.huy ? "text-(--chi) line-through" : ""}`}>
      <span className="text-sm leading-6 text-(--chi)">{m.loai === "deadline" ? (m.bd ? `hạn ${m.bd}` : `trước ${nm(m.ngay!)}`) : m.bd}</span>
      <span><b className="font-semibold">{m.tieuDe}</b> <span className="text-sm text-(--chi)">{m.loai === "sukien" && [m.kt && `đến ${m.kt}`, m.diaDiem].filter(Boolean).join(", ")}{m.huy && " đã hủy"}</span>{xd.length > 0 && <span className="block text-sm font-medium text-(--do)">Giao giờ với {xd.map((k) => k.tieuDe).join(", ")}</span>}</span>
    </li>
  );
}

const T = ({ children }: { children: React.ReactNode }) => <b className="font-semibold text-(--muc)">{children}</b>;

function CanQuyet({ m, lich }: { m: Muc; lich: Lich }) {
  const [sua, setSua] = useState(false);
  const c = m.capNhat, g = gioMoi(m), xd = xungDot(m, lich.muc), con = thieu(m);
  const cau = c?.huy ? <><b className="text-(--do)">Nghỉ</b> {m.tieuDe}, đáng lẽ {khoang(m)}.</>
    : c ? <>{m.tieuDe} dời từ {khoang(m)} sang <T>{khoang(g)}</T>{g.diaDiem !== m.diaDiem && <>, đổi phòng từ {m.diaDiem} sang <T>{g.diaDiem}</T></>}.</>
    : m.loai === "deadline" ? <>{m.tieuDe}, nộp <T>{g.bd ? `lúc ${g.bd}` : `trước ${nm(g.ngay!)}`}</T>.</>
    : <>{m.tieuDe}, <T>{g.kt ? khoang(g) : `lúc ${g.bd}`}</T>{g.diaDiem && <> tại {g.diaDiem}</>}.</>;
  return (
    <li className={`${hang} border-l-4 border-l-(--muc) bg-[color-mix(in_srgb,var(--muc-nhat)_45%,white)] py-5 pr-4 md:pr-6`}>
      <span className="pl-3 text-sm leading-7 text-(--muc)">{m.loai === "deadline" ? "deadline" : mocGio(m)}{m.moi && <b className="block leading-tight">mới</b>}</span>
      <div className="min-w-0">
        <p className="text-lg leading-7 md:text-xl md:leading-8">{cau}</p>
        {xd.length > 0 && <p className="mt-1.5 font-medium text-(--do)">Nếu duyệt sẽ giao giờ với {xd.map((k) => `${k.tieuDe} (${khoang(gioMoi(k))})`).join(", ")}.</p>}
        {con.length > 0 && <p className="mt-1.5 text-sm"><mark className="bg-(--da) px-1 text-(--chu)">Cần xem lại</mark> Chưa có {con.join(", ")}.</p>}
        <TrichDan m={m} />
        {sua ? <div className="mt-4 max-w-sm"><FormSua m={m} onHuy={() => setSua(false)} onLuu={(v) => { lich.sua(m.id, v); setSua(false); }} /></div> : (
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <button disabled={!duyetDuoc(m)} onClick={() => lich.duyet(m.id)} className="rounded-md bg-(--muc) px-6 py-2.5 font-semibold text-white hover:brightness-125 disabled:opacity-40">Duyệt</button>
            {!c?.huy && <button onClick={() => setSua(true)} className="rounded-md bg-(--giay) px-4 py-2.5 font-medium ring-1 ring-(--ke)">Sửa</button>}
            <button onClick={() => lich.boQua(m.id)} className="rounded-md px-3 py-2.5 font-medium text-(--chi) hover:text-(--chu)">{c ? "Giữ như cũ" : "Bỏ qua"}</button>
          </div>
        )}
      </div>
    </li>
  );
}

function TrichDan({ m }: { m: Muc }) {
  const ds = m.capNhat ? [m.capNhat.trichDan] : m.trichDan;
  return <div className="mt-3 space-y-2 text-sm leading-relaxed">{ds.map((t) => <p key={t.cau}>“{t.cau}” <span className="text-(--chi)">{t.nguoi}, {t.nguon}{t.dan && " (dán nhanh)"}, {t.luc}</span></p>)}</div>;
}
