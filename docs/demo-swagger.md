# Kịch bản demo trên Swagger

- Vai chính: tài khoản sinh viên **phu.lk** (Lê Kim Phú)
- Swagger: https://hieudv.id.vn/api/v1/docs
- Demo bằng script và bằng web: [demo-test-script.md](demo-test-script.md)

| Phần | Nội dung | Thời gian |
|---|---|---|
| 1 ★ | Đề xuất câu hỏi | 4 phút |
| 2 ★ | Trường hợp sai và phân quyền | 3 phút |
| 3 | Bài viết, cảm xúc, bình luận | 3 phút |
| 4 | Luyện tập, xếp hạng | 1 phút |
| 5 | Có thêm giảng viên duyệt | 4 phút |

Gấp thì chỉ làm các phần có dấu ★.

## Sáu điều cần nhớ

1. **Xoá trắng giá trị mẫu.** Swagger điền sẵn `after=45`, `subject_id=1`, `q=IT4409`... Để nguyên thì danh sách trả về rỗng. Ô chọn thì chọn `--`. Chỉ giữ lại ô có chữ `required`.
2. **Thay hết khung JSON.** Bấm vào khung, Ctrl+A, rồi dán JSON trong tài liệu này.
3. **Thay số.** `SESSION_ID`, `POST_ID` là số lấy từ bước trước. Số Swagger điền sẵn là của người khác.
4. **Đừng bấm F5.** Tải lại trang là mất Authorize, phải dán token lại.
5. **Token sống 15 phút.** Swagger không tự đổi token và cũng không báo hết hạn. API nào cũng trả 401 / 9998 thì làm lại ba bước:
   1. Gọi `POST /auth/login`, chép `access_token` mới, bấm **Clear** rồi **Reset**.
   2. Bấm **Authorize**, bấm **Logout** để ô nhập hiện lại, dán token mới, bấm **Authorize** rồi **Close**.
   3. Quay lại API vừa lỗi, bấm **Execute**.
6. **Đọc đúng chỗ.** Kết quả thật nằm ở **Server response**. Phần `Example Value` bên dưới chỉ là dữ liệu mẫu, ví dụ lớp `161234`, môn `IT3290`.

Tìm API nhanh: Ctrl+F rồi gõ đường dẫn, ví dụ `/sessions/propose`.

## 0. Chuẩn bị (trước khi chiếu màn hình)

Làm sát giờ demo: phần 1 đến 4 mất khoảng 11 phút, còn token chỉ sống 15 phút.

- [ ] Mở `POST /auth/login`, thay hết JSON mẫu bằng JSON này, tự điền email và mật khẩu, bấm **Execute**:

```json
{
  "email": "",
  "password": "",
  "device_id": "demo-swagger-sinh-vien",
  "platform": "WEB"
}
```

- [ ] Chép `access_token` trong kết quả, không lấy dấu ngoặc kép.
- [ ] Quay lại đúng API đăng nhập, bấm **Clear** rồi bấm **Reset**. Clear chỉ xoá kết quả có token, còn mật khẩu vẫn nằm trong khung nhập cho tới khi bấm Reset.
- [ ] Bấm **Authorize** ở đầu trang, dán token, bấm **Authorize** rồi **Close**. Không thêm chữ `Bearer`.

| Ghi lại khi làm | Số |
|---|---|
| `SESSION_ID` (bước 1.4) | ........ |
| `POST_ID` (bước 3.1) | ........ |

## 1. Đề xuất câu hỏi ★

