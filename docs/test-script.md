# Test script theo yêu cầu của giảng viên (28/12/2026)

Trang kiểm: https://sqb-frontend-ten.vercel.app. Backend: `https://hieudv.id.vn/api/v1`.

- **Máy chủ thật**: chạy trên trang chính thức với dữ liệu thật.
- **Giả lập**: chạy giao diện thật với máy chủ giả lập dựng theo Swagger. Chứng minh giao diện và dữ liệu gửi đi đúng, chưa chứng minh backend xử lý đúng.

## 1. Chức năng sinh viên

| Yêu cầu | Kết quả | Kiểm ở đâu |
|---|---|---|
| Đăng nhập | Đạt | Máy chủ thật |
| Đăng ký tài khoản | **Không tự đăng ký được**: Swagger chỉ có `POST /auth/admin/register` cho quản trị viên | Swagger |
| Đăng, sửa, xoá bài; bình luận; ảnh và video | Đạt | Máy chủ thật |
| Đề xuất câu hỏi | Đạt | Giả lập |
| Tham gia trò chơi | Đạt | Giả lập; các ca dữ liệu sai chạy trên máy chủ thật |

## 2. Chức năng giảng viên

| Yêu cầu | Kết quả | Kiểm ở đâu |
|---|---|---|
| Xem câu hỏi sinh viên đề xuất | Đạt | Giả lập |
| Chấm điểm câu hỏi | Đạt | Giả lập |
| Chọn câu hỏi đưa vào ngân hàng đề | Đạt | Giả lập |
| Thưởng điểm | Đạt một phần: hệ thống tự cộng khi chốt phiên, backend không có API nhập số điểm | Giả lập |
| Tổ chức trò chơi | Đạt một phần: đăng lời mời vào trò có sẵn, backend không có API tạo trò | Giả lập |

**Phần giảng viên chưa chạy trên máy chủ thật**, cần giảng viên tự lấy token (mục 5).

## 3. API trên máy chủ thật

| Nhóm | Đạt |
|---|---|
| Chưa đăng nhập, token sai | 9/9 |
| Đăng nhập với dữ liệu sai | 5/5 |
| Sinh viên: API đọc | 14/14 |
| Sinh viên: dữ liệu không hợp lệ | 16/16 |
| Sinh viên: gọi API của giảng viên và quản trị bị từ chối | 7/7 |

Tổng 51/51. Phần sinh viên chạy các ca của `scripts/test-api.cjs` ngay trong trang đang đăng nhập nên không nằm trong [test-results.md](test-results.md). Hai ca chưa chạy lại vì có thể tạo dữ liệu thật nếu backend không chặn: đăng bài thiếu `visibility` và đề xuất phiên không có câu hỏi.

## 4. Giới hạn và lỗi của backend

| Vấn đề | Ảnh hưởng |
|---|---|
| Không có API tự đăng ký | Quản trị viên phải tạo tài khoản |
| Không có API nhập điểm thưởng, tạo minigame | Giảng viên chỉ dùng được cách có sẵn |
| Không sửa được tin nhắn, không thả cảm xúc vào tin nhắn và bình luận | Web không làm được các mục này |
| Cảm xúc chỉ có LIKE, LOVE, WOW | Không thêm được Haha, Buồn, Phẫn nộ |
| `/admin/*` chỉ mở trên `admin.hieudv.id.vn` và trả chữ thường thay vì khuôn `{code, message, data}` | Trang quản trị chưa dùng được trên trang chính thức |
| Kho tệp chưa cho phép domain của web | Tệp gửi lên giới hạn khoảng 4,5 MB |
| Chat không giữ phiên ở một máy, chặn WebSocket từ domain của web | Xác nhận "Đã gửi" mất 1,4–4 giây |
| Thu hồi tin không xoá tệp PDF, Word đã tải lên | Ai có liên kết vẫn mở được |

**Độ phủ API:** web dùng 177/191 API của Swagger mới nhất, và không gọi API nào nằm ngoài Swagger. 14 API chưa dùng: 5 API tải video bài giảng lớn theo từng phần, 3 API đăng nhập và 2 API Firebase cho ứng dụng di động, tạo lớp học phần, AI trả lời dần, chi tiết một thông báo, ngữ cảnh một bình luận.

## 5. Chạy lại

Trong PowerShell, tại thư mục gốc, thay `...` bằng mật khẩu:

```powershell
$env:SQB_PASSWORD = '...'
node scripts/get-token.cjs 01
node scripts/test-api.cjs
```

Kết quả ghi vào [test-results.md](test-results.md). Mặc định script không tạo dữ liệu nào nếu backend chặn đúng. Thêm `--write` thì chạy cả luồng đề xuất, duyệt, chốt, chấm điểm và **ghi dữ liệu thật, không xoá được**.
