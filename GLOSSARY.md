# Đồng bộ & Duyệt lịch

Gom thông báo học tập của một sinh viên từ nhiều nguồn thành lịch nháp, để sinh viên duyệt trước khi thành lịch chính thức.

## Đầu vào

**Nguồn** (Source):
Nền tảng nơi sinh viên nhận thông báo: Gmail, Outlook hoặc Teams.
_Avoid_: Kênh (trong Teams, "kênh" là một thứ khác), app, platform

**Kết nối** (Connection):
Quyền chỉ đọc mà sinh viên cấp trên một tài khoản ở một nguồn.
_Avoid_: Đăng nhập, liên kết, tích hợp

**Thông báo** (Notice):
Một email hoặc tin nhắn gốc đến từ một nguồn. Một thông báo có thể nói về không, một hoặc nhiều mục lịch.
_Avoid_: Tin, mail, message, notification

**Dán nhanh** (Quick paste):
Thông báo do sinh viên tự dán vào, dùng khi nguồn của nó chưa kết nối được.
_Avoid_: Nhập tay, import

**Trích dẫn** (Citation):
Đoạn nguyên văn trong một thông báo làm căn cứ cho mục lịch, kèm nguồn và thời điểm gửi.
_Avoid_: Quote, bằng chứng

**Thông báo trùng** (Duplicate notice):
Thông báo nói về một mục lịch đã có mà không đổi điều gì. Nó chỉ thêm một trích dẫn cho mục đó.
_Avoid_: Trùng lịch (đó là xung đột)

**Thông báo bị lọc** (Filtered notice):
Thông báo không nói về mục lịch nào, hoặc chỉ nói về việc đã qua.
_Avoid_: Tin rác, spam, nhiễu

**Dữ liệu mẫu** (Sample data):
Bộ thông báo giả lập để xem thử app mà không cần kết nối nguồn nào.
_Avoid_: Mock, demo data

## Lịch

**Mục lịch** (Schedule item):
Một việc cần có mặt trên lịch, là sự kiện hoặc deadline, dựa trên một hay nhiều trích dẫn.
_Avoid_: Task, công việc, cuộc hẹn

**Sự kiện** (Event):
Mục lịch chiếm một khoảng giờ, ví dụ buổi học, buổi thi, họp câu lạc bộ. Không dùng từ này để chỉ chung cả deadline.
_Avoid_: Buổi, lịch hẹn

**Deadline** (Deadline):
Mục lịch là một mốc hạn, không chiếm khoảng giờ. Nếu thông báo chỉ ghi ngày thì hiểu là phải xong trước ngày đó.
_Avoid_: Hạn chót, due, task

**Lịch nháp** (Draft schedule):
Các mục lịch và bản cập nhật đang chờ sinh viên duyệt.
_Avoid_: Hàng đợi, inbox

**Lịch chính thức** (Official schedule):
Các mục lịch sinh viên đã duyệt.
_Avoid_: Lịch cá nhân, agenda (đó là một cách hiển thị)

**Bản cập nhật** (Update):
Thay đổi mà một thông báo mới hơn đề xuất cho một mục lịch đã duyệt. Lịch chính thức giữ nguyên cho đến khi sinh viên duyệt nó.
_Avoid_: Tin sửa, phiên bản mới

**Báo hủy** (Cancellation):
Bản cập nhật cho biết mục lịch không còn diễn ra.
_Avoid_: Xóa lịch

**Xung đột** (Conflict):
Hai sự kiện có khoảng giờ giao nhau. Deadline không bao giờ gây xung đột.
_Avoid_: Trùng (từ này dành cho thông báo trùng), đụng lịch

**Cần xem lại** (Needs review):
Nhãn của mục lịch mà thông báo gốc còn thiếu hoặc mơ hồ.
_Avoid_: Lỗi, không chắc chắn

**Độ gấp** (Urgency):
Khoảng cách từ bây giờ đến thời điểm của mục lịch, càng gần càng gấp. Với bản cập nhật thì tính theo thời điểm sớm hơn giữa cũ và mới.
_Avoid_: Khẩn cấp (đây là thứ tự, không phải nhãn có hoặc không), ưu tiên

**Mức ưu tiên** (Priority):
Mức quan trọng cao, vừa hoặc thấp do AI gợi ý và sinh viên sửa được. Nó không quyết định thứ tự hiển thị hay push.
_Avoid_: Độ gấp

**Push** (Push alert):
Tin ngắn app gửi tới thiết bị của sinh viên khi Lịch nháp có việc mới.
_Avoid_: Thông báo (đó là thứ đến từ nguồn), notification

## Hành động của sinh viên

**Duyệt** (Approve):
Chấp nhận một mục lịch nháp hoặc bản cập nhật vào lịch chính thức.
_Avoid_: Xác nhận, lưu, accept

**Bỏ qua** (Dismiss):
Từ chối một mục lịch nháp hoặc bản cập nhật, lịch chính thức không đổi.
_Avoid_: Xóa, reject

**Tách** (Split):
Đưa một thông báo ra khỏi mục lịch mà nó đã bị gộp nhầm vào.
_Avoid_: Hủy gộp, unmerge

**Gỡ** (Remove):
Đưa một mục lịch đã duyệt ra khỏi lịch chính thức, vào danh sách đã bỏ qua.
_Avoid_: Xóa, hủy (đó là báo hủy)
