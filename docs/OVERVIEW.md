# UNIFLOW – HỆ THỐNG QUẢN LÝ VÀ TỐI ƯU LỊCH TRÌNH HỌC TẬP CÁ NHÂN ỨNG DỤNG TRÍ TUỆ NHÂN TẠO

**Tên tiếng Anh:** UniFlow – AI-powered Personal Schedule Management System

---

# CHƯƠNG 1. GIỚI THIỆU ĐỀ TÀI

## 1.1. Đặt vấn đề

### 1.1.1. Bối cảnh

Trong môi trường đại học hiện nay, sinh viên thường xuyên tiếp nhận thông tin học tập từ nhiều nền tảng khác nhau như Microsoft Teams, Outlook, Email, hệ thống quản lý học tập (LMS), Google Calendar và các ứng dụng quản lý công việc.

Những nền tảng này đóng vai trò quan trọng trong việc hỗ trợ hoạt động học tập. Tuy nhiên, thông tin thường tồn tại riêng lẻ, chưa được tổ chức thành một hệ thống quản lý thống nhất.

Sinh viên phải tự kiểm tra thông báo, đọc nội dung, xác định các công việc cần thực hiện, ghi nhớ deadline và cập nhật lịch trình cá nhân. Khi có thay đổi về lịch học hoặc thời hạn nộp bài, sinh viên còn phải tự đánh giá những công việc bị ảnh hưởng và sắp xếp lại kế hoạch.

Điều này làm gia tăng khối lượng công việc quản lý, gây quá tải thông tin và làm tăng nguy cơ bỏ sót những nhiệm vụ quan trọng.

### 1.1.2. Những hạn chế của các giải pháp hiện tại

Các ứng dụng quản lý lịch và công việc hiện nay thường tập trung vào việc cho phép người dùng nhập, lưu trữ và hiển thị thông tin.

Tuy nhiên, chúng còn một số hạn chế:

- Chưa tự động tổng hợp thông tin từ nhiều nguồn học tập.
- Chưa có khả năng hiểu và phân loại nội dung thông báo một cách linh hoạt.
- Chưa hỗ trợ tốt việc phát hiện những thông báo trùng lặp hoặc liên quan đến nhau.
- Chưa chủ động đánh giá tác động của những thay đổi đối với kế hoạch hiện tại.
- Chưa cá nhân hóa việc phân bổ thời gian dựa trên thói quen và lịch sử làm việc của sinh viên.

### 1.1.3. Động lực lựa chọn đề tài

Từ những vấn đề trên, đề tài UniFlow được đề xuất nhằm xây dựng một hệ thống quản lý lịch trình học tập cá nhân có khả năng tự động tiếp nhận, phân tích, tổ chức và thích ứng với những thay đổi trong môi trường học tập.

Khác với một ứng dụng lịch truyền thống, UniFlow hướng đến việc sử dụng các kỹ thuật trí tuệ nhân tạo để hỗ trợ quá trình xử lý thông tin, bao gồm:

- Computer Vision: nhận diện và trích xuất thông tin từ ảnh chụp, tài liệu.
- Machine Learning: phân loại thông báo, nhận diện mức độ quan trọng và dự đoán đặc điểm công việc.
- Natural Language Processing: phân tích nội dung và nhận diện sự tương đồng giữa các thông báo.
- Constraint Optimization: tìm kiếm phương án sắp xếp lịch trình phù hợp với các ràng buộc.

Thông qua đó, hệ thống hướng đến việc giảm thiểu các thao tác quản lý thủ công và hỗ trợ sinh viên chủ động kiểm soát lịch trình cá nhân.

## 1.2. Mục tiêu và phạm vi đề tài

### 1.2.1. Mục tiêu

Mục tiêu tổng quát là xây dựng hệ thống UniFlow hỗ trợ quản lý và tối ưu lịch trình học tập cá nhân bằng cách kết hợp các kỹ thuật trí tuệ nhân tạo và thuật toán xử lý dữ liệu.

Các mục tiêu cụ thể:

1. Xây dựng hệ thống tiếp nhận thông tin từ văn bản, hình ảnh và tài liệu học tập.
2. Phân tích, phân loại và trích xuất các thông tin quan trọng như môn học, công việc, deadline và sự kiện.
3. Phát hiện những thông báo trùng lặp hoặc có nội dung liên quan.
4. Xây dựng lịch trình cá nhân thống nhất từ những thông tin đã được xử lý.
5. Phát hiện xung đột và những thay đổi ảnh hưởng đến lịch trình.
6. Đề xuất phương án điều chỉnh lịch dựa trên các ràng buộc và mức độ ưu tiên.
7. Nghiên cứu khả năng cá nhân hóa lịch trình dựa trên lịch sử hoạt động của người dùng.
8. Đảm bảo người dùng có quyền kiểm soát và xác nhận những thay đổi quan trọng.

### 1.2.2. Phạm vi đề tài

