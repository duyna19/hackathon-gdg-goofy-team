# UniFlow

> Sinh viên đại học gom thông báo từ Gmail, Outlook và Teams về một lịch nháp có trích dẫn gốc, rồi chỉ cần duyệt thay vì tự đọc, đối chiếu và chép tay từng mốc.

Dự án của Goofy Team tại MiniHack 2026: Student Life, Reimagined (GDG on Campus VinUniversity × HUST).

## Team

<!-- TODO trước khi nộp: điền họ tên, trường và vai trò -->

| Name | School | Role |
| --- | --- | --- |
| _TODO_ ([@duyna19](https://github.com/duyna19)) | _TODO_ | _TODO_ |
| _TODO_ ([@ChogSama](https://github.com/ChogSama)) | _TODO_ | _TODO_ |
| _TODO_ ([@danggiahien2008-afk](https://github.com/danggiahien2008-afk)) | _TODO_ | _TODO_ |

## Problem

- **Task:** Dò lịch học, deadline và sự kiện trong nhiều kênh thông báo, đối chiếu tin cũ với tin mới, rồi chép vào lịch cá nhân.
- **Target user:** Sinh viên năm 1–4 học nhiều môn mỗi kỳ, có thêm CLB hoặc đồ án, dùng song song email trường (Outlook), Gmail và MS Teams.
- **Why it hurts:**
  - **Tần suất:** 85% sinh viên được khảo sát xem email trường mỗi ngày [1].
  - **Thời gian:** 60% mất hơn 5 phút để tìm thông tin thiết yếu như lịch học [2].
  - **Hậu quả:** 47% từng lỡ một hạn quan trọng vì không biết đã đến hạn [2].
  - **Số bước:** 5 bước lặp lại: lọc email → dò từng kênh Teams → đọc app trường → đối chiếu tin đổi giờ, đổi phòng → nhập lại vào lịch.

<sub>[1] Bowling Green State University, n = 315, Inside Higher Ed, 2016. [2] Pathify & Thrive Analytics, 9/2025, n = 1.010 (Pathify bán nền tảng số cho đại học). Cả hai khảo sát làm ở Mỹ, không phải số liệu của sinh viên Việt Nam.</sub>

## Solution

**Core feature: tự đồng bộ thông báo và duyệt lịch nháp.**

1. **Lấy thông báo:** kết nối Gmail bằng quyền chỉ đọc, sau đó app đồng bộ khi bấm nút hoặc chạy nền mỗi 30 giây. Thông báo Outlook và Teams được đưa vào bằng **Dán nhanh**.
2. **Đọc và trích xuất:** Gemini lọc tin không có lịch, rút ra sự kiện và deadline kèm câu trích nguyên văn.
3. **Đối chiếu:** app gộp thông báo trùng, hiện giờ cũ → giờ mới khi có thay đổi, ghi nhận báo hủy và cảnh báo hai sự kiện giao giờ.
4. **Duyệt:** sinh viên Duyệt, Sửa hoặc Bỏ qua. Lịch chính thức chỉ đổi sau khi sinh viên duyệt.

App có thể gửi push khi lịch nháp có việc mới. Chế độ **Xem thử** nạp 12 thông báo giả lập để dùng app mà không cần kết nối Gmail.

| | Before (làm tay) | After (UniFlow) |
| --- | --- | --- |
| Tìm thông báo | Mở và lọc từng app | Gmail tự về một màn hình, Outlook/Teams dán vào |
| Tin trùng, tin đổi giờ | Tự nhớ và đối chiếu | App gộp và hiện phần thay đổi |
| Trùng giờ | Tự phát hiện | App cảnh báo |
| Đưa vào lịch | Nhập tay từng mốc | Đọc trích dẫn rồi duyệt hoặc sửa |

Nhóm chưa đo thời gian tiết kiệm được. Cách đo nằm trong [docs/DEMO.md](./docs/DEMO.md).

**Giao diện** (ảnh prototype với dữ liệu giả lập):

![Lịch tuần ở giữa, Lịch nháp ở cột phải](https://raw.githubusercontent.com/duyna19/hackathon-gdg-goofy-team/prototype/giao-dien-lich/frontend/src/app/prototype/anh/d-tuan.png)

## How to Run

**Live link:** _TODO: chưa có link deploy_

### Prerequisites

- Node.js `>= 20.19` và npm `>= 10`
- Một [Gemini API key](https://aistudio.google.com/api-keys), cần cho Xem thử và Dán nhanh

### Setup

```bash
git clone https://github.com/duyna19/hackathon-gdg-goofy-team.git
cd hackathon-gdg-goofy-team
npm install
cp .env.example .env.local
```

Mở `.env.local` và điền theo phần bạn muốn chạy:

| Muốn dùng | Biến cần điền |
| --- | --- |
| Xem thử, Dán nhanh | `GEMINI_API_KEY` |
| Lưu dữ liệu lâu dài | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| Kết nối Gmail | `APP_URL`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` |
| Đồng bộ nền | `CRON_SECRET`, cùng Supabase và Gmail ở trên |
| Push | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |

Nếu chưa có Supabase, app lưu tạm trong bộ nhớ và mất dữ liệu khi khởi động lại. Các bước tạo Supabase, Google OAuth, Vercel và cron nằm trong [docs/SETUP.md](./docs/SETUP.md).

### Run

```bash
npm run dev
```

Mở <http://localhost:3000> và bấm **Xem thử**.

### Kiểm tra code

```bash
npm test
npm run typecheck
npm run lint
```

## Tech Stack

| Phần | Công nghệ |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend | Next.js Route Handlers, Zod, Web Push |
| Database | Supabase Postgres, Supabase Cron cho đồng bộ nền |
| Hosting | Vercel (dự kiến) |
| Test | Vitest |

**Google technologies used:** Gemini API qua Google GenAI SDK, Gmail API, Google OAuth 2.0, Google Fonts (Be Vietnam Pro).

## AI Usage (MANDATORY)

### Công cụ AI khi phát triển

<!-- TODO trước khi nộp: cả nhóm rà lại, thêm mọi công cụ AI khác đã dùng -->

| Tool | Used for |
| --- | --- |
| Claude Code | Dựng prototype để so sánh giao diện, viết glossary, ghi quyết định kiến trúc, soạn README |
| OpenAI Codex | Đọc spec và code, kiểm tra cấu hình, soạn tài liệu thiết lập và kịch bản demo |

### AI bên trong sản phẩm

- **Model:** Gemini, mặc định `gemini-3.8-flash`, đổi được bằng biến `GEMINI_MODEL`.
- **Việc AI làm:** phân loại thông báo có lịch hay không; trích xuất loại mục, tiêu đề, môn, ngày giờ, địa điểm, mức ưu tiên và câu trích; gợi ý thông báo nào nói về cùng một mục lịch.
- **Việc code kiểm tra:** cấu trúc JSON, ngày giờ và việc câu trích có thật trong thông báo gốc. Code cũng tự tính xung đột và áp dụng cập nhật, không giao cho AI.
- **Human check:** thông tin thiếu hoặc mơ hồ được gắn nhãn **Cần xem lại**. Mọi mục AI đề xuất đều chờ sinh viên duyệt, và thông báo bị gộp nhầm có thể tách ra.

## Pre-existing Code & Templates (MANDATORY)

- **Framework và thư viện:** [Next.js](https://nextjs.org), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com), [supabase-js](https://github.com/supabase/supabase-js), [Google GenAI SDK](https://github.com/googleapis/js-genai), [web-push](https://github.com/web-push-libs/web-push), [Zod](https://zod.dev), [Vitest](https://vitest.dev). Danh sách đầy đủ có trong [package.json](./package.json).
- **Font:** [Be Vietnam Pro](https://fonts.google.com/specimen/Be+Vietnam+Pro).
- **UI kit:** không dùng thư viện component.
- **Bố cục tham khảo:** giao diện được chọn từ [prototype của nhóm](https://github.com/duyna19/hackathon-gdg-goofy-team/tree/prototype/giao-dien-lich), dựng theo một bố cục tham khảo. _TODO: thêm link nguồn của bố cục đó._

## Data & Responsibility

- **Data source:** 12 thông báo giả lập do nhóm soạn cho chế độ Xem thử. Demo Gmail dùng hộp thư thử nghiệm chỉ chứa tin giả lập, không dùng thư cá nhân.
- **Personal data handling:**
  - App chỉ xin quyền đọc Gmail, không gửi hoặc sửa thư.
  - Token Gmail được mã hóa AES-256-GCM trước khi lưu. Ngắt kết nối sẽ thu hồi quyền ở Google và xóa token.
  - Database không lưu tiêu đề hay toàn bộ nội dung thư, chỉ lưu mục lịch, câu trích và thông tin nguồn.
  - Trình duyệt không truy cập database trực tiếp.
- **Known risks/limits:**
  - Nội dung thông báo được gửi tới Gemini API để xử lý.
  - AI có thể đọc sai hoặc bỏ sót. Nhóm chưa công bố số đo độ chính xác, nên người dùng cần đối chiếu trích dẫn trước khi duyệt.
  - Outlook và Teams chưa kết nối trực tiếp vì tài khoản trường có thể cần quản trị viên cấp quyền.
  - Google OAuth ở chế độ Testing chỉ cho tài khoản thử nghiệm đăng nhập, và phải kết nối lại sau 7 ngày.
  - Gmail, đồng bộ nền và push chưa được xác nhận qua một lượt demo trọn vẹn trên bản deploy.

## What's Next

- Đo thời gian làm tay so với dùng app, và đo độ chính xác của AI trên cùng bộ thông báo mẫu.
- Kết nối trực tiếp Outlook, sau đó là Teams.
- Xuất lịch đã duyệt ra file `.ics` hoặc đồng bộ sang Google Calendar.
