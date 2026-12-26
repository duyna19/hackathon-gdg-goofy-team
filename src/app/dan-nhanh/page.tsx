import Link from "next/link";
import { AppShell } from "@/components/AppShell";

export default function QuickPastePage() {
  return (
    <AppShell
      title="Dán nhanh"
      headerRight={
        <Link
          href="/"
          className="rounded-full border border-(--muc) px-4 py-1.5 text-sm font-semibold text-(--muc)"
        >
          Về Lịch
        </Link>
      }
    >
      <main className="min-w-0 flex-1 overflow-y-auto bg-(--ban) p-4 md:p-6">
        <div className="mx-auto max-w-2xl rounded-lg border border-(--ke) bg-(--giay) p-6">
          <h2 className="text-lg font-bold text-(--chu)">
            Dán thông báo từ Teams hoặc Outlook
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-(--chi)">
            Dùng Dán nhanh khi nguồn chưa kết nối được. Nội dung dán vào không
            lưu trong cơ sở dữ liệu; chỉ giữ lại trích dẫn nguyên văn và các
            trường lịch đã trích xuất trong Lịch nháp.
          </p>
          <div className="mt-4 rounded-lg border border-dashed border-(--vien-nhap) bg-(--nhap)/25 p-4 text-sm text-(--chu)">
            Khung màn Dán nhanh đã sẵn sàng. Luồng dán và trích xuất AI sẽ được
            nối ở bước tiếp theo.
          </div>
        </div>
      </main>
    </AppShell>
  );
}