**Đối tượng sử dụng:**

Sinh viên đại học có nhu cầu quản lý lịch học, deadline, bài tập, sự kiện và các hoạt động cá nhân.

**Phạm vi chức năng:**

- Quản lý thông báo học tập.
- Nhận diện và trích xuất thông tin từ văn bản, hình ảnh.
- Phân loại thông báo bằng các kỹ thuật AI.
- Phát hiện thông báo trùng lặp.
- Quản lý công việc, deadline và sự kiện.
- Hiển thị lịch trình cá nhân.
- Phát hiện xung đột lịch.
- Đề xuất điều chỉnh lịch trình.
- Hỗ trợ cá nhân hóa kế hoạch học tập ở mức độ phù hợp với dữ liệu thu thập được.

**Phạm vi dữ liệu:**

Hệ thống có thể sử dụng dữ liệu nhập trực tiếp, tài liệu mẫu và dữ liệu giả lập từ Microsoft Teams, Email hoặc LMS.

Việc tích hợp thực tế với các nền tảng bên ngoài không phải yêu cầu bắt buộc của phiên bản đầu tiên.

**Phạm vi AI:**

Tập trung nghiên cứu và ứng dụng Computer Vision, Machine Learning, NLP và các phương pháp tối ưu hóa. Generative AI có thể được sử dụng như một thành phần hỗ trợ xử lý ngôn ngữ tự nhiên, nhưng không phải công nghệ AI duy nhất hoặc trọng tâm của hệ thống.

## 1.3. Định hướng giải pháp

UniFlow được xây dựng dựa trên ba giai đoạn chính:

### CAPTURE – Thu thập thông tin

Tiếp nhận thông tin từ nhiều nguồn khác nhau, bao gồm văn bản, hình ảnh và tài liệu.

Ứng dụng OCR, NLP và Machine Learning để nhận diện, trích xuất và phân loại thông tin.

### ORGANIZE – Tổ chức thông tin

Chuyển đổi dữ liệu đã xử lý thành các đối tượng có cấu trúc như Task, Deadline, Event và Reminder.

Sử dụng các thuật toán so khớp và phân tích tương đồng để phát hiện dữ liệu trùng lặp, liên kết thông tin và tổ chức lịch trình.

### ADAPT – Thích ứng lịch trình

Theo dõi những thay đổi ảnh hưởng đến kế hoạch hiện tại.

Kết hợp thuật toán phát hiện xung đột, dự đoán và tối ưu hóa để tìm ra phương án sắp xếp phù hợp.

Hệ thống trình bày lịch cũ, lịch đề xuất và lý do điều chỉnh để người dùng quyết định chấp nhận hoặc từ chối.

## 1.4. Bố cục đồ án

Đồ án được tổ chức thành sáu chương:

- **Chương 1 – Giới thiệu đề tài:** Trình bày bối cảnh, vấn đề, mục tiêu và định hướng giải pháp.
- **Chương 2 – Khảo sát và phân tích yêu cầu:** Khảo sát các hệ thống hiện có, xác định yêu cầu và mô hình hóa chức năng.
- **Chương 3 – Nền tảng lý thuyết và công nghệ sử dụng:** Trình bày những kiến thức về AI, thuật toán, kiến trúc và công nghệ được ứng dụng.
- **Chương 4 – Phân tích thiết kế, triển khai và đánh giá hệ thống:** Trình bày thiết kế kiến trúc, cơ sở dữ liệu, giao diện, cài đặt và kiểm thử.
- **Chương 5 – Các giải pháp và đóng góp nổi bật:** Làm rõ những giải pháp kỹ thuật và điểm khác biệt của UniFlow.
- **Chương 6 – Kết luận và hướng phát triển:** Tổng kết kết quả và đề xuất những hướng phát triển tiếp theo.

---

# CHƯƠNG 2. KHẢO SÁT VÀ PHÂN TÍCH YÊU CẦU

## 2.1. Khảo sát hiện trạng

### 2.1.1. Khảo sát nhu cầu người dùng

Đối tượng khảo sát là sinh viên đại học có nhu cầu quản lý nhiều môn học, deadline và hoạt động cá nhân.

Những vấn đề cần khảo sát:

- Số lượng nền tảng sinh viên sử dụng để tiếp nhận thông báo.
- Cách sinh viên hiện tại quản lý deadline.
- Tần suất bỏ sót hoặc quên nhiệm vụ.
- Cách xử lý khi lịch học thay đổi.
- Khó khăn khi sắp xếp thời gian học tập và hoạt động cá nhân.
- Mức độ quan tâm đến các chức năng tự động hóa bằng AI.

Có thể thực hiện khảo sát bằng bảng hỏi và phỏng vấn để xác định nhu cầu thực tế.

### 2.1.2. Khảo sát các hệ thống tương tự

Một số hệ thống có chức năng liên quan:

