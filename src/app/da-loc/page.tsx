import Link from "next/link";
import { AppShell } from "@/components/AppShell";

export default function FilteredNoticesPage() {
  return (
    <AppShell
      title="Đã lọc"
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
            Danh sách thông báo bị lọc
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-(--chi)">
            Những thông báo không có mục lịch, chỉ nói về việc đã qua hoặc không
            đọc được sẽ nằm tại đây để sinh viên kiểm tra lại khi cần. App không
            lưu tiêu đề hay nội dung thông báo bị lọc.
          </p>
          <p className="mt-4 rounded-lg border border-(--ke) bg-(--ban) p-4 text-sm text-(--chi)">
            Chưa có thông báo bị lọc nào.
          </p>
        </div>
      </main>
    </AppShell>
  );
}
