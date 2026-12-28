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
| Đề xuất câu hỏi | Đạt | Máy chủ thật |
| Tham gia trò chơi | Đạt | Giả lập; các ca dữ liệu sai chạy trên máy chủ thật |

## 2. Chức năng giảng viên

| Yêu cầu | Kết quả | Kiểm ở đâu |
|---|---|---|
| Xem câu hỏi sinh viên đề xuất | Đạt | Máy chủ thật |
| Chấm điểm câu hỏi | Đạt | Máy chủ thật |
| Chọn câu hỏi đưa vào ngân hàng đề | Đạt | Máy chủ thật |
| Thưởng điểm | Đạt một phần: hệ thống tự cộng khi chốt phiên, backend không có API nhập số điểm | Máy chủ thật |
| Tổ chức trò chơi | Đạt một phần: đăng lời mời vào trò có sẵn, backend không có API tạo trò | Giả lập |

**Luồng chạy thật ngày 28/12/2026** (sinh viên Lê Kim Phú, giảng viên TS. Trần Hoàng Hải, lớp 171000, phiên 1391):

| Bước | Kết quả |
|---|---|
| Sinh viên gửi 3 câu | Thành công sau 0,9 giây |
| Chấm sao khi chưa chốt | Bị từ chối đúng: 403 |
| Duyệt 2 câu, từ chối 1 câu có lý do | Đạt |
| Chốt phiên | 0,5 giây, tự gửi điểm sao của 2 câu |
| Đổi quyết định sau khi chốt | Bị từ chối đúng: 409 / 2017 |
| Sinh viên xem kết quả | Đúng 2 duyệt, 1 từ chối kèm lý do, có thông báo |

Mở thêm 17 trang bằng tài khoản giảng viên: không lỗi API, không lỗi JavaScript, trang quản trị bị chặn đúng.

**Chưa thử trên máy chủ thật:** đăng lời mời minigame, xử lý báo lỗi, tạo đề thi, gửi lời khen, quản lý chủ đề.

## 3. API trên máy chủ thật

| Nhóm | Đạt |
|---|---|
| Chưa đăng nhập, token sai | 9/9 |
| Đăng nhập với dữ liệu sai | 5/5 |
| Sinh viên: API đọc | 14/14 |
| Sinh viên: dữ liệu không hợp lệ | 17/17 |
| Sinh viên: gọi API của giảng viên và quản trị bị từ chối | 7/7 |
| Giảng viên: API đọc | 11/11 |
| Giảng viên: dữ liệu không hợp lệ, sai quyền | 16/16 |

Tổng 79/79. Phần sinh viên và giảng viên chạy các ca của `scripts/test-api.cjs` ngay trong trang đang đăng nhập nên không nằm trong [test-results.md](test-results.md). Một ca chưa chạy lại vì có thể tạo bài công khai thật nếu backend không chặn: đăng bài thiếu `visibility`.

Chạy thêm bằng tài khoản phu.lk, đều đạt: trọn vòng đời một bài viết chỉ mình tôi (đăng, thả Yêu thích, đổi sang Ngạc nhiên, gỡ, bình luận, sửa, xoá), trả lời một câu luyện tập, sửa phiên đã duyệt (bị từ chối đúng: 403 / 1009).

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
| API luyện tập trả về cả câu bị từ chối và không kèm trạng thái | Sinh viên vẫn thấy câu bị từ chối khi luyện tập, web không lọc được |
| Thu hồi tin không xoá tệp PDF, Word đã tải lên | Ai có liên kết vẫn mở được |

**Độ phủ API:** web dùng 177/191 API của Swagger mới nhất, và không gọi API nào nằm ngoài Swagger. 14 API chưa dùng: 5 API tải video bài giảng lớn theo từng phần, 3 API đăng nhập và 2 API Firebase cho ứng dụng di động, tạo lớp học phần, AI trả lời dần, chi tiết một thông báo, ngữ cảnh một bình luận.

## 5. Chạy lại

**Riêng phần sinh viên**, script tự hỏi nick và mật khẩu, chạy 42 bước rồi tự dọn dữ liệu. Hướng dẫn ở [demo-test-script.md](demo-test-script.md):

```powershell
node scripts/demo-sinh-vien.cjs
```

**Các ca từ chối của mọi vai.** Trong PowerShell, tại thư mục gốc, thay `...` bằng mật khẩu:

```powershell
$env:SQB_PASSWORD = '...'
node scripts/get-token.cjs 01
node scripts/test-api.cjs
```

Kết quả ghi vào [test-results.md](test-results.md). Mặc định script không tạo dữ liệu nào nếu backend chặn đúng. Thêm `--write` thì chạy cả luồng đề xuất, duyệt, chốt, chấm điểm và **ghi dữ liệu thật, không xoá được**.
