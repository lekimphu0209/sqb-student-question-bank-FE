# Kịch bản demo trên máy

- Vai chính: tài khoản sinh viên **phu.lk** (Lê Kim Phú)
- Web: https://sqb-frontend-ten.vercel.app
- Demo trên Swagger: [demo-swagger.md](demo-swagger.md)

| Phần | Nội dung | Thời gian |
|---|---|---|
| 1 ★ | Chạy script tự động trong PowerShell | 3 phút |
| 2 ★ | Bấm tay trên web, vai sinh viên | 5 phút |
| 3 | Bấm tay trên web, vai giảng viên | 4 phút |

Gấp thì chỉ làm phần 1 và các bước có dấu ★.

## 0. Chuẩn bị (trước khi chiếu màn hình)

- [ ] Mở PowerShell tại thư mục dự án, gõ `node -v`. Cần bản 18 trở lên.
- [ ] Chạy thử script ở phần 1 một lần.
- [ ] Cửa sổ thường: đăng nhập web bằng phu.lk.
- [ ] Nếu làm phần 3: mở cửa sổ ẩn danh, đăng nhập `giangvientest01` (TS. Trần Hoàng Hải).

## 1. Chạy script ★

```powershell
node scripts/demo-sinh-vien.cjs --tung-phan
```

Nhập nick và mật khẩu, xong rồi mới chiếu màn hình. Mật khẩu hiện thành dấu `*` và không được lưu lại. Script dừng sau mỗi phần để bạn nói, bấm Enter để đi tiếp. Bỏ `--tung-phan` thì chạy một mạch.

| Phần | Script làm gì | Điểm nên nói |
|---|---|---|
| 1. Đăng nhập | Email không tồn tại, bỏ trống, chưa đăng nhập, token giả, rồi đăng nhập đúng | Bốn trường hợp sai đều bị chặn, có lời báo lỗi của máy chủ |
| 2. Bài viết và tương tác | Đăng, thả ❤️, đổi sang 😮, gỡ, bình luận, sửa, xoá | Xoá xong đọc lại ra 404. Sinh viên không đăng được video bài giảng |
| 3. Đề xuất câu hỏi | Gửi phiên 2 câu, gửi sai lớp, gửi đủ 3 câu, xem, sửa, rút | Phiên cần ít nhất 3 câu. Phiên giảng viên đã nhận thì không sửa được nữa |
| 4. Luyện tập và trò chơi | Kho luyện tập, xếp hạng, điểm danh, dự đoán | Câu chưa làm thì máy chủ không gửi kèm đáp án |
| 5. Dữ liệu sai và phân quyền | Mã không tồn tại, sai kiểu, vượt thang điểm, gọi API của giảng viên | Dữ liệu sai ra 400, không tồn tại ra 404, sai quyền ra 403 |
| 6. Đăng xuất | Đăng xuất riêng phiên của script | Cửa sổ web đang mở vẫn đăng nhập |

**Mong đợi:** dòng cuối ghi `KẾT QUẢ: 42/42 bước đạt`. Bảng chi tiết được ghi vào `docs/demo-results.md`, có thể mở cho thầy xem.

Script tự dọn dữ liệu: bài viết để chế độ chỉ mình tôi rồi xoá, phiên đề xuất gửi vào lớp 171000 rồi rút lại. Muốn giữ phiên cho giảng viên duyệt ở phần 3 thì thêm `--giu-phien`.

## 2. Web, vai sinh viên ★

