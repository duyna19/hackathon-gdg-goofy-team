# UniFlow

Web app gom thông báo học tập thành **Lịch nháp** có trích dẫn nguyên văn, giúp sinh viên duyệt nhanh trước khi đưa vào **Lịch chính thức**.

- **Ngôn ngữ & nền tảng**: Next.js 16 (App Router, TypeScript), Tailwind CSS v4, Supabase Postgres (truy cập hoàn toàn qua máy chủ), Vitest.
- **Thuật ngữ miền**: xem [GLOSSARY.md](./GLOSSARY.md).
- **Quyết định kiến trúc đồng bộ nền**: xem [docs/adr/0001-dong-bo-nen-bang-supabase-cron.md](./docs/adr/0001-dong-bo-nen-bang-supabase-cron.md).

## Phạm vi hiện tại

Code hiện có Dán nhanh qua Gemini, Lịch nháp và Lịch chính thức trên cùng màn hình theo ngày/tuần, trích dẫn, duyệt/sửa/bỏ qua/khôi phục, gộp/tách, bản cập nhật/báo hủy và cảnh báo xung đột. Adapter Gmail hỗ trợ OAuth chỉ đọc, Đồng bộ ngay, ngắt kết nối và danh sách đã lọc; endpoint đồng bộ nền và migration Supabase Cron đã có. Các tích hợp cần biến môi trường và xác minh trên dịch vụ thật theo [hướng dẫn thiết lập](./docs/SETUP.md).

