# Thiết lập dịch vụ cho UniFlow

Phục vụ [#3](https://github.com/duyna19/hackathon-gdg-goofy-team/issues/3) và [#4](https://github.com/duyna19/hackathon-gdg-goofy-team/issues/4). Các bước dưới đây là hướng dẫn; chỉ đánh dấu tiêu chí trên issue khi đã kiểm tra trong tài khoản thực tế.

## 1. Biến môi trường ở máy

Nếu chưa có `.env.local`, sao chép `.env.example` sang file đó. Giữ nguyên file khi đã có key; điền phần thiếu bằng trình soạn thảo. `.env.local` đã được Git bỏ qua.

| Biến | Nơi lấy / giá trị cần điền |
| --- | --- |
| `APP_URL` | Ở máy: `http://localhost:3000`. Trên Vercel: URL HTTPS cố định của deployment dùng demo |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên ít nhất 32 byte, giữ ổn định giữa các lần deploy |
| `SUPABASE_URL` | Project URL trong Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Key phía máy chủ của project Supabase, có quyền `service_role` |
| `GEMINI_API_KEY` | Key của project trong Google AI Studio |
| `GEMINI_MODEL` | Có thể để trống để dùng mặc định trong `src/adapters/gemini-reader.ts`; nếu điền, chọn model mà key truy cập được |
| `DEMO_AI_LIMIT` | Giới hạn số lần gọi AI mỗi phiên Xem thử; mặc định 10 |
| `GOOGLE_CLIENT_ID` | OAuth client loại Web, thường kết thúc bằng `.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Client secret của chính OAuth client đó |
| `GOOGLE_REDIRECT_URI` | Ở máy: `http://localhost:3000/api/auth/gmail/callback`; trên Vercel: `https://<tên-miền>/api/auth/gmail/callback`. Có thể để trống để app suy ra từ `APP_URL` |
| `TOKEN_ENCRYPTION_KEY` | 32 byte ngẫu nhiên biểu diễn bằng đúng 64 ký tự hex; giữ ổn định để đọc được token đã lưu |
| `CRON_SECRET` | Chuỗi ngẫu nhiên ít nhất 32 byte; cùng giá trị với cấu hình Supabase Cron |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Cặp khóa VAPID dành cho push (#16) và địa chỉ liên hệ dạng `mailto:<email-nhóm>` hoặc URL HTTPS |

Có thể tạo riêng từng chuỗi ngẫu nhiên bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`, rồi dán trực tiếp vào file môi trường. Không gửi kết quả vào issue, chat hay commit. Chỉ VAPID public key được có tiền tố `NEXT_PUBLIC_`.

Sau khi điền, chạy tại gốc repo:

```bash
node --env-file=.env.local scripts/check-setup.mjs
node --env-file=.env.local scripts/check-setup.mjs --online
```

Lệnh đầu chỉ kiểm tra định dạng và sự hiện diện của biến. `--online` đọc schema Supabase và danh sách model Gemini, không ghi cơ sở dữ liệu, không gọi AI sinh nội dung và không in giá trị khóa. Mã thoát `1` nghĩa là còn thiếu/sai cấu hình. Các biến đã có trong môi trường shell được Node ưu tiên hơn file; kiểm tra đúng môi trường đang chạy app.

## 2. Supabase

1. Dùng project thuộc gói Free, kiểm tra Billing và không bật dịch vụ tính phí.
2. Trong SQL Editor của đúng project, chạy `supabase/migrations/0001_initial_schema.sql`. Migration bật RLS trên các bảng; trình duyệt truy cập dữ liệu qua API của app.
3. Lấy Project URL và key phía máy chủ trong Project Settings / API Keys vào hai biến Supabase. Không dùng publishable/anon key thay cho key máy chủ. Xem [tài liệu API keys](https://supabase.com/docs/guides/getting-started/api-keys).
4. Chạy kiểm tra `--online` ở trên. Khi mở app, `GET /api/health` phải trả `ok: true`, `storageMode: "supabase"`, `schemaVersion: "0001"` hoặc `"0002"`. Trả `"memory"` chỉ cho biết đang dùng kho tạm, chưa chứng minh Supabase hoạt động.
5. Người thứ hai xác minh có thể truy cập project hoặc tự chạy app bằng biến môi trường được chia sẻ qua kênh riêng của nhóm.

Không dùng MemoryStore làm kho cho demo Vercel: dữ liệu trong bộ nhớ không bảo đảm tồn tại giữa các lần gọi máy chủ.

## 3. Gemini

1. Mở [Google AI Studio](https://aistudio.google.com/api-keys), chọn project và key dành cho thử nghiệm; không bật thanh toán nếu nhóm chỉ dùng miễn phí.
2. Kiểm tra model, usage tier và hạn mức hiện tại trong AI Studio. Hạn mức áp dụng theo project và model, nên key hợp lệ chưa chứng minh còn đủ lượt để demo. Xem [tài liệu rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).
3. Điền key ở máy và trên Vercel. Chỉ thử với thông báo giả lập. Bộ dữ liệu mẫu chung và phép đo chất lượng AI thuộc #17 và #18; chưa có số đo thì chưa công bố độ chính xác.

## 4. Google OAuth và Gmail thử nghiệm

1. Trong [Google Cloud Console](https://console.cloud.google.com/), chọn đúng project, vào APIs & Services / Library và bật **Gmail API**.
2. Trong Google Auth Platform, điền Branding (tên UniFlow, email hỗ trợ của nhóm), chọn Audience **External**, giữ Publishing status **Testing**.
3. Trong Data Access, chỉ khai báo các scope mà code đang xin: `openid`, `email`, `profile` và `https://www.googleapis.com/auth/gmail.readonly`. Không thêm quyền gửi hoặc sửa Gmail.
4. Chuẩn bị một Gmail riêng chỉ chứa thông báo giả lập, rồi thêm địa chỉ đó vào **Test users**. Không kết nối hộp thư cá nhân.
5. Trong Clients, tạo OAuth client loại **Web application**. Authorized JavaScript origins gồm `http://localhost:3000` và origin HTTPS Vercel khi có. Authorized redirect URIs gồm chính xác:

   ```text
   http://localhost:3000/api/auth/gmail/callback
   https://<tên-miền-vercel>/api/auth/gmail/callback
   ```

   Thay tên miền trước khi lưu. Không dùng wildcard; phân biệt giao thức, tên miền, cổng, đường dẫn và dấu `/` cuối. Nên dùng một URL Vercel cố định cho demo thay vì mỗi lần một preview URL.

6. Điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL` và callback tương ứng vào môi trường. Khởi động lại app ở máy hoặc redeploy Vercel sau khi đổi biến.
7. Bấm **Kết nối Gmail**, chọn Gmail thử nghiệm và cấp quyền đọc. Trong **Nguồn**, kiểm tra địa chỉ hộp thư rồi bấm **Đồng bộ ngay**. Đối chiếu trích dẫn với thông báo giả lập trong hộp thư.
8. Thử ngắt kết nối và kết nối lại. Ghi ngày kết nối gần nhất vào biên bản diễn tập. OAuth External ở chế độ Testing có refresh token hết hạn sau 7 ngày khi xin quyền Gmail; cần kết nối lại trước demo. Xem [quy định hết hạn token của Google](https://developers.google.com/identity/protocols/oauth2#expiration) và [luồng OAuth Web](https://developers.google.com/identity/protocols/oauth2/web-server).

Lỗi `redirect_uri_mismatch`: đối chiếu callback trong Google Console với biến của đúng deployment. Lỗi truy cập do test user: kiểm tra Gmail đang chọn có trong Audience / Test users của đúng project.

## 5. Vercel và cron

1. Dùng tài khoản/gói miễn phí đáp ứng điều kiện của nhóm. Import repo `duyna19/hackathon-gdg-goofy-team`, chọn Next.js và Root Directory là gốc repo.
2. Chọn đúng nhánh có code app; tại thời điểm viết hướng dẫn, workspace đang ở `feat/uniflow-v1`. Không mặc định rằng nhánh mặc định đã có toàn bộ code.
3. Điền các biến tương ứng từ bảng trên vào Project Settings / Environment Variables. Đặt scope Production/Preview đúng deployment đang dùng. `APP_URL` và callback trên Vercel phải dùng URL Vercel, không sao chép giá trị localhost. Xem [cách quản lý biến môi trường](https://vercel.com/docs/environment-variables/managing-environment-variables).
4. Deploy; khi đã có URL cố định, cập nhật `APP_URL`, callback ở Vercel và Google Console rồi redeploy. Kiểm tra trang đầu và `/api/health` trên chính URL đó.
5. Sau khi endpoint Vercel hoạt động, mở bản sao của `supabase/migrations/0002_cron_sync.sql` trong SQL Editor. Thay `<YOUR_VERCEL_DOMAIN>` và `<YOUR_CRON_SECRET>` bằng giá trị thật **chỉ trong SQL Editor**, rồi chạy. Không sửa file tracked thành khóa thật. Migration bật `pg_cron`/`pg_net`, tạo job `uniflow-sync-30s` gọi `POST /api/cron/sync`. Xem [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart).
6. Kiểm tra lịch sử chạy job và HTTP response. Schema `0002` chỉ là dấu migration, không chứng minh cron gọi endpoint thành công. Nếu Vercel Deployment Protection chặn request, chọn deployment có thể nhận request cron; không đưa URL bảo vệ chưa được cấu hình vào demo.
7. Người thứ hai mở đúng deployment và xác minh truy cập cần thiết hoặc chạy được ở máy với biến riêng. Lưu bằng chứng không chứa khóa/token vào biên bản.

## Trạng thái cần xác nhận

- [ ] #3: Supabase Free, Vercel Free, hạn mức Gemini, biến trên cả hai môi trường, hai người truy cập được.
- [ ] #4: Gmail API, OAuth Testing, scope chỉ đọc, Web client và callback, Gmail thử nghiệm trong Test users, nhóm biết mốc 7 ngày.
- [ ] #19: hai lượt demo Gmail trên Vercel, phương án Xem thử, phép đo có người tham gia và kiểm tra trước demo theo [DEMO.md](./DEMO.md).