| Hệ thống | Chức năng chính | Hạn chế hoặc khoảng trống UniFlow hướng đến |
|---|---|---|
| Google Calendar | Quản lý sự kiện và lịch | Người dùng vẫn phải chủ động nhập và tổ chức thông tin |
| Todoist | Quản lý nhiệm vụ | Tập trung vào task management |
| Reclaim.ai | Tự động sắp xếp lịch | Tập trung vào quản lý thời gian và lịch làm việc |
| Schedly | Hỗ trợ tổ chức lịch học | Hướng đến quy trình quản lý học tập |
| Microsoft Outlook | Email và lịch | Thông tin cần được tổng hợp từ nhiều nguồn |

Không mặc định UniFlow có tính năng vượt trội hơn tất cả những sản phẩm trên. Mục tiêu khảo sát là xác định khoảng trống chức năng và cơ hội tạo ra giá trị riêng.

### 2.1.3. Đánh giá và xác định yêu cầu

Từ kết quả khảo sát, hệ thống cần đáp ứng ba yêu cầu chính:

1. Giảm thao tác nhập liệu và tổng hợp thông tin thủ công.
2. Hỗ trợ phát hiện và quản lý những thay đổi trong lịch trình.
3. Đưa ra đề xuất có căn cứ, phù hợp với nhu cầu cá nhân.

## 2.2. Tổng quan chức năng

### 2.2.1. Biểu đồ Use Case tổng quát

**Tác nhân chính:**

- Student: Người sử dụng hệ thống.

**Các nhóm chức năng:**

1. Quản lý tài khoản và hồ sơ cá nhân.
2. Quản lý nguồn thông tin.
3. Tiếp nhận và phân tích thông báo.
4. Quản lý môn học và công việc.
5. Quản lý lịch trình.
6. Phân tích và tối ưu lịch trình.
7. Quản lý các đề xuất điều chỉnh.

**Các Use Case chính:**

- UC01: Đăng nhập hệ thống.
- UC02: Quản lý hồ sơ cá nhân.
- UC03: Tiếp nhận thông báo.
- UC04: Phân tích thông báo bằng AI.
- UC05: Xác nhận thông tin được trích xuất.
- UC06: Quản lý môn học.
- UC07: Quản lý công việc và deadline.
- UC08: Xem lịch trình.
- UC09: Phát hiện thông báo trùng lặp.
- UC10: Phát hiện xung đột lịch.
- UC11: Đề xuất điều chỉnh lịch.
- UC12: Chấp nhận hoặc từ chối đề xuất.

### 2.2.2. Biểu đồ Use Case phân rã – Quản lý và phân tích thông báo

Chọn chức năng này để phân rã vì đây là điểm bắt đầu của quy trình CAPTURE → ORGANIZE.

Các Use Case thành phần:

- Tiếp nhận văn bản.
- Tải lên hình ảnh hoặc tài liệu.
- Nhận diện nội dung bằng OCR.
- Phân loại thông báo bằng Machine Learning.
- Trích xuất thông tin.
- Kiểm tra tính hợp lệ.
- Phát hiện thông báo trùng lặp.
- Xác nhận và lưu thông tin.

**Mô tả quan hệ:**

- Tiếp nhận thông báo là Use Case chính.
- Nhận diện OCR được thực hiện khi đầu vào là hình ảnh hoặc tài liệu cần nhận diện.
- Phân loại và trích xuất thông tin là các bước xử lý chính.
- Kiểm tra trùng lặp được thực hiện trước khi tạo dữ liệu mới.
- Người dùng có thể chỉnh sửa thông tin trước khi lưu.

### 2.2.3. Quy trình nghiệp vụ

**Quy trình 1: Tiếp nhận và xử lý thông báo**

1. Người dùng cung cấp nội dung thông báo.
2. Hệ thống xác định loại dữ liệu đầu vào.
3. Nếu là hình ảnh hoặc tài liệu, hệ thống thực hiện OCR.
4. Hệ thống phân tích và trích xuất thông tin.
5. Mô hình Machine Learning phân loại thông báo.
6. Hệ thống kiểm tra tính hợp lệ của dữ liệu.
7. Hệ thống so sánh với các thông báo hiện có để phát hiện trùng lặp.
8. Người dùng kiểm tra kết quả.
9. Thông tin được xác nhận và lưu vào hệ thống.

**Quy trình 2: Tạo và quản lý lịch trình**

1. Hệ thống tiếp nhận các Task, Deadline và Event.
2. Xác định thời gian, mức độ ưu tiên và thời lượng.
3. Kiểm tra các sự kiện cố định.
4. Xác định khoảng thời gian có thể thực hiện công việc.
5. Hiển thị lịch trình cá nhân.

**Quy trình 3: Thích ứng khi lịch trình thay đổi**