| # | API | Nhập | Mong đợi | Đạt |
|---|---|---|---|---|
| 1.1 | `GET /users/me` | | 200, `role` là `STUDENT` | ☐ |
| 1.2 | `GET /sessions/my-enrolled-course-classes` | | 200, có 4 lớp. Lớp `171000` có `course_class_id` là `152` | ☐ |
| 1.3 | `POST /sessions/propose` | JSON A | **400 / 1002**: mỗi phiên cần ít nhất 3 câu hỏi | ☐ |
| 1.4 | `POST /sessions/propose` | JSON B | 201 / 1000, `status` là `PENDING`. Ghi `session_id` | ☐ |
| 1.5 | `GET /sessions/my-submissions` | Xoá trắng các ô | 200, có phiên vừa gửi, `question_counts` là 3 | ☐ |
| 1.6 | `PUT /sessions/my-submissions/{sessionId}` | `SESSION_ID`, JSON C | 200 / 1000 | ☐ |
| 1.7 | `GET /sessions/my-submissions/{sessionId}` | `SESSION_ID` | 200, `title` đã đổi, vẫn đủ 3 câu | ☐ |
| 1.8 | `DELETE /sessions/my-submissions/{sessionId}` | `SESSION_ID` | 200 / 1000 | ☐ |
| 1.9 | `GET /sessions/my-submissions/{sessionId}` | `SESSION_ID` | **404 / 2008**: phiên đã rút | ☐ |

> Nếu định làm phần 5 thì **bỏ qua 1.8 và 1.9**, giữ phiên lại cho giảng viên duyệt.

**JSON A**, phiên không có câu nào:

```json
{ "title": "Phiên thiếu câu", "course_class_id": 152, "questions": [] }
```

**JSON B**, phiên đủ 3 câu:

```json
{
  "title": "Demo bảo vệ",
  "course_class_id": 152,
  "questions": [
    {
      "content": "Mã HTTP nào báo thiếu hoặc sai thông tin xác thực?",
      "options": [
        { "key": "A", "text": "200", "is_correct": false },
        { "key": "B", "text": "401", "is_correct": true },
        { "key": "C", "text": "404", "is_correct": false }
      ],
      "explanation": "401 nghĩa là chưa xác thực.",
      "difficulty": "EASY",
      "llm_generated": false,
      "confidence": 3
    },
    {
      "content": "Thuộc tính cookie nào ngăn JavaScript đọc cookie?",
      "options": [
        { "key": "A", "text": "HttpOnly", "is_correct": true },
        { "key": "B", "text": "Path", "is_correct": false },
        { "key": "C", "text": "Max-Age", "is_correct": false }
      ],
      "explanation": "HttpOnly chặn document.cookie.",
      "difficulty": "MEDIUM",
      "llm_generated": false,
      "confidence": 3
    },
    {
      "content": "Phương thức HTTP nào dùng để xoá tài nguyên?",
      "options": [
        { "key": "A", "text": "GET", "is_correct": false },
        { "key": "B", "text": "POST", "is_correct": false },
        { "key": "C", "text": "DELETE", "is_correct": true }
      ],
      "explanation": "DELETE yêu cầu xoá tài nguyên.",
      "difficulty": "EASY",
      "llm_generated": false,
      "confidence": 4
    }
  ]
}
```

Nếu đã tập thử với ba câu này, đổi nội dung khi demo thật để không bị báo trùng.

**JSON C**, đổi tiêu đề:

```json
{ "title": "Demo bảo vệ (đã sửa)" }
```

## 2. Trường hợp sai và phân quyền ★

Mã `999999999` không tồn tại nên các bước này không tạo hay sửa dữ liệu nào.