| # | Thao tác | Kết quả mong đợi | API | Đạt |
|---|---|---|---|---|
| 2.1 ★ | Trang chủ, bấm "bạn đang nghĩ gì thế?", gõ `Demo SQB`, chọn một icon, bấm **Đăng** | Bài hiện ở bảng tin | `POST /posts` | ☐ |
| 2.2 ★ | Rê chuột vào **Thích**, chọn ❤️ | Nút đổi thành "Yêu thích" | `POST /react` | ☐ |
| 2.3 | Viết bình luận, chọn icon, gửi | Bình luận hiện ngay | `POST /comments` | ☐ |
| 2.4 ★ | **Đề xuất câu hỏi**, bấm **Gửi đề xuất** khi chưa điền gì | Báo "Vui lòng nhập tiêu đề phiên." và không gửi | Không gọi API | ☐ |
| 2.5 ★ | Điền theo mẫu bên dưới, chọn lớp **171000**, bấm **Gửi đề xuất** | Báo "Đã gửi 3 câu hỏi, chờ giảng viên duyệt" | `POST /sessions/propose` | ☐ |
| 2.6 ★ | Mở **Phiên của tôi**, bấm vào phiên vừa gửi | Thấy đủ 3 câu, trạng thái "Chờ duyệt" | `GET /sessions/my-submissions/{sessionId}` | ☐ |
| 2.7 | **Luyện tập**, mở một phiên, chọn đáp án ở câu chưa làm, bấm **Trả lời** | Báo đúng hoặc sai, kèm giải thích nếu câu có | `POST /questions/{questionId}/answer` | ☐ |
| 2.8 | **Minigame & xếp hạng**, Game 1, chọn lớp, nhập số, **Đặt dự đoán** | Báo "Đã ghi nhận dự đoán của bạn!" | `POST /games/prediction/participants` | ☐ |
| 2.9 | Về bài `Demo SQB`, bấm dấu ba chấm, **Xoá bài viết**, **Xoá** | Báo "Đã xoá bài viết", bài biến mất | `DELETE /posts/{id}` | ☐ |

- Bài đăng từ web là **công khai**, nên nhớ làm 2.9.
- 2.8 phải làm trước 22:00 và mỗi lớp chỉ đoán được một lần mỗi ngày.
- Không làm phần 3 thì mở lại phiên ở 2.6, bấm **Rút phiên** để dọn.

**Mẫu cho bước 2.5.** Tiêu đề phiên: `Demo bảo vệ`. Tích ô ở phương án đúng.

| | Câu 1 | Câu 2 | Câu 3 |
|---|---|---|---|
| Nội dung | Mã HTTP nào báo thiếu hoặc sai thông tin xác thực? | Thuộc tính cookie nào ngăn JavaScript đọc cookie? | Phương thức HTTP nào dùng để xoá tài nguyên? |
| A | 200 | **HttpOnly (đúng)** | GET |
| B | **401 (đúng)** | Path | POST |
| C | 404 | Max-Age | **DELETE (đúng)** |
| D | 500 | Domain | PATCH |
| Giải thích | 401 nghĩa là chưa xác thực. | HttpOnly chặn document.cookie. | DELETE yêu cầu xoá tài nguyên. |
| Độ khó | Dễ | Trung bình | Dễ |

Web tự lưu bản nháp, nên có thể điền sẵn trước rồi khi demo chỉ bấm gửi. Nếu đã tập thử với ba câu này, đổi câu khác khi demo thật để không bị báo trùng.

## 3. Web, vai giảng viên (tuỳ chọn)

Giảng viên chỉ thấy phiên gửi vào lớp mình phụ trách, nên ở 2.5 phải chọn lớp của TS. Trần Hoàng Hải: **171000**, 171150 hoặc 171149. Lớp 171146 là của thầy Nguyễn Tiến Thành.

| # | Thao tác | Kết quả mong đợi | API | Đạt |
|---|---|---|---|---|
| 3.1 | **Duyệt câu hỏi**, mở phiên `Demo bảo vệ` | Thấy 3 câu và đáp án | `GET /lecturer/sessions/{sessionId}` | ☐ |
| 3.2 | Câu 1 và câu 3: chọn số sao, bấm **Đưa vào ngân hàng đề** | Nút đổi thành "Đã chọn vào ngân hàng" | `POST /lecturer/sessions/approve` | ☐ |
| 3.3 | Câu 2: bấm **Từ chối**, nhập lý do `Cần diễn đạt rõ hơn`, bấm **Xác nhận từ chối** | Nút đổi thành "Đã từ chối" | `POST /lecturer/sessions/reject` | ☐ |
| 3.4 | Bấm **Hoàn tất duyệt**, đọc tóm tắt, bấm **Chốt và thưởng điểm** | Phiên bị khoá, báo "Đã gửi điểm 2 câu" | `POST /lecturer/sessions/{sessionId}/complete-review` | ☐ |
| 3.5 | Về cửa sổ sinh viên, tải lại **Phiên của tôi**, mở phiên | 2 câu được duyệt, 1 câu bị từ chối kèm lý do | `GET /sessions/my-submissions/{sessionId}` | ☐ |
| 3.6 | Cửa sổ giảng viên: **Thưởng điểm**, chọn lớp | Thấy điểm của sinh viên trong lớp | `GET /games/leaderboard` | ☐ |
| 3.7 | **Minigame & xếp hạng**, thẻ **Tổ chức minigame**, chọn trò, **Xem trước và đăng** | Lời mời hiện trên bảng tin | `POST /posts` | ☐ |

