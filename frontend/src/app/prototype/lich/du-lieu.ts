// PROTOTYPE - dữ liệu giả lập, "bây giờ" cố định là 20:12 thứ Hai 4/1/2027.
export const BAY_GIO = { ngay: "2027-01-04", gio: "20:12" };
export const TUAN = ["04", "05", "06", "07", "08", "09", "10"].map((d) => `2027-01-${d}`);
export const TUAN_SAU = ["11", "12", "13", "14", "15", "16", "17"].map((d) => `2027-01-${d}`);

export type TrichDan = { nguon: "Gmail" | "Teams" | "Outlook"; dan?: boolean; nguoi: string; luc: string; cau: string };
export type Gio = { ngay?: string; bd?: string; kt?: string; diaDiem?: string };
export type Muc = Gio & {
  id: string;
  loai: "sukien" | "deadline";
  tieuDe: string;
  trangThai: "pending_review" | "approved" | "ignored";
  moi?: boolean;
  huy?: boolean;
  trichDan: TrichDan[];
  capNhat?: Gio & { huy?: boolean; trichDan: TrichDan };
};

const chinhThuc = (id: string, tieuDe: string, g: Gio, loai: Muc["loai"] = "sukien"): Muc => ({
  id, loai, tieuDe, ...g, trangThai: "approved", trichDan: [],
});

export const DU_LIEU: Muc[] = [
  chinhThuc("vatly-lt", "Vật lý 1", { ngay: "2027-01-04", bd: "07:00", kt: "09:00", diaDiem: "C1-201" }),
  chinhThuc("tinhoc", "Tin học đại cương", { ngay: "2027-01-04", bd: "09:30", kt: "11:30", diaDiem: "D9-302" }),
  chinhThuc("mang", "Mạng máy tính", { ngay: "2027-01-05", bd: "13:30", kt: "15:30", diaDiem: "D3-402" }),
  chinhThuc("baitap", "Bài tập Giải tích 2", { ngay: "2027-01-06", bd: "08:00", kt: "10:00", diaDiem: "B1-203" }),
  chinhThuc("tienganh2", "Tiếng Anh B1", { ngay: "2027-01-07", bd: "13:00", kt: "15:00", diaDiem: "D5-104" }),
  chinhThuc("th-csdl", "Thực hành Cơ sở dữ liệu", { ngay: "2027-01-08", bd: "08:00", kt: "11:00", diaDiem: "B1-401" }),
  chinhThuc("tienganh", "Tiếng Anh B1", { ngay: "2027-01-04", bd: "13:00", kt: "15:00", diaDiem: "D5-104" }),
  {
    ...chinhThuc("giaitich", "Giải tích 2", { ngay: "2027-01-05", bd: "07:00", kt: "09:00", diaDiem: "B1-203" }),
    moi: true,
    capNhat: {
      ngay: "2027-01-05", bd: "09:00", kt: "11:00", diaDiem: "B1-305",
      trichDan: {
        nguon: "Gmail", nguoi: "TS. Trần Thu Hà", luc: "19:48 hôm nay",
        cau: "Sáng mai 5/1 lớp Giải tích 2 chuyển sang 9h00 - 11h00, phòng B1-305 do phòng cũ có lịch thi.",
      },
    },
  },
  chinhThuc("hopnhom", "Họp nhóm đồ án", { ngay: "2027-01-05", bd: "10:00", kt: "11:30", diaDiem: "Thư viện tầng 3" }),
  chinhThuc("csdl", "Cơ sở dữ liệu", { ngay: "2027-01-06", bd: "13:00", kt: "15:00", diaDiem: "D3-501" }),
  {
    ...chinhThuc("vatly", "Thí nghiệm Vật lý 1", { ngay: "2027-01-07", bd: "08:00", kt: "10:00", diaDiem: "C1-110" }),
    capNhat: {
      huy: true,
      trichDan: {
        nguon: "Gmail", nguoi: "Bộ môn Vật lý", luc: "16:05 hôm nay",
        cau: "Buổi thí nghiệm sáng thứ Năm 7/1 nghỉ, lịch học bù sẽ báo sau.",
      },
    },
  },
  chinhThuc("btl", "Bài tập lớn Cơ sở dữ liệu", { ngay: "2027-01-07", bd: "23:59" }, "deadline"),
  chinhThuc("guitar", "Sinh hoạt CLB Guitar", { ngay: "2027-01-08", bd: "18:00", kt: "20:00", diaDiem: "Nhà văn hóa" }),
  {
    id: "lab3", loai: "deadline", tieuDe: "Báo cáo Lab 3 Mạng máy tính", ngay: "2027-01-06", trangThai: "pending_review",
    trichDan: [{ nguon: "Teams", dan: true, nguoi: "Lớp Mạng máy tính", luc: "09:30 hôm nay", cau: "Các em nộp báo cáo Lab 3 ngày 6/1 nhé." }],
  },
  {
    id: "hocmay", loai: "sukien", tieuDe: "Seminar Nhập môn học máy", moi: true, trangThai: "pending_review",
    ngay: "2027-01-08", bd: "14:00", kt: "16:00", diaDiem: "Hội trường C2",
    trichDan: [
      { nguon: "Gmail", nguoi: "Phòng Đào tạo", luc: "11:20 hôm nay", cau: "Seminar Nhập môn học máy, 14h - 16h thứ Sáu 8/1 tại Hội trường C2." },
      { nguon: "Teams", dan: true, nguoi: "Lớp trưởng K67", luc: "12:02 hôm nay", cau: "Chiều thứ 6 có seminar học máy ở C2 lúc 2h nha mọi người." },
    ],
  },
  {
    id: "truyenthong", loai: "sukien", tieuDe: "Họp CLB Truyền thông", ngay: "2027-01-09", bd: "19:00", trangThai: "pending_review",
    trichDan: [{ nguon: "Gmail", nguoi: "CLB Truyền thông", luc: "21:15 hôm qua", cau: "Họp ban nội dung 19h thứ Bảy này, địa điểm báo sau." }],
  },
  {
    id: "triet", loai: "deadline", tieuDe: "Đề cương tiểu luận Triết học", trangThai: "pending_review",
    trichDan: [{ nguon: "Gmail", nguoi: "ThS. Lê Minh", luc: "08:10 hôm nay", cau: "Đề cương tiểu luận các bạn nộp trong tuần sau." }],
  },
];

