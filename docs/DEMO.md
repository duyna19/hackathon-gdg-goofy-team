# Diễn tập và đo thời gian

Biên bản cho [#19](https://github.com/duyna19/hackathon-gdg-goofy-team/issues/19). Đây là kịch bản và mẫu ghi nhận; **chưa có kết quả diễn tập hoặc số đo thời gian**.

## Điều kiện bắt đầu

- Hoàn tất [SETUP.md](./SETUP.md), dùng URL Vercel cố định và Gmail chỉ chứa thông báo giả lập.
- Hoàn thành #16 (push), #17 (bộ dữ liệu mẫu và Xem thử); dùng chính bộ mẫu #17 cho demo, Xem thử, phép đo AI #18 và phép đo thời gian. Không tự tạo bộ khác để thay thế.
- Ghi commit, ngày gốc và phiên bản bộ mẫu; kiểm tra đáp án đã được người trong nhóm duyệt. Các mốc tương đối phải được tính về cùng ngày gốc trong hai cách làm.
- Có hai người: một người thao tác, một người gửi thông báo đổi giờ từ thiết bị khác và quan sát. Xác minh quota đủ cho hai lượt Gmail, một lượt Xem thử và các lượt đo.

Hiện chưa được coi là sẵn sàng demo chỉ vì tạo được phiên Xem thử: cần thấy lịch nháp đã nạp từ bộ mẫu qua AI thật. Tương tự, quy tắc push trong module lõi chưa chứng minh thiết bị nhận push thật.

## Kiểm tra ngay trước demo

- [ ] Ghi ngày giờ; Gmail thử nghiệm đã kết nối lại trong 7 ngày gần nhất.
- [ ] Supabase đang hoạt động; `/api/health` của Vercel dùng `supabase`, không phải kho tạm. Project Free ít hoạt động có thể bị tạm dừng sau 7 ngày; xem [chính sách Supabase](https://supabase.com/docs/guides/platform/free-project-pausing).
- [ ] AI Studio cho thấy model đang dùng còn đủ quota; ghi thời điểm kiểm tra, không chụp key.
- [ ] Cron gọi được endpoint; thiết bị thử nghiệm đã cấp quyền nhận push, trình duyệt hỗ trợ vẫn chạy.
- [ ] Có thể mở phiên Xem thử mới và dùng Dán nhanh; phương án này vẫn cần Gemini, không phải chế độ ngoại tuyến.

## Kịch bản chính trên Vercel: chạy hai lần liên tiếp

Trước mỗi lần, khôi phục cùng trạng thái xuất phát bằng tài khoản/bộ dữ liệu thử nghiệm riêng hoặc quy trình reset dữ liệu thử nghiệm đã thống nhất. Không xóa dữ liệu ngoài phạm vi thử nghiệm. Ghi reset vào biên bản; không tính đó là thao tác của kịch bản.

1. Kết nối Gmail thử nghiệm, bấm **Đồng bộ ngay** để xử lý khoảng 12 thông báo mẫu. Đối chiếu số mục nháp và thông báo đã lọc với đáp án bộ mẫu.
2. Mở một mục, đối chiếu trích dẫn nguyên văn. Duyệt buổi học và buổi họp nhóm dùng cho bước đổi giờ; duyệt deadline chỉ có ngày, kiểm tra hiển thị **Trước D/M** theo ngày đã sinh trong bộ mẫu.
3. Dán thông báo Teams về cùng sự kiện. Kiểm tra mục cũ có hai trích dẫn và không xuất hiện mục lịch trùng.
4. Đóng tab app nhưng giữ trình duyệt chạy. Người còn lại gửi thông báo giả lập dời giờ buổi học từ thiết bị khác; ghi thời điểm gửi và nhận push.
5. Bấm push. Kiểm tra mở đúng mục trong lịch nháp, thấy giờ cũ → giờ mới và cảnh báo xung đột với buổi họp nhóm đã duyệt. Lịch chính thức phải vẫn giữ giờ cũ trước khi duyệt.
6. Duyệt bản cập nhật, kiểm tra lịch tuần đổi đúng giờ mới. Đồng bộ lại để xác minh không sinh mục trùng.

| Lượt | Ngày giờ, URL, commit, bộ mẫu/ngày gốc | Người thao tác / quan sát | Bước 1–6, lỗi và bằng chứng | Kết quả |
| --- | --- | --- | --- | --- |
| 1 | Chưa chạy | Chưa ghi | Chưa có | Chưa đánh giá |
| 2 | Chưa chạy | Chưa ghi | Chưa có | Chưa đánh giá |

Chỉ đánh dấu đạt khi cả hai lượt liên tiếp đi hết bước 1–6 không lỗi. Nếu sửa code/cấu hình giữa chừng, ghi rõ và chạy lại hai lượt trên bản đã sửa.

## Phương án dự phòng không dùng Gmail

Mở cửa sổ/phiên mới, bấm **Xem thử**, không cấp quyền Gmail. Dùng bộ mẫu #17 qua AI thật: xem trích dẫn, duyệt deadline chỉ có ngày và sự kiện, sửa mục thiếu ngày, bỏ qua/khôi phục, Dán nhanh để gộp hai nguồn, kiểm tra bản cập nhật gây xung đột rồi duyệt và xem lịch tuần.

Xem thử không gửi push theo spec, nên không dùng bước nhận push làm tiêu chí của phương án này. Ghi rõ thay bước 4–5 bằng bản cập nhật từ bộ mẫu. Đối chiếu gộp, báo hủy, hai việc trong một thông báo và lịch lặp với đáp án chung.

| Ngày giờ / URL / commit / bộ mẫu | Người thử | Kết quả và bước lỗi |
| --- | --- | --- |
| Chưa chạy | Chưa ghi | Chưa đánh giá |

## Đo làm tay và làm bằng app

Mục tiêu: đo thời gian đưa **cùng bộ thông báo giả lập** về lịch cuối đúng theo cùng đáp án. Đây là phép đo thời gian thao tác, tách khỏi độ chính xác AI ở #18.

1. Ghi số người tham gia thực tế và công cụ lịch dùng cho cách làm tay. Mỗi người thực hiện cả hai cách; cho làm quen trước, không tính lượt làm quen.
2. Dùng cùng nội dung, thứ tự thông báo, ngày gốc và trạng thái lịch ban đầu. Chia cùng các đợt thông báo ban đầu/đổi giờ/báo hủy cho cả hai cách. Không để người tham gia xem đáp án trước khi đo.
3. Đổi thứ tự hai cách giữa các người tham gia để giảm ảnh hưởng học thuộc. Nếu chỉ có một người, ghi rõ thứ tự đã dùng và giới hạn của phép đo.
4. **Làm tay**: bắt đầu khi người tham gia mở thông báo đầu tiên; đọc, nhập, gộp và cập nhật lịch bằng công cụ đã chọn.
5. **Bằng app**: bắt đầu trước khi bấm Đồng bộ ngay/Xem thử trên trạng thái xuất phát; tính cả chờ AI/đồng bộ, đọc trích dẫn, duyệt, sửa sai và xử lý cập nhật.
6. Cả hai cách kết thúc khi người tham gia báo hoàn tất. Người quan sát đối chiếu đáp án, ghi lỗi và tiếp tục đồng hồ nếu cần sửa cho đúng. Ghi riêng thời gian nghỉ chủ động giữa các đợt; áp dụng cùng cách tính cho hai phương án. Không trừ độ trễ dịch vụ của riêng app.
7. Ghi mọi lượt lỗi hoặc bị gián đoạn; không bỏ lượt chậm để tăng kết quả. Lượt không hoàn thành để trạng thái **Không hoàn thành**, không điền 0 giây.

| Mã người | Lượt | Thứ tự | Ngày / commit / model / bộ mẫu | Công cụ làm tay | Tay (giây) | App (giây) | Lỗi / sửa / gián đoạn | Hoàn thành đúng? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chưa đo | | | | | | | | |

Với mỗi cặp hoàn thành đúng: số giây giảm = `tay − app`; phần trăm giảm = `(tay − app) / tay × 100%` (tay phải lớn hơn 0). Giữ kết quả âm nếu app chậm hơn. Khi tổng hợp, nêu số người, số cặp hợp lệ/tổng số lượt, trung vị thời gian của mỗi cách và trung vị phần trăm của từng cặp; không coi nhiều lượt của một người là nhiều người.

Chỉ cập nhật README sau khi có bảng ghi nhận đầy đủ. Mọi kết luận phải nêu đây là dữ liệu giả lập và mẫu người thử nhỏ; không suy rộng sang hộp thư thật. Đính kèm bằng chứng đã che email, token, key và dữ liệu cá nhân.