> **3.4 không hoàn tác được.** Chỉ chốt đúng phiên `Demo bảo vệ`, không chốt phiên của bạn khác.

Nói kèm ở 3.6: hệ thống tự cộng điểm khi chốt phiên, backend không có API để giảng viên tự nhập số điểm.

## 4. Thầy có thể hỏi

| Câu hỏi | Trả lời ngắn |
|---|---|
| Sao không có nút tự đăng ký? | Swagger chỉ có `/auth/admin/register`, tài khoản do quản trị viên cấp. |
| Dùng bao nhiêu API? | 177/191. Phần còn lại chủ yếu là API cho ứng dụng di động và tải video lớn theo từng phần. |
| Hết hạn token thì sao? | Web tự gọi `/auth/refresh` bằng cookie HttpOnly rồi gửi lại yêu cầu. |
| Chat dùng gì? | STOMP qua SockJS, đường dẫn `/api/v1/ws`, gửi tới `/app/chat.send`. |
| Kiểm thử ở đâu? | [test-script.md](test-script.md), [test-results.md](test-results.md). Ghi rõ ca nào chạy trên máy chủ thật, ca nào trên máy chủ giả lập. |
| Backend còn hạn chế gì? | Mục 4 của [test-script.md](test-script.md). |

## 5. Khi gặp sự cố

| Sự cố | Cách xử lý |
|---|---|
| Script báo "Không đăng nhập được" | Gõ sai mật khẩu. Script cho nhập lại, tối đa 3 lần |
| Script có dòng HỎNG | Đọc dòng đỏ ngay dưới để biết máy chủ báo gì, rồi chạy lại. Dữ liệu thử vẫn được dọn |
| Script báo "Không kết nối được máy chủ" | Mất mạng hoặc backend ngừng. Mở `docs/demo-results.md` của lần chạy trước |
| Giảng viên không thấy phiên | Sai lớp. Gửi lại vào lớp 171000 |
| Câu hỏi bị báo trùng | Bấm **So sánh** để giới thiệu tính năng dò trùng, rồi quyết định như thường |
| Câu bị từ chối vẫn có ở trang Luyện tập | API `GET /sessions/{sessionId}/questions` trả về mọi câu trong phiên và không kèm trạng thái, nên web không lọc được. Ngân hàng đề chỉ nhận câu được duyệt |
| Web chậm hoặc lỗi | Tải lại trang. Nếu vẫn lỗi, chuyển sang phần 1 hoặc Swagger |

## Đã kiểm tới đâu

Kiểm ngày 28/12/2026.

- **Script:** chạy đúng trong 13 tình huống trên máy chủ giả lập, gồm cả sai mật khẩu, token hết hạn giữa chừng và máy chủ sập. Trên máy chủ thật đã gọi từng API bằng tài khoản phu.lk đang mở trên web, trừ đăng nhập đúng, đăng xuất và ba lệnh **gửi, sửa, rút một phiên 3 câu**. Vì vậy hãy chạy thử một lần trước buổi demo.
- **Web, phần 2:** đã bấm thật 2.2, 2.3, 2.4, 2.7 và 2.9 trên bản đang chạy; 2.5 và 2.6 đã chạy thật ở lượt trước trong ngày. 2.1 và 2.8 mới chạy trên máy chủ giả lập với bản này.
- **Web, phần 3:** 3.1 đến 3.6 đã chạy thật với `giangvientest01`. 3.7 mới chạy trên máy chủ giả lập.
