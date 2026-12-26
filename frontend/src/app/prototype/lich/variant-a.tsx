"use client";
// PROTOTYPE A "Bàn duyệt": mỗi lúc một việc. Hàng chờ bên trái, việc đang xét ở giữa, ngày bị ảnh hưởng bên phải.
import { useState } from "react";
import { FormSua, type Lich } from "./chung";
import { BAY_GIO, choDuyet, duyetDuoc, gioMoi, khiNao, khoang, nm, tenNgay, thieu, thu, TUAN, TUAN_SAU, xepTheoGap, xungDot, type Muc } from "./du-lieu";

const nhan = (m: Muc) => (m.capNhat?.huy ? "Báo hủy" : m.capNhat ? "Bản cập nhật" : m.loai === "deadline" ? "Deadline mới" : "Sự kiện mới");

export function VariantA({ lich }: { lich: Lich }) {
  const [tab, setTab] = useState<"nhap" | "chinh">("nhap");
  const [chon, setChon] = useState<string | null>("giaitich");
  const hang = xepTheoGap(lich.muc.filter(choDuyet));
  const i = Math.max(0, hang.findIndex((m) => m.id === chon));
  const m = hang[i];
  const t = (k: typeof tab, ten: string) => (
    <button onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined}
      className={`border-b-2 px-1 whitespace-nowrap py-4 text-sm font-semibold ${tab === k ? "border-(--muc) text-(--muc)" : "border-transparent text-(--chi) hover:text-(--chu)"}`}>{ten}</button>
  );
  return (
    <div className="flex min-h-dvh flex-col md:h-dvh">
      <header className="flex items-center gap-5 border-b border-(--ke) bg-(--giay) px-4 md:px-6">
        <b className="hidden text-lg text-(--muc) sm:block">UniFlow</b>
        <nav className="flex gap-5">{t("nhap", `Lịch nháp (${hang.length})`)}{t("chinh", "Lịch chính thức")}</nav>
        <span className="ml-auto hidden text-sm text-(--chi) md:block">Đồng bộ lúc {BAY_GIO.gio}</span>
        <button className="ml-auto rounded-md border border-(--ke) px-3 py-1.5 text-sm font-medium hover:bg-(--ban) md:ml-0">Đồng bộ<span className="hidden sm:inline"> ngay</span></button>
      </header>
      {tab === "chinh" ? <ChinhThuc muc={lich.muc} /> : !m ? (
        <div className="grid flex-1 place-items-center p-8 text-center">
          <div><p className="text-xl font-semibold">Đã duyệt hết</p>
            <button onClick={() => setTab("chinh")} className="mt-3 font-semibold text-(--muc) underline underline-offset-4">Xem lịch chính thức</button></div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 md:grid-cols-[18rem_1fr] xl:grid-cols-[18rem_1fr_19rem]">
          <ol className="hidden overflow-y-auto border-r border-(--ke) bg-(--giay) pb-28 md:block">
            {hang.map((h) => (
              <li key={h.id}>
                <button onClick={() => setChon(h.id)} aria-current={h.id === m.id ? "true" : undefined}
                  className={`w-full border-b border-(--ke) px-5 py-3.5 text-left ${h.id === m.id ? "bg-(--muc-nhat)" : "hover:bg-(--ban)"}`}>
                  <span className="flex items-baseline justify-between gap-2 text-xs text-(--chi)">
                    {nhan(h)}{h.moi && <b className="text-(--muc)">mới</b>}
                  </span>
                  <span className="mt-0.5 block font-semibold leading-snug">{h.tieuDe}</span>
                  <span className={`mt-0.5 block text-sm ${gioMoi(h).ngay ? "text-(--chi)" : "font-medium text-(--do)"}`}>{khiNao(h)}</span>
                </button>
              </li>
            ))}
          </ol>
          <DangXet key={m.id} m={m} lich={lich} vitri={`${i + 1}/${hang.length}`} sang={(b) => setChon(hang[(i + b + hang.length) % hang.length].id)} />
          <NgayLienQuan m={m} muc={lich.muc} />
        </div>
      )}
    </div>
  );
}