1. Hệ thống tiếp nhận thông báo thay đổi.
2. Phân tích thông tin mới.
3. Xác định những sự kiện và công việc bị ảnh hưởng.
4. Kiểm tra xung đột lịch trình.
5. Thuật toán tối ưu hóa tìm phương án thay thế.
6. Hệ thống trình bày lịch cũ và lịch mới.
7. Người dùng chấp nhận hoặc từ chối đề xuất.
8. Nếu chấp nhận, lịch trình được cập nhật.

## 2.3. Đặc tả chức năng

### 2.3.1. Đặc tả Use Case A – Phân tích thông báo bằng AI

| Thuộc tính | Mô tả |
|---|---|
| Mã Use Case | UC04 |
| Tên | Phân tích thông báo bằng AI |
| Tác nhân | Student |
| Mục đích | Chuyển nội dung thông báo thành dữ liệu có cấu trúc |
| Điều kiện trước | Người dùng đã cung cấp nội dung đầu vào |
| Điều kiện sau | Thông tin được trích xuất và hiển thị để xác nhận |

**Luồng sự kiện chính:**

1. Người dùng nhập nội dung hoặc tải tài liệu lên.
2. Hệ thống kiểm tra định dạng đầu vào.
3. Hệ thống sử dụng OCR nếu cần.
4. Hệ thống thực hiện phân loại thông báo.
5. Hệ thống trích xuất các trường thông tin.
6. Hệ thống kiểm tra dữ liệu.
7. Kết quả được hiển thị cho người dùng.
8. Người dùng xác nhận hoặc chỉnh sửa.
9. Hệ thống lưu thông tin.

**Luồng ngoại lệ:**

- E1: Không thể đọc nội dung tài liệu.
- E2: Nội dung không chứa thông tin học tập phù hợp.
- E3: Không xác định được ngày hoặc thời gian.
- E4: Phát hiện thông báo có khả năng trùng lặp.
- E5: Kết quả AI có độ tin cậy thấp.

Trong các trường hợp không chắc chắn, hệ thống không tự tạo thông tin còn thiếu mà yêu cầu người dùng xác nhận.

### 2.3.2. Đặc tả Use Case B – Đề xuất điều chỉnh lịch trình

| Thuộc tính | Mô tả |
|---|---|
| Mã Use Case | UC11 |
| Tên | Đề xuất điều chỉnh lịch trình |
| Tác nhân | Student |
| Mục đích | Tìm phương án điều chỉnh khi lịch trình thay đổi |
| Điều kiện trước | Người dùng đã có lịch trình và phát sinh thay đổi |
| Điều kiện sau | Đề xuất được hiển thị hoặc lịch được cập nhật sau xác nhận |

**Luồng sự kiện chính:**

1. Hệ thống tiếp nhận thông tin thay đổi.
2. Xác định những sự kiện bị ảnh hưởng.
3. Kiểm tra xung đột giữa các hoạt động.
4. Thu thập những ràng buộc liên quan.
5. Thuật toán tối ưu hóa tìm các khoảng thời gian phù hợp.
6. Hệ thống xếp hạng phương án đề xuất.
7. Hiển thị lịch cũ và lịch mới.
8. Người dùng xem xét đề xuất.
9. Người dùng chấp nhận hoặc từ chối.
10. Hệ thống cập nhật lịch nếu người dùng chấp nhận.

**Luồng ngoại lệ:**

- E1: Không tìm được khoảng thời gian phù hợp.
- E2: Có nhiều công việc cùng mức độ ưu tiên.
- E3: Thời gian còn lại không đủ để hoàn thành công việc.
- E4: Người dùng từ chối phương án.
- E5: Phát sinh thay đổi mới trong khi đang xử lý đề xuất.

## 2.4. Yêu cầu phi chức năng

### 2.4.1. Hiệu năng

- Giao diện phản hồi nhanh với những thao tác thông thường.
- Các thao tác xử lý thông báo phải có thời gian phản hồi hợp lý.
- Thuật toán kiểm tra xung đột cần xử lý hiệu quả khi số lượng sự kiện tăng.

### 2.4.2. Tính chính xác và tin cậy

- Không tự tạo deadline hoặc thời gian không tồn tại trong nguồn.
- Phân biệt dữ liệu được trích xuất và dữ liệu do người dùng bổ sung.
- Kiểm tra tính hợp lệ của ngày giờ trước khi lưu.
- Các đề xuất lịch phải tuân thủ những ràng buộc đã xác định.

### 2.4.3. Bảo mật và quyền riêng tư

- Chỉ thu thập dữ liệu cần thiết.
- Kiểm soát quyền truy cập dữ liệu người dùng.
- Không sử dụng dữ liệu cá nhân cho mục đích khác khi chưa có sự đồng ý.
- Bảo vệ thông tin được tải lên hệ thống.

### 2.4.4. Khả năng sử dụng

- Giao diện đơn giản, trực quan.
- Thể hiện rõ nguồn thông tin.
- Người dùng có thể chỉnh sửa kết quả AI.
- Các đề xuất phải giải thích được lý do.

### 2.4.5. Khả năng mở rộng và bảo trì

