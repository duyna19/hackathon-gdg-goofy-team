# UniFlow

Web app gom thông báo học tập thành **Lịch nháp** có trích dẫn nguyên văn, giúp sinh viên duyệt nhanh trước khi đưa vào **Lịch chính thức**.

- **Ngôn ngữ & nền tảng**: Next.js 16 (App Router, TypeScript), Tailwind CSS v4, Supabase Postgres (truy cập hoàn toàn qua máy chủ), Vitest.
- **Thuật ngữ miền**: xem [GLOSSARY.md](./GLOSSARY.md).
- **Quyết định kiến trúc đồng bộ nền**: xem [docs/adr/0001-dong-bo-nen-bang-supabase-cron.md](./docs/adr/0001-dong-bo-nen-bang-supabase-cron.md).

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