function DangXet({ m, lich, vitri, sang }: { m: Muc; lich: Lich; vitri: string; sang: (b: number) => void }) {
  const [sua, setSua] = useState(false);
  const cu = m.capNhat, g = gioMoi(m), xd = xungDot(m, lich.muc), con = thieu(m);
  const td = cu ? [cu.trichDan] : m.trichDan;
  return (
    <main className="flex min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto px-5 pb-44 pt-6 md:px-10 md:pb-10 md:pt-9">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between text-sm text-(--chi)">
            <span>{nhan(m)}</span>
            <span className="flex items-center gap-1 md:hidden">
              <button aria-label="Việc trước" onClick={() => sang(-1)} className="px-3 py-1 text-lg">‹</button>{vitri}
              <button aria-label="Việc sau" onClick={() => sang(1)} className="px-3 py-1 text-lg">›</button></span>
          </div>
          <h1 className="mt-1 text-3xl font-bold leading-tight md:text-4xl">{m.tieuDe}</h1>
          {sua ? <div className="mt-6 max-w-md"><FormSua m={m} onHuy={() => setSua(false)} onLuu={(v) => { lich.sua(m.id, v); setSua(false); }} /></div> : (
            <dl className="mt-6 space-y-2 text-lg">
              <Dong ten="Khi nào" cu={cu && khiNao(m, m)} moi={cu?.huy ? "Không diễn ra" : khiNao(m)} do_={!!cu?.huy} />
              {m.loai === "sukien" && !cu?.huy && <Dong ten="Ở đâu" cu={cu && m.diaDiem} moi={g.diaDiem ?? "Chưa rõ"} />}
            </dl>
          )}
          {xd.length > 0 && <p className="mt-5 border-l-4 border-(--do) bg-(--do-nhat) px-4 py-3 text-(--do)">
            Giao giờ với <b>{xd.map((k) => `${k.tieuDe} (${khoang(gioMoi(k))})`).join(", ")}</b>.</p>}
          {con.length > 0 && !sua && <p className="mt-5"><mark className="bg-(--da) px-1.5 py-0.5 text-(--chu)">Cần xem lại</mark> Thông báo không ghi {con.join(", ")}.{" "}
            <button onClick={() => setSua(true)} className="font-semibold text-(--muc) underline underline-offset-4">Bổ sung</button></p>}
          <h2 className="mt-9 text-sm font-semibold text-(--chi)">Thông báo gốc</h2>
          {td.map((t) => (
            <figure key={t.cau} className="mt-3 bg-(--giay) p-5 ring-1 ring-(--ke)">
              <figcaption className="text-sm text-(--chi)"><b className="text-(--chu)">{t.nguoi}</b>, {t.nguon}{t.dan && " (dán nhanh)"}, {t.luc}</figcaption>
              <blockquote className="mt-2 text-lg leading-relaxed">“{t.cau}”</blockquote>
              <div className="mt-3 flex gap-4 text-sm font-medium text-(--muc)">
                {!t.dan && <button className="underline underline-offset-4">Mở trong Gmail</button>}
                {td.length > 1 && <button className="underline underline-offset-4">Tách ra</button>}
              </div>
            </figure>
          ))}
          <p className="mt-3 text-sm text-(--chi)">AI đề xuất. Hãy đối chiếu trước khi duyệt.</p>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-16 border-t border-(--ke) bg-(--giay) px-5 py-3 md:static md:px-10 md:pb-20">
        <div className="mx-auto flex max-w-2xl gap-2">
          <button disabled={!duyetDuoc(m)} onClick={() => { sang(1); lich.duyet(m.id); }} className="flex-1 rounded-md bg-(--muc) px-6 py-3 font-semibold text-white hover:brightness-125 disabled:bg-(--ke) disabled:text-(--chi) md:flex-none md:px-12">Duyệt</button>
          {!cu?.huy && <button onClick={() => setSua(!sua)} className="rounded-md border border-(--ke) px-5 py-3 font-medium hover:bg-(--ban)">Sửa</button>}
          <button onClick={() => { sang(1); lich.boQua(m.id); }} className="rounded-md px-4 py-3 font-medium text-(--chi) hover:bg-(--ban)">{cu ? "Giữ như cũ" : "Bỏ qua"}</button>
        </div>
      </div>
    </main>
  );
}