- Các thành phần xử lý AI được tách biệt với nghiệp vụ quản lý lịch.
- Dễ dàng bổ sung nguồn dữ liệu mới.
- Có thể thay đổi mô hình AI mà không cần thiết kế lại toàn bộ hệ thống.

---

# CHƯƠNG 3. NỀN TẢNG LÝ THUYẾT VÀ CÔNG NGHỆ SỬ DỤNG

## 3.1. Tổng quan về trí tuệ nhân tạo

Trình bày khái niệm AI, Machine Learning, Deep Learning và Natural Language Processing.

Làm rõ sự khác biệt giữa:

- Generative AI: tạo nội dung mới.
- Discriminative AI: phân loại hoặc dự đoán.
- Computer Vision: xử lý và nhận diện hình ảnh.
- Predictive Analytics: dự đoán dựa trên dữ liệu.
- Optimization Algorithms: tìm kiếm phương án tối ưu.

## 3.2. Các kỹ thuật AI được ứng dụng

### 3.2.1. Optical Character Recognition (OCR)

- Khái niệm và nguyên lý hoạt động.
- Tiền xử lý hình ảnh.
- Nhận diện ký tự.
- Hậu xử lý kết quả OCR.
- Ứng dụng trong nhận diện thông báo và tài liệu học tập.

### 3.2.2. Machine Learning cho phân loại thông báo

- Supervised Learning.
- Feature Extraction.
- TF-IDF.
- Naive Bayes.
- Logistic Regression.
- Đánh giá mô hình bằng Accuracy, Precision, Recall và F1-score.

### 3.2.3. Semantic Similarity và phát hiện dữ liệu trùng lặp

- Word Embeddings và Sentence Embeddings.
- Cosine Similarity.
- Phân cụm dữ liệu.
- Ngưỡng tương đồng.
- Ứng dụng trong phát hiện thông báo trùng lặp và liên kết thông tin.

### 3.2.4. Predictive Machine Learning

- Regression.
- Feature Engineering.
- Random Forest Regressor.
- Gradient Boosting.
- Đánh giá dự đoán bằng MAE và RMSE.

Ứng dụng dự kiến: ước lượng thời gian hoàn thành công việc dựa trên lịch sử hoạt động của người dùng.

### 3.2.5. Anomaly Detection

- Khái niệm phát hiện bất thường.
- Statistical Anomaly Detection.
- Isolation Forest.
- Ứng dụng trong phát hiện lịch trình quá tải hoặc phân bổ công việc bất thường.

### 3.2.6. Constraint Optimization

- Constraint Satisfaction Problem.
- Hard Constraints và Soft Constraints.
- Objective Function.
- Heuristic Search.
- Constraint Programming.

Ứng dụng trong tìm kiếm phương án sắp xếp công việc phù hợp với lịch trình cá nhân.

## 3.3. Các nền tảng và công nghệ phát triển

### 3.3.1. Frontend

- React hoặc Next.js.
- TypeScript.
- Tailwind CSS.
- Các thư viện hiển thị lịch và biểu đồ.

### 3.3.2. Backend

- Next.js API Routes hoặc FastAPI.
- RESTful API.
- Xử lý nghiệp vụ và xác thực dữ liệu.

### 3.3.3. Cơ sở dữ liệu

- Firebase Firestore hoặc PostgreSQL.
- Thiết kế dữ liệu người dùng, môn học, task, event và thông báo.

### 3.3.4. Công nghệ AI

Các công nghệ có thể sử dụng:

- PaddleOCR hoặc Tesseract.
- Scikit-learn.
- Sentence Transformers.
- Google Gemini API (thành phần hỗ trợ hiểu ngôn ngữ tự nhiên).
- Google OR-Tools.

### 3.3.5. Công cụ phát triển

- Visual Studio Code.
- Git và GitHub.
- Postman.
- Figma.
- Các công cụ kiểm thử và triển khai phù hợp.

---

# CHƯƠNG 4. PHÂN TÍCH THIẾT KẾ, TRIỂN KHAI VÀ ĐÁNH GIÁ HỆ THỐNG

## 4.1. Thiết kế kiến trúc

### 4.1.1. Lựa chọn kiến trúc phần mềm

Đề xuất kiến trúc Layered Architecture kết hợp Modular Design.

Các lớp chính:

1. Presentation Layer: giao diện người dùng.
2. Application Layer: điều phối các Use Case.
3. Business Logic Layer: xử lý nghiệp vụ.
4. AI Processing Layer: xử lý OCR, phân loại và phân tích dữ liệu.
5. Scheduling Engine: kiểm tra xung đột và tối ưu lịch.
6. Data Access Layer: truy cập và lưu trữ dữ liệu.

Lựa chọn kiến trúc này giúp hệ thống có cấu trúc rõ ràng, dễ phát triển và không tạo ra sự phức tạp không cần thiết.

### 4.1.2. Thiết kế tổng quan