| # | Ý nghĩa | API | Nhập | Mong đợi | Đạt |
|---|---|---|---|---|---|
| 2.1 | Sinh viên vào phần giảng viên | `GET /lecturer/sessions/reviewable` | Xoá trắng các ô | 403 / 1009 | ☐ |
| 2.2 | Sinh viên đăng video bài giảng | `POST /posts` | JSON D | 403 / 1009 | ☐ |
| 2.3 | Sửa phiên đã duyệt xong | `PUT /sessions/my-submissions/{sessionId}` | `1391`, JSON C | 403 / 1009 | ☐ |
| 2.4 | Không tồn tại | `GET /posts/{id}` | `999999999` | 404 / 2009 | ☐ |
| 2.5 | Vượt thang điểm 0 đến 4 | `POST /questions/{questionId}/rate` | `999999999`, `{"rating": 9}` | 400 / 1002 | ☐ |
| 2.6 | Bỏ trống mô tả lỗi | `PUT /questions/{questionId}/report` | `999999999`, `{"description": ""}` | 400 / 1002 | ☐ |
| 2.7 | Cảm xúc không có trong hệ thống | `POST /react` | `{"target_type": "POST", "target_id": 999999999, "reaction_type": "HAHA"}` | 400 / 1003 | ☐ |
| 2.8 | Dự đoán số 0 | `POST /games/prediction/participants` | `{"course_class_id": 999999999, "predicted_count": 0}` | 400 / 1002 | ☐ |
| 2.9 | Chưa đăng nhập | `GET /users/me` | Bấm Authorize, chọn **Logout**, rồi gọi | 401 / 9998 | ☐ |

Để 2.9 làm cuối cùng, vì sau đó phải dán lại token.

**JSON D**:

```json
{ "content": "Thử quyền", "visibility": "ONLY_ME", "post_type": "LEARNING_VIDEO", "subject_id": 2 }
```

## 3. Bài viết, cảm xúc, bình luận

| # | API | Nhập | Mong đợi | Đạt |
|---|---|---|---|---|
| 3.1 | `POST /posts` | JSON E | 200, `visibility` là `ONLY_ME`. Ghi `post_id` | ☐ |
| 3.2 | `POST /react` | JSON F | `my_reaction` là `LOVE`, `total_count` là 1 | ☐ |
| 3.3 | `POST /react` | JSON F, đổi `LOVE` thành `WOW` | `my_reaction` là `WOW`, `total_count` vẫn là 1 | ☐ |
| 3.4 | `POST /react` | Gửi lại y như 3.3 | `my_reaction` là `null`: cảm xúc được gỡ | ☐ |
| 3.5 | `POST /comments` | JSON G | 200 / 1000 | ☐ |
| 3.6 | `DELETE /posts/{id}` | `POST_ID` | 200 / 1000 | ☐ |
| 3.7 | `GET /posts/{id}` | `POST_ID` | **404 / 2009**: bài đã xoá | ☐ |

**JSON E**, chỉ mình tôi nên không ai khác thấy:

```json
{ "content": "Demo SQB", "visibility": "ONLY_ME", "post_type": "SOCIAL_POST" }
```

**JSON F**, thay `1` bằng `POST_ID`:

```json
{ "target_type": "POST", "target_id": 1, "reaction_type": "LOVE" }
```

**JSON G**, thay `1` bằng `POST_ID`:

```json
{ "target_type": "POST", "target_id": 1, "content": "Bình luận demo" }
```

## 4. Luyện tập, xếp hạng

| # | API | Nhập | Mong đợi | Đạt |
|---|---|---|---|---|
| 4.1 | `GET /sessions/practice-catalog` | Xoá trắng các ô | 200, danh sách phiên đã duyệt | ☐ |
| 4.2 | `GET /sessions/{sessionId}/questions` | Một `session_id` ở 4.1 | 200. Câu chưa làm có `is_correct` là `null`, tức không lộ đáp án | ☐ |
| 4.3 | `GET /games/leaderboard` | Giữ `period` là `SEMESTER`, xoá trắng các ô còn lại | 200, bảng xếp hạng | ☐ |
| 4.4 | `GET /games/check-in` | | 200, đã điểm danh hôm nay hay chưa | ☐ |

## 5. Có thêm giảng viên duyệt (tuỳ chọn)

Mở **cửa sổ ẩn danh**, vào Swagger, làm lại phần 0 bằng `giangvientest01` (TS. Trần Hoàng Hải, phụ trách lớp 171000), đổi `device_id` thành `demo-swagger-giang-vien`. Phiên ở bước 1.4 phải còn, chưa rút.