export const phut = (g: string) => Number(g.slice(0, 2)) * 60 + Number(g.slice(3));
export const nm = (n: string) => `${Number(n.slice(8))}/${Number(n.slice(5, 7))}`;
const THU = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
export const thu = (n: string) => THU[new Date(`${n}T00:00:00Z`).getUTCDay()];
export const tenNgay = (n: string) =>
  n === BAY_GIO.ngay ? "Hôm nay" : n === "2027-01-05" ? "Ngày mai" : thu(n);

export const choDuyet = (m: Muc) => m.trangThai === "pending_review" || (m.trangThai === "approved" && !!m.capNhat);
/** Giờ sẽ có hiệu lực nếu duyệt. */
export const gioMoi = (m: Muc): Gio => (m.capNhat && !m.capNhat.huy ? m.capNhat : m);
export const khoang = (g: Gio) => (g.bd ? (g.kt ? `${g.bd}–${g.kt}` : g.bd) : "");
export function khiNao(m: Muc, g: Gio = gioMoi(m)) {
  if (!g.ngay) return "Chưa có ngày";
  if (m.loai === "deadline") return g.bd ? `${g.bd}, ${thu(g.ngay)} ${nm(g.ngay)}` : `Trước ${nm(g.ngay)}`;
  return `${thu(g.ngay)} ${nm(g.ngay)}, ${khoang(g) || "chưa rõ giờ"}`;
}
export function thieu(m: Muc) {
  const g = gioMoi(m);
  if (m.capNhat?.huy) return [];
  if (m.loai === "deadline") return g.ngay ? [] : ["ngày nộp"];
  return [!g.ngay && "ngày", !g.bd && "giờ bắt đầu", !g.kt && "giờ kết thúc", !g.diaDiem && "địa điểm"].filter(Boolean) as string[];
}
export const duyetDuoc = (m: Muc) => !!m.capNhat?.huy || (!!gioMoi(m).ngay && (m.loai === "deadline" || !!gioMoi(m).bd));
export function xungDot(m: Muc, tatCa: Muc[]) {
  const a = gioMoi(m);
  if (m.loai !== "sukien" || m.huy || m.capNhat?.huy || !a.ngay || !a.bd) return [];
  const [a1, a2] = [phut(a.bd), a.kt ? phut(a.kt) : phut(a.bd) + 1];
  return tatCa.filter((k) => {
    if (k.id === m.id || k.loai !== "sukien" || k.huy || k.trangThai === "ignored") return false;
    const b = gioMoi(k);
    if (b.ngay !== a.ngay || !b.bd) return false;
    return a1 < (b.kt ? phut(b.kt) : phut(b.bd) + 1) && phut(b.bd) < a2;
  });
}
const khoa = (m: Muc) => {
  const k = (g?: Gio) => (g?.ngay ? g.ngay + (g.bd ?? "00:00") : null);
  const ds = [k(m), k(m.capNhat)].filter(Boolean) as string[];
  return ds.length ? ds.sort()[0] : "";
};
export const xepTheoGap = (ds: Muc[]) => [...ds].sort((a, b) => khoa(a).localeCompare(khoa(b)));