Workspace đã có thêm adapter push tới thiết bị (#16) và luồng nạp 12 thông báo mẫu qua Gemini khi Xem thử (#17); cần xác minh trên deployment với cấu hình thật trước khi coi là demo đã đạt. Phép đo chất lượng AI (#18) chưa có báo cáo được xác nhận. Outlook/Teams dùng Dán nhanh; kết nối trực tiếp, xuất `.ics` và đồng bộ Google Calendar là dự định.

Chưa có kết quả đo thời gian làm tay so với app, độ chính xác AI hoặc biên bản hai lượt demo trên Vercel. Không có con số hiệu quả được công bố. Kịch bản, điều kiện và biểu mẫu ghi nhận nằm trong [docs/DEMO.md](./docs/DEMO.md).

## Yêu cầu môi trường

- Node.js `>= 20.19` (đã kiểm thử với Node 24)
- npm `>= 10`

## Chạy ở máy

1. Cài đặt phụ thuộc:

   ```bash
   npm install
   ```

2. Tạo file biến môi trường cục bộ từ file mẫu (không commit `.env.local`):

   ```bash
   cp .env.example .env.local
   ```

   - Nếu chưa cấu hình `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY`, app tự chạy bằng kho dữ liệu trong bộ nhớ (`MemoryStore`) để phát triển cục bộ.
   - Khi đã có project Supabase, chạy file migration `supabase/migrations/0001_initial_schema.sql` trong SQL Editor của Supabase rồi điền `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` vào `.env.local`. Trình duyệt không truy cập cơ sở dữ liệu trực tiếp — mọi truy vấn đi qua máy chủ Next.js (`/`, `/nguon`, `/api/health`).

   - Để dùng AI, điền `GEMINI_API_KEY`. Gmail cần thêm Google OAuth và khóa mã hóa token. Xem bảng biến cùng các bước tạo project, callback, deploy Vercel và cron trong [docs/SETUP.md](./docs/SETUP.md).
   - Kiểm tra phần đã điền mà không hiển thị giá trị khóa:

     ```bash
     node --env-file=.env.local scripts/check-setup.mjs
     node --env-file=.env.local scripts/check-setup.mjs --online
     ```

     `--online` chỉ đọc schema Supabase và danh sách model Gemini; chưa xác nhận quota, OAuth hoặc demo đầu cuối.

3. Chạy máy chủ phát triển:

   ```bash
   npm run dev
   ```

   Mở `http://localhost:3000`.

## Kiểm thử & kiểm tra chất lượng

- Chạy bộ test module lõi (chạy hoàn toàn ngoại tuyến với `MemoryStore` và 5 thành phần giả):

  ```bash
  npm test
  ```

- Kiểm tra kiểu TypeScript:

  ```bash
  npx tsc --noEmit
  ```

- Kiểm tra lint:

  ```bash
  npm run lint
  ```

- Build sản phẩm (giống trên Vercel):

  ```bash
  npm run build
  ```

## Kiến trúc thư mục chính

- `src/core/`: Module lõi độc lập framework (`types.ts`, `ports.ts`, `time.ts`, `engine.ts`), nhận 5 thành phần có thể thay thế (`NoticeSource`, `AiReader`, `Store`, `PushSender`, `Clock`).
- `src/adapters/`: Các adapter thực tế và giả lập (`memory-store.ts`, `supabase-store.ts`, `fakes.ts`, `runtime.ts`).
- `src/app/` & `src/components/`: Giao diện theo bảng màu bản D (Olive `#4B5548`, Sage `#DCE8D5`, Cream `#F5F2E9`, Be `#C9B99F`, Đỏ gạch `#A23B29`, font Be Vietnam Pro) và API route phía máy chủ.
- `supabase/migrations/`: Migration SQL cho Supabase Postgres với RLS bật trên toàn bộ bảng.

## AI Usage

- **Trong sản phẩm:** Gemini đọc thông báo giả lập được kết nối qua Gmail hoặc đưa vào Dán nhanh, trích xuất sự kiện/deadline, thời gian, địa điểm, mức ưu tiên, trích dẫn và đề xuất khớp mục đã có. Model dùng theo `GEMINI_MODEL` hoặc mặc định trong `src/adapters/gemini-reader.ts`.
- **Phần code quyết định:** kiểm tra schema và trích dẫn nguyên văn, trạng thái duyệt, gộp/cập nhật, xung đột và thứ tự lịch nháp. Người dùng duyệt trước khi đổi Lịch chính thức. AI không tự ghi vào lịch chính thức.
- **Dữ liệu:** nội dung thông báo được gửi tới Gemini; bản đầu chỉ dùng hộp thư thử nghiệm và dữ liệu giả lập. Không đưa hộp thư cá nhân hoặc khóa vào dữ liệu thử.
- **Hỗ trợ phát triển:** ở lượt hoàn thiện #3/#4/#19, OpenAI Codex được dùng để đọc spec/code, kiểm tra cấu hình và soạn tài liệu/lệnh kiểm tra. Nhóm cần bổ sung các công cụ AI khác đã thực sự dùng trước khi nộp; chưa có thông tin xác nhận đầy đủ cho các lượt phát triển trước.
- **Đánh giá:** test tự động dùng AI giả để kiểm tra quy tắc; không phải số đo chất lượng Gemini. Chưa có báo cáo đánh giá AI thật của #18.

## Pre-existing Code & Templates

- Next.js, React, Tailwind CSS, Supabase JS, Google GenAI SDK và Vitest là framework/thư viện có sẵn; phiên bản nằm trong `package.json` và `package-lock.json`. Việc có dependency chưa chứng minh tính năng tương ứng đã hoạt động đầu cuối.
- Thiết kế dùng bản **D** được chủ repo chọn trong [spec #2](https://github.com/duyna19/hackathon-gdg-goofy-team/issues/2#issuecomment-8086893267): thanh biểu tượng bên trái, lịch tuần ở giữa, Lịch nháp bên phải, màu sage/cream. Prototype tham chiếu nằm ở [nhánh `prototype/giao-dien-lich`](https://github.com/duyna19/hackathon-gdg-goofy-team/tree/prototype/giao-dien-lich); quyết định trong spec là dựng khung app mới ở gốc repo, không lấy khung từ PR #1.
- Ảnh giao diện bản D đã được ghi trong spec:

  ![Ảnh prototype bản D: lịch tuần và Lịch nháp](https://raw.githubusercontent.com/duyna19/hackathon-gdg-goofy-team/prototype/giao-dien-lich/frontend/src/app/prototype/anh/d-tuan.png)

- Ảnh trên ghi nhận prototype được chọn; nguồn ảnh/template bên ngoài mà prototype có thể dựa theo chưa được xác nhận trong spec. Nhóm cần bổ sung nguồn gốc và giấy phép nếu có, trước khi nộp. Không coi việc chưa xác nhận là tuyên bố không sử dụng template bên ngoài.
- Font giao diện dùng **Be Vietnam Pro** qua `next/font/google`. Tài liệu ý tưởng có sẵn nằm trong `docs/PROJECT_PROPOSAL.pdf`, `docs/GoofyTeam_Workflow_Userflow.pdf` và `docs/OVERVIEW.md`; phạm vi bản đầu lấy theo issue #2 cùng các quyết định cập nhật trên issue.