function Dong({ ten, cu, moi, do_ }: { ten: string; cu?: string; moi: string; do_?: boolean }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-baseline">
      <dt className="text-sm text-(--chi)">{ten}</dt>
      <dd>{cu && cu !== moi && <s className="mr-3 block text-(--chi) sm:inline">{cu}</s>}<b className={`font-semibold ${do_ ? "text-(--do)" : ""}`}>{moi}</b></dd>
    </div>
  );
}

function NgayLienQuan({ m, muc }: { m: Muc; muc: Muc[] }) {
  const n = gioMoi(m).ngay;
  const ds = xepTheoGap(muc.filter((k) => k.trangThai !== "ignored" && gioMoi(k).ngay === n)).sort((a, b) => (gioMoi(a).bd ?? "").localeCompare(gioMoi(b).bd ?? ""));
  return (
    <aside className="hidden overflow-y-auto border-l border-(--ke) bg-(--giay) p-6 xl:block">
      <h2 className="font-semibold">{n ? `${thu(n)} ${nm(n)} nếu duyệt` : "Chọn ngày để xem lịch hôm đó"}</h2>
      {n && <ol className="mt-4 space-y-2">
        {ds.map((k) => {
          const xet = k.id === m.id;
          return (
            <li key={k.id} className={`px-3 py-2.5 ${xet ? "border-2 border-dashed border-(--muc)" : choDuyet(k) ? "border-2 border-dashed border-(--ke)" : "bg-(--muc) text-white"}`}>
              <span className="block text-sm opacity-90">{k.loai === "deadline" ? khiNao(k) : khoang(gioMoi(k))}</span>
              <span className={`font-semibold leading-snug ${k.huy || k.capNhat?.huy ? "line-through" : ""}`}>{k.tieuDe}</span>
            </li>
          );
        })}
      </ol>}
    </aside>
  );
}

function ChinhThuc({ muc }: { muc: Muc[] }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-5 pb-32 pt-6">
      {[...TUAN, ...TUAN_SAU.filter((n) => muc.some((m) => m.trangThai === "approved" && m.ngay === n))].map((n) => {
        const ds = muc.filter((m) => m.trangThai === "approved" && m.ngay === n).sort((a, b) => (a.bd ?? "").localeCompare(b.bd ?? ""));
        return (
          <section key={n} className="grid grid-cols-[6rem_1fr] border-t border-(--ke) py-4">
            <h2 className="font-semibold">{tenNgay(n)}<span className="block text-sm font-normal text-(--chi)">{nm(n)}</span></h2>
            <ul className="space-y-2">
              {ds.length === 0 && <li className="text-(--chi)">Trống</li>}
              {ds.map((m) => (
                <li key={m.id} className={m.huy ? "text-(--chi) line-through" : ""}><b className="font-semibold">{m.tieuDe}</b>
                  <span className="block text-sm text-(--chi)">{m.loai === "deadline" ? `Hạn ${m.bd ?? `trước ${nm(n)}`}` : `${khoang(m)}, ${m.diaDiem ?? "chưa rõ địa điểm"}`}{m.huy && ", đã hủy"}</span>{!choDuyet(m) && xungDot(m, muc.filter((k) => k.trangThai === "approved")).map((k) => <span key={k.id} className="block text-sm font-medium text-(--do)">Giao giờ với {k.tieuDe}</span>)}</li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