| # | Cửa sổ | API | Nhập | Mong đợi | Đạt |
|---|---|---|---|---|---|
| 5.1 | Giảng viên | `GET /lecturer/sessions/reviewable` | Xoá trắng các ô | 200, có phiên của phu.lk | ☐ |
| 5.2 | Giảng viên | `GET /lecturer/sessions/{sessionId}` | `SESSION_ID` | 200. Ghi 3 `question_id` là `Q1`, `Q2`, `Q3` | ☐ |
| 5.3 | Giảng viên | `POST /lecturer/sessions/approve` | JSON H | 200 / 1000 | ☐ |
| 5.4 | Giảng viên | `POST /lecturer/sessions/reject` | JSON I | 200 / 1000 | ☐ |
| 5.5 | Giảng viên | `POST /lecturer/sessions/{sessionId}/complete-review` | `SESSION_ID` | 200 / 1000 | ☐ |
| 5.6 | Giảng viên | `POST /questions/{questionId}/rate` | `Q1`, JSON K | 200 / 1000 | ☐ |
| 5.7 | Giảng viên | `POST /lecturer/sessions/reject` | JSON L | **409 / 2017**: đã chốt thì không đổi được | ☐ |
| 5.8 | Sinh viên | `GET /sessions/my-submissions/{sessionId}` | `SESSION_ID` | 200, `status` là `RESOLVED`, 2 câu `APPROVED`, 1 câu `REJECTED` kèm lý do | ☐ |

> **Bước 5.5 không hoàn tác được.** Kiểm lại đúng `SESSION_ID` của mình trước khi bấm. Phải làm 5.5 trước 5.6, vì chấm sao trước khi chốt sẽ bị 403.

**JSON H**, thay `1`, `3` bằng `Q1`, `Q3`:

```json
{ "question_ids": [1, 3] }
```

**JSON I**, thay `2` bằng `Q2`:

```json
{ "question_ids": [2], "rejection_code": "AMBIGUOUS_OR_INCOMPLETE", "reason": "Cần diễn đạt rõ hơn" }
```

**JSON K**, thang 0 đến 4 ứng với 1 đến 5 sao, nên `3` là 4 sao:

```json
{ "rating": 3, "comment": "Câu hỏi rõ ràng" }
```

**JSON L**, thay `1` bằng `Q1`:

```json
{ "question_ids": [1], "rejection_code": "OTHER", "reason": "Thử đổi sau khi chốt" }
```

## Mã trả về

Mã HTTP xem ở cột Code, mã nghiệp vụ là `code` trong kết quả.

| Mã | Nghĩa |
|---|---|
| 200 hoặc 201 / 1000 | Thành công |
| 400 / 1002 | Dữ liệu không hợp lệ |
| 400 / 1003 | Sai kiểu hoặc sai định dạng JSON |
| 401 / 9998 | Chưa đăng nhập hoặc token hết hạn (xem điều 5 ở đầu trang) |
| 403 / 1009 | Không đủ quyền |
| 404 / 2008, 2009 | Không có phiên, không có bài viết |
| 409 / 2017 | Phiên đã chốt |

## Đã kiểm tới đâu

Kiểm ngày 28/12/2026 trên máy chủ thật.

- **Phần 2, 3, 4:** mọi lệnh đã gọi bằng tài khoản phu.lk và trả đúng như bảng.
- **Phần 1:** đã gọi thật 1.1, 1.2, 1.3, 1.5. Riêng gửi, sửa rồi rút một phiên thật (1.4, 1.6 đến 1.9) **chưa chạy trọn**, nên hãy tập trước một lần.
- **Phần 5:** cả luồng đã chạy thật qua giao diện web với `giangvientest01`, dùng cùng các API này.
- **Màn hình Swagger:** đã thử Execute, Clear, Reset và hộp Authorize. Chưa bấm từng lệnh có token ngay trong Swagger.