Mô hình hoạt động tổng quát:

**User → Frontend → Backend → AI Processing → Scheduling Engine → Database → Frontend**

Trong đó:

- Frontend tiếp nhận dữ liệu và hiển thị kết quả.
- Backend điều phối các nghiệp vụ.
- AI Processing phân tích thông tin đầu vào.
- Scheduling Engine kiểm tra và tối ưu lịch trình.
- Database lưu trữ dữ liệu và lịch sử thay đổi.

### 4.1.3. Thiết kế chi tiết gói

Các package chính:

| Package | Trách nhiệm |
|---|---|
| Authentication | Xác thực và quản lý người dùng |
| User Management | Hồ sơ và tùy chỉnh cá nhân |
| Notification Management | Tiếp nhận và quản lý thông báo |
| AI Processing | OCR, phân loại và phân tích tương đồng |
| Course Management | Quản lý môn học |
| Task Management | Quản lý công việc và deadline |
| Calendar Management | Quản lý lịch trình |
| Conflict Detection | Phát hiện xung đột |
| Schedule Optimization | Tối ưu lịch |
| Adaptation Management | Quản lý các đề xuất điều chỉnh |

## 4.2. Thiết kế chi tiết

### 4.2.1. Thiết kế giao diện

Các giao diện chính:

**1. Smart Inbox**

- Danh sách thông báo.
- Nội dung gốc.
- Nguồn dữ liệu.
- Kết quả OCR và AI.
- Loại thông báo.
- Trạng thái xử lý.
- Chức năng xác nhận và chỉnh sửa.

**2. My Schedule**

- Lịch học.
- Deadline.
- Task.
- Event.
- Mức độ ưu tiên.
- Trạng thái công việc.
- Cảnh báo xung đột.

**3. Adaptation Center**

- Thông tin thay đổi.
- Các công việc bị ảnh hưởng.
- Lịch cũ.
- Lịch đề xuất.
- Lý do điều chỉnh.
- Chức năng Accept và Reject.

**4. AI Insights (nếu triển khai)**

- Thống kê thời gian thực hiện công việc.
- Xu hướng phân bổ thời gian.
- Dự đoán thời lượng công việc.
- Cảnh báo lịch trình quá tải.

### 4.2.2. Thiết kế lớp

Các lớp nghiệp vụ dự kiến:

- User.
- Course.
- Notification.
- ExtractedInformation.
- Task.
- Event.
- Schedule.
- TimeSlot.
- Conflict.
- ScheduleProposal.
- AIAnalysisResult.
- UserPreference.

Các lớp xử lý:

- OCRService.
- NotificationClassifier.
- InformationExtractor.
- DuplicateDetector.
- PriorityEstimator.
- ConflictDetector.
- ScheduleOptimizer.
- ScheduleAdaptationService.

### 4.2.3. Thiết kế cơ sở dữ liệu

Các bảng hoặc collection chính:

| Thực thể | Nội dung |
|---|---|
| Users | Thông tin người dùng |
| Courses | Thông tin môn học |
| Notifications | Thông báo đầu vào |
| ExtractedInformations | Dữ liệu được trích xuất |
| Tasks | Công việc |
| Events | Sự kiện và lịch cố định |
| Schedules | Lịch trình |
| ScheduleProposals | Đề xuất thay đổi |
| ScheduleHistory | Lịch sử cập nhật |
| UserPreferences | Tùy chỉnh cá nhân |
| TaskHistory | Lịch sử thực hiện công việc |

Các quan hệ cần đảm bảo:

- Một người dùng có nhiều môn học.
- Một môn học có nhiều thông báo và công việc.
- Một thông báo có thể tạo ra một hoặc nhiều đối tượng nghiệp vụ.
- Một lịch trình chứa nhiều Task và Event.
- Một đề xuất điều chỉnh có thể ảnh hưởng đến nhiều Task hoặc Event.

## 4.3. Xây dựng ứng dụng

### 4.3.1. Thư viện và công cụ sử dụng

Trình bày các thư viện thực tế được lựa chọn và sử dụng trong quá trình phát triển:

- React / Next.js.
- TypeScript.
- Tailwind CSS.
- Firebase hoặc PostgreSQL.
- Scikit-learn.
- PaddleOCR.
- Sentence Transformers.
- OR-Tools.
- Git và GitHub.

Cần ghi rõ phiên bản và vai trò của từng thư viện trong hệ thống thực tế.

### 4.3.2. Kết quả đạt được

Đánh giá các kết quả theo từng nhóm:

- Hoàn thành chức năng tiếp nhận và phân tích thông báo.
- Hoàn thành chức năng quản lý công việc.
- Hoàn thành chức năng hiển thị lịch.
- Hoàn thành chức năng phát hiện xung đột.
- Hoàn thành chức năng đề xuất điều chỉnh.
- Kết quả thử nghiệm các mô hình AI.

Chỉ ghi nhận những chức năng thực sự đã được triển khai và kiểm chứng.

