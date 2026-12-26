# Đồng bộ nền bằng Supabase Cron, token Gmail giữ trên máy chủ

App phải lấy thông báo mới cả khi sinh viên đã đóng app, và toàn bộ hạ tầng phải miễn phí. Vì vậy máy chủ giữ refresh token Gmail (mã hóa, chỉ quyền đọc), và Supabase Cron gọi endpoint đồng bộ trên Vercel mỗi 30 giây. Dữ liệu nằm trong Supabase thay vì Firestore, lựa chọn đầu tiên trong proposal, vì hàm chạy định kỳ của Firebase đòi gói Blaze có thanh toán, còn cron của Vercel Hobby chỉ chạy một lần mỗi ngày.

## Considered Options

- **Chỉ đồng bộ khi app đang mở, token nằm trong trình duyệt**: máy chủ không giữ quyền đọc hộp thư của ai, nhưng đóng app là ngừng đồng bộ. Bị loại vì yêu cầu là chạy nền.
- **Gmail push qua Cloud Pub/Sub**: thông báo tới nhanh hơn, nhưng thêm nhiều bước cấu hình, và chưa xác nhận được có dùng được khi không bật thanh toán.

## Consequences

- Ai đọc được cơ sở dữ liệu lẫn khóa mã hóa thì đọc được hộp thư. Khóa mã hóa phải nằm ngoài cơ sở dữ liệu, và khi ngắt kết nối phải thu hồi token ở Google.
- Khi OAuth của Google còn ở chế độ Testing, refresh token hết hạn sau 7 ngày và sinh viên phải kết nối lại.
- Nếu Supabase Cron gặp trục trặc, cron-job.org có thể gọi cùng endpoint đó mỗi phút, cũng miễn phí.
