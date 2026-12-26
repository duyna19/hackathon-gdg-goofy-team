// PROTOTYPE: các phiên bản của Lịch nháp + Lịch chính thức, chuyển bằng ?variant=A|B|C|D|E, trên /prototype/lich.
// Câu hỏi: sinh viên nên duyệt từng việc một, duyệt ngay trên lịch tuần, hay đọc một dòng thời gian?
// D và E: cùng bố cục theo ảnh mẫu nhóm gửi, khác bảng màu (sage và xanh ngọc).
import { Suspense } from "react";
import { BanThu } from "./ban-thu";

export default function Page() {
  return <Suspense fallback={null}><BanThu /></Suspense>;
}