### 4.3.3. Minh họa các chức năng chính

Trình bày hình ảnh giao diện và các kịch bản:

1. Nhập thông báo học tập.
2. Nhận diện thông tin từ tài liệu.
3. Phân loại thông báo.
4. Phát hiện thông báo trùng lặp.
5. Tạo công việc từ thông báo.
6. Hiển thị lịch trình.
7. Phát hiện xung đột.
8. Đề xuất lịch mới.
9. Xác nhận điều chỉnh.

## 4.4. Kiểm thử

### 4.4.1. Kiểm thử chức năng

- Kiểm thử tiếp nhận thông báo.
- Kiểm thử trích xuất thông tin.
- Kiểm thử tạo và cập nhật task.
- Kiểm thử phát hiện xung đột.
- Kiểm thử tối ưu lịch.
- Kiểm thử chấp nhận hoặc từ chối đề xuất.

### 4.4.2. Kiểm thử AI

Đối với OCR:

- Character Error Rate (CER).
- Word Error Rate (WER).

Đối với phân loại:

- Accuracy.
- Precision.
- Recall.
- F1-score.

Đối với phát hiện trùng lặp:

- Precision.
- Recall.
- F1-score.

Đối với dự đoán thời lượng:

- MAE.
- RMSE.

Đối với tối ưu lịch:

- Tỷ lệ phương án hợp lệ.
- Số lượng xung đột còn lại.
- Mức độ đáp ứng deadline.
- Mức độ thỏa mãn các ràng buộc.

### 4.4.3. Kiểm thử tích hợp và hệ thống

Kiểm tra toàn bộ luồng từ khi tiếp nhận thông báo đến khi lịch trình được cập nhật.

Đặc biệt chú trọng các trường hợp:

- Thiếu thông tin ngày giờ.
- Thông báo trùng lặp.
- Lịch học thay đổi.
- Nhiều công việc có cùng deadline.
- Không còn khoảng thời gian phù hợp.
- Người dùng từ chối đề xuất.

## 4.5. Triển khai

Trình bày:

- Môi trường triển khai.
- Cấu hình frontend và backend.
- Cấu hình cơ sở dữ liệu.
- Triển khai các dịch vụ AI.
- Quản lý biến môi trường và API key.
- Quy trình build và deploy.
- Hướng dẫn sử dụng hệ thống.

---

# CHƯƠNG 5. CÁC GIẢI PHÁP VÀ ĐÓNG GÓP NỔI BẬT

## 5.1. Tích hợp đa phương thức trong tiếp nhận thông tin

UniFlow hỗ trợ tiếp nhận thông tin từ văn bản, hình ảnh và tài liệu thay vì chỉ giới hạn ở việc nhập dữ liệu thủ công.

Việc kết hợp OCR, NLP và các kỹ thuật xử lý dữ liệu giúp chuyển đổi những nguồn thông tin khác nhau thành một định dạng thống nhất.

## 5.2. Kết hợp nhiều kỹ thuật AI thay vì phụ thuộc vào Generative AI

Một điểm đáng chú ý trong thiết kế UniFlow là phân chia nhiệm vụ cho các kỹ thuật AI phù hợp:

- Computer Vision xử lý hình ảnh và tài liệu.
- Machine Learning phân loại thông báo.
- NLP và Embeddings phân tích sự tương đồng.
- Predictive ML hỗ trợ dự đoán thời lượng công việc.
- Constraint Optimization tìm phương án lập lịch.

Cách tiếp cận này giúp hệ thống không phụ thuộc hoàn toàn vào khả năng sinh nội dung của một mô hình ngôn ngữ lớn.

## 5.3. Phát hiện và liên kết thông tin trùng lặp

Thay vì chỉ so sánh chuỗi ký tự, UniFlow có thể sử dụng semantic similarity để nhận diện những thông báo có ý nghĩa tương đồng.

Ví dụ, hai thông báo có cách diễn đạt khác nhau nhưng cùng đề cập đến một bài tập và deadline có thể được nhận diện là những thông tin liên quan.

Điều này giúp hạn chế việc tạo nhiều công việc trùng lặp.

## 5.4. Intelligent Schedule Adaptation

Đây là đóng góp trọng tâm của hệ thống.

UniFlow không chỉ hiển thị lịch trình mà còn đánh giá tác động của những thay đổi mới.

Hệ thống kết hợp phát hiện xung đột và thuật toán tối ưu hóa để đưa ra các phương án điều chỉnh dựa trên:

- Thời gian rảnh.
- Deadline.
- Mức độ ưu tiên.
- Thời lượng công việc.
- Lịch học cố định.
- Các ràng buộc cá nhân.

## 5.5. Cá nhân hóa lịch trình

Trong các phiên bản có đủ dữ liệu, hệ thống có thể sử dụng lịch sử hoạt động để học hỏi đặc điểm thực hiện công việc của từng người dùng.

Ví dụ:

- Thời gian trung bình hoàn thành một loại nhiệm vụ.
- Khung giờ người dùng thường thực hiện công việc.
- Mức độ chênh lệch giữa thời lượng dự kiến và thực tế.

Những thông tin này có thể được sử dụng để cải thiện các đề xuất lịch trình.

## 5.6. Human-in-the-loop và Responsible AI

UniFlow không tự động thay đổi những thông tin quan trọng trong lịch cá nhân.

Mọi đề xuất đều cần:

- Có căn cứ từ dữ liệu đầu vào.
- Tuân thủ các ràng buộc.
- Hiển thị lý do.
- Cho phép người dùng kiểm tra.
- Chờ người dùng xác nhận.

Cách tiếp cận này tăng tính minh bạch và giảm rủi ro khi ứng dụng AI vào việc quản lý lịch trình.

---

# CHƯƠNG 6. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 6.1. Kết luận

Đề tài UniFlow hướng đến giải quyết vấn đề phân tán thông tin và khó khăn trong việc quản lý lịch trình học tập của sinh viên.

Thông qua việc kết hợp các kỹ thuật Computer Vision, Machine Learning, NLP và Constraint Optimization, hệ thống hỗ trợ tự động hóa quá trình tiếp nhận, phân tích, tổ chức và điều chỉnh thông tin học tập.

Điểm trọng tâm của UniFlow không chỉ nằm ở khả năng lưu trữ lịch trình mà còn ở khả năng nhận diện những thay đổi, đánh giá tác động và đề xuất phương án điều chỉnh phù hợp.

Bên cạnh những kết quả đạt được, hệ thống vẫn có thể tồn tại các hạn chế liên quan đến độ chính xác của OCR, chất lượng dữ liệu huấn luyện, khả năng dự đoán và mức độ tích hợp với các nền tảng bên ngoài.

## 6.2. Hướng phát triển

### 6.2.1. Mở rộng khả năng tích hợp dữ liệu

- Tích hợp Microsoft Teams.
- Tích hợp Outlook và Gmail.
- Tích hợp Google Calendar.
- Tích hợp các nền tảng LMS.

### 6.2.2. Phát triển các mô hình AI

- Cải thiện mô hình phân loại thông báo.
- Nâng cao khả năng nhận diện tài liệu.
- Phát triển mô hình dự đoán thời lượng công việc.
- Cải thiện khả năng phát hiện thông báo trùng lặp.
- Nghiên cứu các phương pháp cá nhân hóa mô hình.

### 6.2.3. Phát triển hệ thống lập lịch thông minh

- Hỗ trợ nhiều phương án tối ưu.
- Tối ưu lịch trình dài hạn.
- Đánh giá nguy cơ trễ deadline.
- Thích ứng với những thay đổi liên tục.
- Cân bằng giữa thời gian học tập và hoạt động cá nhân.

### 6.2.4. Phát triển ứng dụng đa nền tảng

- Ứng dụng di động.
- Hệ thống thông báo.
- Đồng bộ dữ liệu đa thiết bị.
- Hỗ trợ truy cập ngoại tuyến.

### 6.2.5. Nâng cao khả năng cá nhân hóa

- Học hỏi thói quen làm việc.
- Dự đoán thời lượng thực hiện nhiệm vụ.
- Nhận diện các mẫu hoạt động cá nhân.
- Đề xuất lịch trình phù hợp với từng người dùng.

---

# TÀI LIỆU THAM KHẢO

Các tài liệu cần tham khảo và trích dẫn trong quá trình thực hiện:

1. Ian Sommerville, *Software Engineering*, 10th Edition.
2. Roger S. Pressman, Bruce R. Maxim, *Software Engineering: A Practitioner's Approach*.
3. Stuart Russell, Peter Norvig, *Artificial Intelligence: A Modern Approach*.
4. Christopher M. Bishop, *Pattern Recognition and Machine Learning*.
5. Tài liệu Scikit-learn – Machine Learning in Python.
6. Tài liệu Sentence Transformers.
7. Tài liệu Google OR-Tools – Constraint Optimization.
8. Tài liệu PaddleOCR.
9. Tài liệu Firebase hoặc PostgreSQL.
10. Tài liệu Google Gemini API (nếu được sử dụng).

# PHỤ LỤC

- Phụ lục A: Bộ câu hỏi khảo sát người dùng.
- Phụ lục B: Các biểu đồ Use Case.
- Phụ lục C: Biểu đồ Activity và Sequence.
- Phụ lục D: Sơ đồ kiến trúc hệ thống.
- Phụ lục E: Sơ đồ cơ sở dữ liệu.
- Phụ lục F: Thiết kế giao diện.
- Phụ lục G: Bộ dữ liệu thử nghiệm AI.
- Phụ lục H: Kết quả đánh giá các mô hình.
- Phụ lục I: Hướng dẫn cài đặt và sử dụng hệ thống.