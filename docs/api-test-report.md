# Báo cáo kiểm thử API và giao diện

Ngày kiểm: 28/12/2026. Backend: `https://hieudv.id.vn/api/v1`. Tài khoản: sinh viên.

## Phạm vi

| Nhóm | Cách kiểm | Kết quả |
|---|---|---|
| API đọc (GET) dùng được với tài khoản sinh viên | Gọi trực tiếp backend thật | Đạt, trừ 2 lỗi bên dưới |
| API đọc của giảng viên (15) và quản trị (7) | Gọi trực tiếp bằng tài khoản sinh viên | Chỉ xác nhận bị từ chối đúng (403), **chưa kiểm nội dung** |
| API ghi (POST/PUT/PATCH/DELETE) | So đường dẫn và tên trường trong code với `docs/openapi.json` và `docs/api-endpoints-live.txt` | **Không gọi trên backend thật**, vì sẽ đăng bài, kết bạn, mua đồ... với dữ liệu thật |
| Gửi/nhận chat (STOMP) | Chạy trên backend giả lập; trên backend thật chỉ kiểm kết nối, danh sách, lịch sử, thành viên | Đạt phần đã kiểm; **chưa gửi tin thật** |

`openapi.json` cũ hơn backend đang chạy, nên phần so sánh API ghi chỉ là đối chiếu, không thay được chạy thật.

## API đọc: đạt (HTTP 200, mã 1000)

Thời gian phản hồi khoảng 280–940 ms.

- Bảng tin: `activity-feeds`, `activity-feeds/new-count`, `video-posts`, `posts/me`, `posts/{id}`, `comments`, `comments/{id}/context`
- Người dùng: `users/me`, `users/me/deletion`, `users/{id}`, bài viết, phiên, `relationship-stats` của người dùng, `blocks`, `devices`, `settings/push`
- Bạn bè: `friendships`, lời mời đã nhận/đã gửi, `follows/followers`, `follows/following`
- Chat: `conversations`, thành viên và tin nhắn của nhóm, `group/candidates`, `group/invitations`
- Học tập: `subjects`, chủ đề theo môn, lớp đang học, `my-submissions`, `practice-catalog`, câu hỏi của phiên, đánh giá và thống kê câu hỏi
- Minigame: điểm danh, bảng xếp hạng (học kỳ, theo môn, tìm kiếm), dự đoán của tôi, `error-reports/mine`, `game-1/classes`
- Khác: huy hiệu, cửa hàng, túi đồ, tìm kiếm, tìm kiếm đã lưu, thông báo

## API đọc: bị từ chối đúng như thiết kế

| API | Trả về | Lý do |
|---|---|---|
| `GET /conversations/hidden` | 403 / 2411 | Cần nhập PIN |
| `GET /leaderboard/search?q=a` | 400 / 1004 | Từ khoá phải từ 2 ký tự |
| `active-session` của minigame | 200 / 9994 | Không có phiên đang mở |
| `games/error-reports` (danh sách, đếm, chi tiết) | 403 / 1009 | Chỉ dành cho giảng viên |
| `GET /users/me` không kèm token | 401 / 9998 | Chưa đăng nhập |

## Lỗi cần xử lý

| # | Lỗi | Bên sửa | Trạng thái |
|---|---|---|---|
| 1 | `GET /conversations/presence` trả 500 / 9999 với mọi tham số đã thử | Backend | Còn |
| 2 | STOMP: token sai hoặc hết hạn thì backend im lặng, không báo lỗi, không đóng kết nối. Đây là nguyên nhân khung chat không gửi được tin | Backend; frontend đã tự khắc phục (hết giờ chờ, làm mới token, nối lại) | Frontend đã sửa |
| 2b | `POST /auth/refresh`: bản web lưu refresh token trong cookie httpOnly, phải gọi không kèm body. Frontend đòi refresh token trong bộ nhớ (luôn rỗng) nên hết hạn token là chat và mọi trang kẹt ở lỗi 9998 | Frontend và proxy Vercel | Đã sửa, đã thử với phiên hết hạn thật ở localhost |
| 3 | `GET /users/{id}/questions` không tồn tại (404 / 1012) | Backend bổ sung, hoặc bỏ khỏi frontend | Frontend ẩn mục này |
| 4 | Xử lý báo lỗi câu hỏi (Game 5) gọi API cũ không còn tồn tại | Frontend | Đã chuyển sang `/games/error-reports/{id}/review`, chưa thử trên backend thật |
| 5 | `ai-apply` cần `edit_log_id` và `approve`, frontend gửi cả nội dung gợi ý | Frontend | Đã sửa theo tài liệu, chưa thử bằng tài khoản giảng viên |
| 6 | Các API giảng viên không có trong `openapi.json` cũ | Backend | Đã có trong Swagger mới (`/docs/openapi.json`, 191 API) |
| 7 | `nginx.conf` trỏ tới backend cũ `snsqb.duckdns.org`; bản Docker sẽ dùng dữ liệu khác bản web | Nhóm quyết định | Chưa đổi |

## API mới được đưa vào giao diện

- `GET /sessions/practice-catalog`: trang Luyện tập
- `DELETE /friendships/requests/sent/{id}`: thu hồi lời mời kết bạn
- `GET`, `DELETE /users/me/deletion`: xem và huỷ lịch xoá tài khoản
- `POST /conversations/hidden/lock`: khoá kho trò chuyện ẩn trên máy chủ

Ba API ghi trong số này chưa được gọi thử trên backend thật.

## Chat trên backend giả lập

Đạt: gửi khi mất kết nối rồi tự gửi lại, token bị thu hồi, tin trùng nội dung, không lẫn giữa các hội thoại, đang soạn tin, nhận tin, báo "Chưa gửi được" và gửi lại, tải tin cũ, trả lời, thành viên nhóm, cửa sổ chat nổi.

Chưa kiểm: gửi ảnh, thu hồi/xoá tin, đổi tên và rời nhóm.

## Giao diện

16 đường dẫn của sinh viên được mở ở 1440 px, 23 đường dẫn ở 390 px, với dữ liệu thật: không tràn ngang, không hiện lỗi API. Các trang giảng viên chưa xem được vì tài khoản kiểm thử là sinh viên. Lệnh `npm run build` (gồm kiểm tra kiểu) đạt.

## Bản deploy (Vercel, bản xem trước của nhánh `fix/chat-send-redesign`)

Kiểm khi chưa đăng nhập:

| Hạng mục | Kết quả |
|---|---|
| Mở trực tiếp 9 đường dẫn (gồm trang con và trang không tồn tại) | Đạt, đều 200 trong 0,3–0,5 giây |
| 36 tệp JS/CSS | Đạt, đều 200 |
| Proxy API: 7 API đọc gọi không kèm token | Đạt, trả đúng 401 / 9998 trong 0,8–1,0 giây |
| Kênh chat (SockJS, xhr-polling) qua proxy | Đạt: mở phiên, gửi khung và giữ kết nối 25 giây |
| Trang đăng nhập | Đạt: báo lỗi khi để trống, không có lỗi console |

Kiểm sau khi đăng nhập (tài khoản sinh viên):

| Hạng mục | Kết quả |
|---|---|
| 17 đường dẫn của sinh viên, dữ liệu thật | Đạt: không lỗi API; 12 đường dẫn được đo thêm đều không tràn ngang |
| Làm mới phiên bằng cookie qua proxy | Đạt (200 / 1000) |
| Chat nhóm: kết nối trong khoảng 2 giây, giữ kết nối, tải lịch sử | Đạt |

**Chưa kiểm trên bản deploy:** gửi tin nhắn thật, các API ghi khác, các trang giảng viên.

## Phần giảng viên (thêm ngày 28/12/2026)

Đối chiếu với Swagger mới, chạy thử giao diện trên **backend giả lập**. Chưa chạy trên backend thật vì cần giảng viên đăng nhập.

| Yêu cầu | Giao diện | API |
|---|---|---|
| Xem câu hỏi đề xuất | Duyệt câu hỏi: Chờ duyệt, Đã chốt | `GET /lecturer/sessions/reviewable`, `GET /lecturer/sessions/{id}` |
| Chấm điểm | 1–5 sao và nhận xét từng câu | `POST /questions/{id}/rate` (thang 0–4, chỉ nhận sau khi chốt phiên) |
| Chọn vào ngân hàng đề | Đưa vào ngân hàng đề, Từ chối, Hoàn tất duyệt | `approve`, `reject`, `complete-review` |
| Thưởng điểm | Trang Thưởng điểm: điểm theo lớp, lời khen | Backend tự cộng khi chốt phiên; `GET /games/leaderboard`, `PUT /posts/{id}/lecturer-notes` |
| Tổ chức trò chơi | Minigame: Tổ chức, Xử lý báo lỗi | `POST /posts` (lời mời), `/games/error-reports` |

**Backend còn thiếu:** API để giảng viên tự nhập số điểm thưởng, và API tạo minigame. Vì vậy mức điểm do hệ thống tính, còn "tổ chức" là đăng lời mời vào trò có sẵn.

Lỗi frontend đã sửa theo Swagger mới: đọc sai trường gợi ý AI, thiếu `prompt` khi nhờ AI, gán sinh viên gửi sai tên trường (`student_codes`), Game 6 đọc sai mã phiên.

Bộ test script: `node scripts/test-api.cjs`, kết quả ở [test-results.md](test-results.md).

## Kiểm thử lại toàn hệ thống (28/12/2026)

| Hạng mục | Cách kiểm | Kết quả |
|---|---|---|
| API sinh viên | 59 ca trên trang chính thức, phiên sinh viên thật: 32 API đọc, 20 ca dữ liệu sai, 7 ca sai quyền | 59/59 đạt, trung vị 225 ms |
| API khi chưa đăng nhập | `node scripts/test-api.cjs` | 14/14 đạt |
| Trang sinh viên | 22 đường dẫn, dữ liệu thật | Không tràn ngang, không lỗi console |
| Thao tác giao diện | Lọc, tìm kiếm, chuyển tab, mở menu, kiểm form trống | Đạt |
| Chat tiếng Việt | Gửi/nhận đủ chữ có dấu, chữ tách dấu, trên backend giả lập | Đạt |

Lỗi đã sửa: chữ tổ hợp (dấu tách rời) được chuẩn hoá về dựng sẵn; "Đáp án:D" không còn bị đổi thành emoji; mã lỗi thô như `SESSION_NOT_FOUND` hiện thành câu tiếng Việt; menu tài khoản không còn tràn màn hình hẹp.

**Chưa kiểm trên backend thật:** các thao tác ghi thành công (gửi tin, đăng bài, đề xuất, kết bạn, mua đồ), toàn bộ phần giảng viên và quản trị.

## Tốc độ gửi tin và độ phủ API (28/12/2026, lần 2)

Đo từ lúc nhấn Enter đến khi máy chủ nhận, trên backend giả lập có thêm trễ mạng 150 ms mỗi chiều:

| Tình huống | Trước | Sau |
|---|---|---|
| Mở chat rồi gửi ngay | 1119 ms | 155 ms |
| Đổi hội thoại rồi gửi ngay | 994 ms | 164 ms |
| Đang nối sẵn, gõ rồi gửi | 150-164 ms | 159-167 ms |
| Vừa rớt mạng rồi gửi | 4102 ms | 1788-1828 ms |

**Độ phủ API:** 149/191 (trước đó 130). Mới thêm: lời mời nhóm, tìm người vào nhóm, trạng thái hoạt động, tìm trong bảng xếp hạng, báo lỗi của tôi, lưu tìm kiếm, ảnh bằng chứng, xác thực email, chủ đề môn học, xử lý câu trùng, dò trùng lại, thống kê ngân hàng đề.

**42 API chưa dùng tại thời điểm này:** 28 API quản trị (đã thêm ở mục "Phần quản trị" bên dưới), 5 API tải video bài giảng, 3 API đăng nhập cho app di động, 2 API Firebase, và 4 API lẻ: tạo lớp, AI dạng luồng, chi tiết thông báo, ngữ cảnh bình luận.

Các nút chat, biểu mẫu mới của sinh viên và phần giảng viên mới kiểm trên backend giả lập. Trên backend thật mới kiểm các thao tác đọc.

## Chat trên trang chính thức (28/12/2026, lần 3)

| Lỗi | Nguyên nhân | Kết quả sau khi sửa |
|---|---|---|
| Chat hay "Đang kết nối...", gửi chậm | Backend chạy nhiều máy, không giữ phiên chat ở một máy nên gói rơi nhầm máy bị 404. Proxy nay gửi lại trên kết nối mới | Bản xem trước: 240/240 gói gửi thành công, trung vị khoảng 180 ms. Bản cũ hỏng 26-42 trên 60 gói mỗi lượt |
| Xem rồi vẫn còn chấm chưa đọc | Backend đổi `last_read_message_id` thành `message_id` nên bỏ qua tín hiệu cũ | Số chưa đọc trên máy chủ về 0 |
| Không báo "đang soạn tin" | Backend đổi `is_typing` thành `typing` | Đã sửa theo tài liệu, chưa kiểm với hai tài khoản |

**Trên trang chính thức sau khi deploy:** mở và chuyển hội thoại khoảng 50 ms, không rớt trong 12 giây theo dõi. Khi ép 4 phiên chạy cùng lúc vẫn còn 20/180 gói gửi lỗi (bản cũ: 175/300), nên cách sửa ở proxy chỉ giảm chứ chưa hết lỗi.

**Gửi tin thật trên trang chính thức:** từ tài khoản Lê Kim Phú tới Hoàng Sĩ Anh Minh, một thẻ khác cũng đăng nhập Phú đóng vai thiết bị thứ hai.

| Ca | Kết quả |
|---|---|
| Gửi 4 tin | 4/4 tin có trên máy chủ, đúng thứ tự; từ lúc Enter tới lúc hiện "Đã gửi": 842, 2774, 938, 963 ms |
| Chữ có dấu, chữ gõ kiểu tách dấu, "Đáp án:D" | Đúng, không vỡ chữ, không đổi thành emoji |
| Thiết bị thứ hai nhận tin | Đủ 4 tin; có một lần rớt kết nối giữa chừng (404), tự nối lại và lấy bù tin bị lỡ |
| Thu hồi với mọi người | Đạt trên máy chủ và cả hai thiết bị |
| Phía Minh nhận tin, "đang soạn tin", trả lời | Chưa kiểm: chưa đăng nhập tài khoản Minh |

**Đề nghị phía backend:** bật giữ phiên (sticky session) cho `/api/v1/ws` và thêm domain Vercel vào danh sách cho phép (hiện WebSocket trả 403). Khi đó app nối thẳng, không cần gửi lại.

## Phần quản trị (28/12/2026)

Đối chiếu với Swagger mới, chạy thử trên **backend giả lập**. **Trên backend thật hiện chưa dùng được** (xem ngay dưới).

> **Đang bị chặn (28/12/2026):** `hieudv.id.vn` trả 403 "Administrative API is only available on admin.hieudv.id.vn" cho cả `/admin/*` lẫn `/auth/admin/*`. Tên miền `admin.hieudv.id.vn` nằm sau Cloudflare Access, phải đăng nhập bằng tài khoản được chủ backend cho phép. Vì vậy trang quản trị trên bản Vercel mở được nhưng mọi chức năng báo lỗi, kể cả với tài khoản ADMIN. Đây là lớp bảo vệ có chủ đích, cần chủ backend quyết định cách mở: đặt frontend sau cùng tên miền quản trị, hoặc cấp quyền truy cập riêng cho proxy.

| Trang | Chức năng | API |
|---|---|---|
| `/admin/accounts` | Tạo tài khoản, xác thực OTP, gửi lại mã, đặt lại mật khẩu, nhập hàng loạt | 5 API `/auth/admin/*` |
| `/admin/semesters` | Tạo, sửa ngày khai giảng, mở, chốt, đóng, xoá học kỳ; dựng lại bảng xếp hạng | 7 API `/admin/semesters*`, `/admin/leaderboards/rebuild` |
| `/admin/classes` | Tạo môn học, nhập lớp từ Excel | `/admin/subjects`, `/admin/course-classes/import-excel` |
| `/admin/badges` | Tạo, sửa, tắt, bật lại, tìm tài khoản, trao, thu hồi | 7 API `/admin/badges*` |
| `/admin/reports`, `/admin/reports/:id` | Lọc, chi tiết, báo cáo liên quan, bằng chứng, quyết định, hoàn tác | 5 API `/admin/reports*`, `/admin/moderation-actions/{id}/reverse` |

**Độ phủ API:** 177/191 (trước đó 149), đủ 28 API quản trị. Còn 14 API chưa dùng: 5 API tải video bài giảng, 3 API đăng nhập cho app di động, 2 API Firebase, 4 API lẻ.

### Kết quả trên backend giả lập: 121/121 bước kiểm đạt

| Hạng mục | Kết quả |
|---|---|
| Phân quyền | Chưa đăng nhập thì về trang đăng nhập. Sinh viên và giảng viên bị chặn ở cả 7 đường dẫn đã thử, không thấy menu, không có API quản trị nào được gọi |
| Dữ liệu gửi đi | Mọi request quản trị đúng tên trường, kiểu và enum theo Swagger |
| Hộp xác nhận | Chốt (phải gõ lại tên học kỳ), xoá, đóng, mở học kỳ; thu hồi và tắt huy hiệu; đặt lại mật khẩu; đóng báo cáo |
| Trường hợp lỗi | Email, mã môn trùng; OTP sai; xoá học kỳ bị từ chối; báo cáo đã bị người khác xử lý (409) thì tải lại rồi làm tiếp được |
| 390 px | 8 đường dẫn, 4 tab và 3 hộp thoại: không tràn ngang |
| `npm run build` | Đạt |

### Điểm cần biết

- **Xác thực OTP hộ:** backend trả về phiên đăng nhập của tài khoản vừa kích hoạt. Frontend gọi không kèm cookie và bỏ phiên này, nếu không quản trị viên có thể bị chuyển sang tài khoản đó.
- **Mật khẩu tạm** chỉ được trả một lần nên không lưu trên máy. Khi nhập hàng loạt hoặc nhập lớp, trang chặn rời đi cho tới khi đã chép hoặc tải CSV.
- **Thao tác không được lặp** (chốt học kỳ, nhập hàng loạt, nhập lớp, đặt lại mật khẩu, dựng lại bảng xếp hạng) chờ tới 3 phút và không tự gửi lại khi mất kết nối.
- **Chốt và đóng học kỳ:** API không nhận mã học kỳ mà tác động lên học kỳ đang mở. Frontend kiểm tra lại học kỳ đang mở ngay trước khi gọi.
- Nhập hàng loạt nhận ô dán từ Excel hoặc tệp CSV UTF-8, không đọc trực tiếp `.xlsx`.

**Cần kiểm trên backend thật khi có tài khoản ADMIN:** xác thực OTP không kèm cookie, cấu trúc tệp Excel điểm danh, và giới hạn thời gian của proxy Vercel khi nhập danh sách lớn.

## Kiểm thử mọi nút và luồng chính (28/12/2026, lần 4)

**Cách làm:** backend giả lập sinh dữ liệu từ Swagger cho cả 191 API và soát từng yêu cầu gửi lên; trình duyệt tự động mở từng trang rồi bấm từng nút, kể cả nút trong hộp thoại và menu.

| Phần | Kết quả |
|---|---|
| Bấm nút, vai sinh viên, giảng viên, quản trị | 2.298 lượt qua 2 bộ dữ liệu. Không còn lỗi JavaScript, trang sập, hay tràn khung ở 390 và 768 px |
| Luồng tạo dữ liệu | 20/20: đăng bài có ảnh và video, đề xuất câu hỏi, giảng viên duyệt/từ chối/chốt, sinh viên xem lý do, tạo đề thi, xuất PDF và Excel |
| Nút chỉ mở khi điền đủ | 6/6: trả lời câu hỏi, chấm sao, tổ chức minigame, lời khen, gán sinh viên, thêm chủ đề |
| Thông báo "Đã có bản mới" | Đạt: báo khi đổi file JS hoặc CSS, không báo nhầm khi máy chủ lỗi |
| Trang chính thức, tài khoản sinh viên | 17 trang mở được; tìm kiếm trả kết quả ở cả 4 loại |

**Lỗi tìm ra và đã sửa:**

| Lỗi | Cách sửa |
|---|---|
| Phiên đang duyệt bị ghi "Đã duyệt"; nút Luyện tập dẫn tới lỗi 500 | Hiện theo trạng thái thật, chỉ cho luyện tập khi đã duyệt |
| Nút Sửa/Rút hiện cả khi backend không cho | Chỉ hiện khi phiên còn chờ duyệt |
| Sinh viên không thấy câu nào bị từ chối và vì sao | Hiện trạng thái và lý do ở từng câu |
| Sửa phiên làm mất ảnh của phương án | Gửi lại ảnh khi lưu |
| Bảng biểu cảm ở trang chủ bị cột bên che | Tự mở về phía còn chỗ, đạt 20/20 ở 5 cỡ màn hình |
| Trang cá nhân gọi API đã bị bỏ (404) và phiên của người khác (403) | Bỏ hai lời gọi này |

**Chưa xử lý được ở frontend:** kho lưu trữ (R2) chặn domain `sqb-frontend-ten.vercel.app` (403), nên không tải lên được file trên khoảng 4,5 MB. Backend cần thêm domain này vào CORS của R2.

**Chưa kiểm:** thao tác ghi của giảng viên và quản trị trên máy chủ thật; kết quả tìm kiếm mới kiểm bằng cách mở liên kết trên trang chính thức.

## Vòng kiểm thử bổ sung (28/12/2026, lần 5)

| Phần | Kết quả |
|---|---|
| Bấm lại toàn bộ nút trên bản mới, 3 vai trò (giả lập) | 1.256 lượt, không có lỗi JavaScript hay trang sập |
| Nút ở trang kết quả tìm kiếm (lần 4 chưa phủ) | 72 lượt, không có lỗi |
| Luồng chính (giả lập) | 20/20 |
| Ca kiểm riêng cho các lỗi dưới đây, màn hình 390 px (giả lập) | 21/21 |
| API không cần đăng nhập trên máy chủ thật | 14/14 |

| Lỗi | Cách sửa |
|---|---|
| Thẻ câu hỏi ở trang tìm kiếm hiện "()" khi chưa có đánh giá | Hiện "Chưa có đánh giá" |
| Vai trò ở trang tìm kiếm hiện mã STUDENT, LECTURER | Hiện tên tiếng Việt |
| Ảnh của phương án không hiện ở trang duyệt, chi tiết phiên, câu trùng, báo lỗi | Hiện ảnh ở cả bốn nơi |
| Đề thi không hiện ảnh câu hỏi | Hiện ảnh |
| Giảng viên không lưu được câu có phương án chỉ gồm ảnh | Cho lưu khi phương án có chữ hoặc có ảnh |
| Sửa phiên không gửi lại ảnh câu hỏi | Gửi lại ảnh cũ khi lưu |
| Sửa phiên không xoá được lời giải thích | Gửi chuỗi rỗng khi người dùng xoá |

**Chưa kiểm trên máy chủ thật:** các lỗi ở bảng trên, vì phiên đăng nhập kiểm thử đã hết hạn. Câu trùng và báo lỗi dùng chung thành phần hiện ảnh nhưng chưa có ca kiểm riêng.

## Kiểm thử icon và giao diện (28/12/2026, lần 6)

**Cách làm:** mở 34 trang của 3 vai trò trên backend giả lập, ở máy tính (1366 px) và điện thoại (390 px), chế độ sáng và tối (136 lượt mở trang). Script đo từng icon và chữ, sau đó xem lại bằng ảnh chụp.

| Phần | Kết quả |
|---|---|
| Icon | 2.838 icon, không có icon trống, méo hay mờ (tương phản dưới 3:1) |
| Icon thông báo, chọn tệp, ảnh chat hỏng, thiết bị | 7/7 |
| Luồng chính | 20/20 |
| Ca kiểm các lỗi lần 5 | 21/21 |
| Bấm lại toàn bộ nút | 1.156 lượt, không có lỗi JavaScript hay trang sập |

| Vấn đề | Cách sửa |
|---|---|
| Chuông và trang Thông báo dùng hai bộ icon khác nhau; nhiều loại hiện dấu hỏi | Một bộ dùng chung, đủ 13 loại của backend |
| Chế độ tối: chữ trên nút xanh, nút đỏ, nhãn khó đọc | Chỉnh bảng màu chung, tách màu nền đặc và màu chữ |
| Một số màu tối chạy theo cài đặt của máy thay vì nút sáng/tối trong app | Đặt chế độ tối của Tailwind theo app |
| Điện thoại: tên đề thi bị cắt, đầu trang chi tiết phiên bị bóp, mã lớp bị ngắt dòng | Xếp lại theo chiều dọc |
| Nút chọn tệp hiện tiếng Anh | Nút "Chọn tệp" có icon và tên tệp |
| Ảnh hỏng trong chat hiện ô vỡ | Hiện icon và "Không tải được ảnh" |
| Trang Thiết bị hiện mã IOS, DESKTOP | Tên tiếng Việt kèm icon |
| Sao, nút sửa câu, nút tuỳ chọn tin nhắn quá nhỏ | Phóng lên 32 px |
| Giá cũ dính vào giá mới ở Cửa hàng | Thêm khoảng cách |

**Còn lại:** nhãn lọc "Tất cả" đang chọn ở Cửa hàng có tương phản 3,8:1, dưới mức khuyến nghị 4,5:1. Script chỉ báo chữ dưới 4:1. Chưa kiểm bằng tài khoản thật.

## Kiểm sâu luồng đề xuất câu hỏi (28/12/2026, lần 7)

**Cách làm:** chạy 26 tình huống khó giữa sinh viên và giảng viên trên backend giả lập có lưu trạng thái: máy chủ lỗi, bấm đúp, tải lại trang giữa chừng, sửa, rút phiên, từ chối hết, đổi quyết định, chốt lỗi rồi chốt lại, giảng viên lớp khác.

| Lần chạy | Kết quả |
|---|---|
| Bản trước khi sửa | 16/26, 10 ca hỏng do lỗi thật |
| Bản sau khi sửa | 26/26, chạy 3 lần đều đạt |
| Bản nháp (giữ và xoá) | 3/3 |
| Chạy lại các ca cũ | luồng chính 20/20, ca lần 5 21/21, icon 7/7 |
| Bấm lại các nút ở những trang vừa sửa | 219 lượt, không có lỗi JavaScript hay trang sập |

| Lỗi | Cách sửa |
|---|---|
| "Phiên của tôi" chỉ tải 20 phiên đầu | Cuộn xuống để tải tiếp |
| Gửi đề xuất xong, danh sách có thể chưa hiện phiên mới trong 30 giây | Tải lại danh sách ngay sau khi gửi |
| Tải lại trang là mất hết câu đang soạn | Tự lưu nháp trên máy theo tài khoản, có nút "Xoá nháp" |
| Bỏ trống phương án B thì đáp án bị nhảy chữ A, C | Đánh lại chữ cái liên tục |
| Gửi được câu có hai phương án giống nhau | Chặn và báo câu nào bị trùng |
| Sửa phiên khi giảng viên vừa mở duyệt: trang vẫn hiện trạng thái cũ | Báo lỗi và tải lại trạng thái |
| Phiên không có câu nào được duyệt vẫn hiện nút Luyện tập | Ẩn nút |
| Từ chối bị lỗi nhưng thông báo nằm khuất sau hộp thoại | Báo ngay trong hộp thoại |
| Lý do từ chối của câu trước còn dính sang câu sau | Xoá khi đóng hộp thoại |
| Từ chối hết vẫn ghi "Chốt và thưởng điểm" | Ghi "Chốt phiên" |

**Chưa kiểm:** giảng viên duyệt và chốt phiên trên máy chủ thật, vì cần đăng nhập tài khoản giảng viên.

## Khung ảnh đại diện và xác nhận mua (28/12/2026, lần 8)

**Đã làm**

- Khung (`frame_url`) hiện quanh ảnh đại diện ở bảng tin, bình luận, video, trang cá nhân, bạn bè, trong đoạn chat, bảng xếp hạng, thông báo, tìm kiếm, trang duyệt của giảng viên và thanh trên cùng. Ảnh khung hỏng thì tự ẩn.
- Bấm "Mua" sẽ hỏi lại, có xem trước khung trên ảnh của mình, giá và số xu còn lại.
- Trang bị hoặc tháo khung thì thanh trên cùng đổi ngay.

**Lỗi tự tìm ra khi kiểm thử và đã sửa trước khi deploy:** bấm đúp nút xác nhận gửi hai lệnh mua; khung bị kéo giãn ở bình luận; khung bị cắt ở nút tài khoản; khung chạm vào tên ở trang cá nhân.

| Kiểm thử (backend giả lập) | Kết quả |
|---|---|
| Khung và mua, trang bị, tháo gỡ, trên cỡ máy tính và điện thoại | 34/34 |
| Luồng đề xuất và duyệt | 26/26 |
| Luồng chính | 20/20 |
| Ca lần 5 và icon | 21/21 và 7/7 |
| Bấm các nút ở Cửa hàng, trang cá nhân, xếp hạng, chat, trang duyệt | 289 lượt, không có lỗi JavaScript. Lượt đầu tab trang cá nhân bị sập khi chạy nhiều bài cùng lúc; chạy riêng lại thì đủ và không sập |

**Chưa có hoặc chưa kiểm**

- Danh sách đoạn chat không có khung vì API không trả `frame_url` ở đó. Thẻ ảnh vuông ở trang Bạn bè cũng không vẽ khung.
- Bong bóng chat trang bị được nhưng không hiện trong đoạn chat: API tin nhắn và hồ sơ không trả kiểu bong bóng.
- Chưa mua hay trang bị trên máy chủ thật, và chưa xem ảnh khung thật. Khung được vẽ rộng 124% ảnh đại diện, có thể phải chỉnh nếu ảnh khung thật có lề khác.

## Kiểm lại toàn hệ thống, đi sâu vào các luồng phụ (28/12/2026, lần 9)

**Cách làm:** đọc lại mã từng trang, viết 38 tình huống khó cho những luồng các lần trước chỉ bấm nút chứ chưa thử kỹ (mất mạng, bấm đúp, máy chủ lỗi, danh sách dài, dữ liệu cũ, tệp lạ), chạy trên bản đang dùng rồi mới sửa. Tất cả chạy trên backend giả lập dựng từ Swagger.

| Bộ kiểm thử | Bản cũ | Bản mới |
|---|---|---|
| 38 tình huống khó (mới) | 2/38 | 38/38 |
| Luồng đề xuất và duyệt | 26/26 | 26/26 |
| Bản nháp | 3/3 | 3/3 |
| Luồng chính | 20/20 | 20/20 |
| Ca lần 5, icon, khung và mua | 21/21, 7/7, 34/34 | 21/21, 7/7, 34/34 |
| Bấm mọi nút, mọi trang (sinh viên, giảng viên, quản trị) | 1.458 lượt, không có lỗi JavaScript | 1.103 lượt, không có lỗi JavaScript |
| Tràn ngang, 6 trang ở 6 cỡ màn hình | trang cá nhân bị tràn | không tràn |

Hai lượt bấm dùng hai bộ dữ liệu giả khác nhau nên số lượt khác nhau. So 7 trang trên cùng một dữ liệu thì không mất nút nào, trừ nút "Báo lỗi" được ẩn khi câu đã báo. Lượt bấm mới chạy trước khi đưa hàng nút trang cá nhân xuống dòng; các bộ kiểm thử còn lại đều chạy trên bản cuối.

**Lỗi đã sửa**

| Nơi | Lỗi | Cách sửa |
|---|---|---|
| Toàn hệ thống | Mất phản hồi thì web tự gửi lại cả yêu cầu ghi, có thể tạo hai bài hoặc hai phiên | Chỉ tự gửi lại yêu cầu đọc và đăng nhập; yêu cầu ghi thì báo để người dùng kiểm tra |
| Toàn hệ thống | Bấm đúp hoặc nhấn Enter liên tiếp tạo hai bài, hai bình luận | Yêu cầu giống hệt đang chạy thì dùng chung một kết quả |
| Bài viết | Lời khen, ghi chú của giảng viên không hiện ở đâu cả | Hiện khung "Lời nhắn của ..." trong bài |
| Bài viết | Giảng viên mở ghi chú thấy ô trống; người không có quyền vẫn thấy mục này | Nạp nội dung cũ; ẩn khi không có quyền |
| Bài viết | Tên tệp có dấu `%` làm sập trang | Đọc tên tệp an toàn |
| Bài viết | Xoá bài ở trang chi tiết thì kẹt ở trang lỗi | Về trang chủ và báo đã xoá |
| Bài viết, bình luận | Ảnh xem trước tải lại sau mỗi chữ gõ | Mỗi tệp dùng một địa chỉ cố định |
| Bình luận | Sửa hoặc xoá phản hồi đã mở rộng nhưng màn hình không đổi | Cập nhật ngay tại chỗ |
| Bình luận | Sửa bị lỗi thì mất chữ vừa gõ; xoá không hỏi lại | Giữ ô sửa kèm lỗi; hỏi lại trước khi xoá |
| Bình luận câu hỏi | Chỉ xem được trang đầu | Thêm "Xem thêm bình luận" |
| Điện thoại | Nút Sửa, Xoá, gỡ ảnh chỉ hiện khi rê chuột nên không thấy | Luôn hiện trên màn hình cảm ứng |
| Luyện tập | Lượt thích và báo lỗi cũ không được nhớ khi mở lại; ảnh có đường dẫn tương đối không hiện | Đọc trạng thái từ máy chủ; sửa đường dẫn |
| Bạn bè, người bị chặn | Chỉ xem được 50 người đầu | Cuộn để tải tiếp |
| Trang cá nhân | "Huỷ lời mời" gọi nhầm API từ chối; người khác mời mình thì không có nút chấp nhận | Phân biệt ai gửi: "Thu hồi lời mời", hoặc "Chấp nhận" và "Từ chối" |
| Trang cá nhân | Chặn, huỷ kết bạn chạy ngay không hỏi | Hỏi lại trước |
| Trang cá nhân | Hàng nút ép tên thành hai dòng, đè lên ảnh bìa | Đưa nút xuống hàng riêng |
| Trang cá nhân | Chọn tệp không phải ảnh vẫn tải lên | Chặn ngay khi chọn |
| Tạo đề thi | Đề mới chưa hiện trong danh sách; lỗi tải lớp bị ghi thành "không phụ trách lớp nào"; nhận số câu lẻ | Tải lại danh sách; báo đúng lỗi; chỉ nhận số nguyên |
| Lớp học phần | Gán xong sĩ số không đổi, mã không tìm thấy bị xoá mất | Cập nhật sĩ số; giữ mã để sửa |
| Minigame | Hiện mã kỹ thuật như `GAME 1 PARTICIPANTS`; nhận dự đoán số lẻ | Tên tiếng Việt; chỉ nhận số nguyên |
| Thông báo | Liên kết đầy đủ mở sai trang | Mở đúng trang |
| Tìm kiếm | Tìm từ ô trên cùng thì ô trong trang vẫn giữ từ cũ | Đồng bộ hai ô |
| Cài đặt thông báo | Bật giờ yên tĩnh lần đầu thì gửi giờ rỗng | Gửi đúng giờ đang hiện |
| Nhiều trang | Lỗi khi điểm danh, chấp nhận lời mời, đăng xuất thiết bị, bỏ chặn... không báo gì | Hiện thông báo lỗi |

**Chưa kiểm:** các trang cần đăng nhập trên máy chủ thật, vì trình duyệt kiểm thử đang ở trạng thái đăng xuất.

## Gửi tin, tệp, ảnh, icon và mọi thao tác thêm, sửa, xoá (28/12/2026, lần 10)

**Cách làm:** dựng máy chủ giả lập có lưu trạng thái cho hai người (Minh và Phú) chat với nhau qua SockJS, một bên gửi, kiểm tra bên kia nhận đúng. Phần thêm, sửa, xoá kiểm tra cả dữ liệu gửi đi lẫn màn hình sau khi làm.

| Bộ kiểm thử | Kết quả |
|---|---|
| Chat: chữ, 24 icon, ảnh, nhiều ảnh, video, GIF, 5 loại tệp, dán, kéo thả, trả lời, thu hồi, xoá, nhóm, kho ẩn, rớt tin, điện thoại, ảnh lớn | 44/44 |
| Thêm, sửa, xoá: bài viết, bình luận, luyện tập, hồ sơ, bạn bè, tìm kiếm, thông báo, thiết bị, PIN, chủ đề, câu hỏi, lời khen, đề thi, học kỳ, huy hiệu, môn học | 25/25 |
| Các bộ cũ (6 bộ và 38 tình huống khó) | 111/111 và 38/38 |
| Bấm mọi nút trên 11 trang chính của ba vai trò (trước phần tối ưu tốc độ) | 1.457 lượt bấm, không có lỗi JavaScript |

**Bổ sung**

- Chat gửi được tối đa 4 tệp mỗi lần: ảnh, video MP4/WebM, GIF, PDF, Word, Excel, PowerPoint, TXT; chọn, dán hoặc kéo thả.
- API tin nhắn không có loại tin cho tài liệu, nên tài liệu đi dưới dạng tin chữ gồm tên tệp và liên kết; web vẽ thành thẻ tải về.
- Liên kết trong tin nhắn bấm được.
- Bình luận dưới câu hỏi có nút Sửa và bảng icon.
- Phó nhóm xoá được thành viên thường, đúng quyền ghi trong Swagger.

**Lỗi đã sửa**

| Nơi | Lỗi | Cách sửa |
|---|---|---|
| Chat | Chữ gõ trong lúc ảnh đang tải lên bị xoá mất | Giữ lại cho tin sau |
| Chat | Chuyển đoạn chat khi ảnh đang tải lên thì ảnh nằm chờ, không gửi | Gửi nốt qua kết nối chung |
| Chat | Thu hồi, xoá tin, rời nhóm, xoá thành viên chạy ngay không hỏi | Hỏi lại trước |
| Chat | Chèn icon vào giữa câu thì con trỏ nhảy về cuối | Giữ đúng vị trí |
| Danh sách đoạn chat | Tin đã thu hồi hiện "Đã gửi ảnh" | Ghi "Tin nhắn đã được thu hồi" |
| Bảo mật | Cho đặt PIN 4–8 số trong khi máy chủ chỉ nhận đúng 6 số | Chỉ nhận 6 số |
| Bài viết | Chọn quá 4 ảnh thì âm thầm bỏ bớt | Báo cho người dùng |
| Bài viết | Gõ `:)` khi sửa bài không đổi thành icon | Đổi giống lúc đăng |

**Giới hạn của backend:** không có API sửa tin nhắn và thả cảm xúc vào tin nhắn.

**Chưa kiểm trên máy chủ thật** (trình duyệt kiểm thử chưa đăng nhập): máy chủ có nhận tải lên PDF, Office, GIF hay không. Nếu bị từ chối, web báo lỗi và giữ nguyên tệp, chữ. Trên trang chính thức tệp vẫn phải dưới khoảng 4,5 MB vì kho lưu trữ chưa cho phép tải thẳng.

### Tốc độ gửi

**Trang chính thức, đo không đăng nhập:** một gói chat đi về mất 159 ms ở mức giữa (32 lần, 148–449 ms), không gói nào hỏng.

**Từng loại tin:** đo trên máy chủ giả lập, thêm độ trễ 155 ms và băng thông tải lên khoảng 2,6 MB/s như đo được ở trang chính thức, kho lưu trữ chặn như hiện nay. Số là mức giữa của 3–8 lần, tính từ lúc bấm gửi tới lúc người nhận thấy tin.

| Loại tin | Trước | Sau |
|---|---|---|
| Chữ | 212 ms | 213 ms |
| Icon | 210 ms | 214 ms |
| Ảnh 0,2 MB | 707 ms | 504 ms |
| Ảnh chụp 3,7 MB | 2.112 ms | 836 ms |
| GIF 1 MB | 1.031 ms | 814 ms |
| PDF 1 MB | 1.004 ms | 814 ms |
| Video 3 MB | 1.780 ms | 1.591 ms |

Chữ và icon hiện ở bên gửi sau khoảng 25 ms; phần còn lại là thời gian đường truyền.

- Ảnh từ 600 KB được thu về cạnh dài 2048 px trước khi tải lên, nên nhận được ảnh gốc tới 20 MB. Người nhận không nhận được ảnh gốc đủ độ phân giải.
- Sau lần đầu bị kho lưu trữ chặn, web dùng thẳng đường vòng cho tệp nhỏ thay vì thử lại mỗi lần.

## Rà phần còn bỏ sót (28/12/2026, lần 11)

Soát 33 trang ở 320 px và 1366 px, header của trang chính thức, thư viện phụ thuộc và cách web xử lý phiên đăng nhập. Kiểm thử trên máy chủ giả lập.

| Lỗi tìm thấy | Cách sửa |
|---|---|
| Đăng xuất hoặc đổi tài khoản ở một thẻ, thẻ kia vẫn dùng người cũ | Các thẻ theo nhau; đổi người thì nạp lại |
| Liên kết `https://<trang này>//trang-lạ.com` được coi là nội bộ nhưng dẫn ra ngoài | Gộp dấu `/` thừa ở đầu đường dẫn |
| Mở liên kết khi chưa đăng nhập, đăng nhập xong về trang chủ | Quay lại đúng trang; tự đăng xuất hoặc đổi người thì về trang chủ |
| Sau khi deploy, thẻ đang mở bấm sang trang chưa tải thì báo lỗi | Tự nạp bản mới một lần; mất mạng thì báo mất mạng |
| Tệp JS, CSS bị hỏi lại máy chủ ở mỗi lần vào | Cho trình duyệt lưu 7 ngày. Không để một năm vì Vercel áp cùng thời hạn cho cả lỗi 404 |
| Thiếu header bảo mật | Thêm chống nhúng khung, chống đoán kiểu tệp, giới hạn referrer và quyền thiết bị |
| axios và follow-redirects có lỗ hổng đã công bố | Nâng lên 1.23.0 và 1.16.3 |
| Hộp thoại: phím Tab chạy ra trang phía sau, đóng xong mất vị trí | Giữ con trỏ trong hộp, đóng thì trả về nút đã mở |
| Hơn 20 ô nhập không có nhãn cho trình đọc màn hình | Gắn nhãn |
| Mọi trang cùng một tên thẻ | Mỗi trang một tên |
| Bảng tin bị đẩy xuống khi có video hoặc bài mới | Giữ sẵn chỗ, nút bài mới nằm nổi |
| Trang duyệt tràn ngang ở 320 px | Hàng nút tự xuống dòng |
| Docker và README trỏ về backend cũ | Đổi sang `hieudv.id.vn` (chưa dựng thử container) |

**Kết quả:** bộ mới 12/12; các bộ cũ đạt hết (chat 44/44, thêm sửa xoá 25/25, tình huống khó 38/38, các bộ còn lại 111/111).

**Để lại:** `react-router` 6 còn cảnh báo bảo mật, bản vá chỉ có ở phiên bản 7 (thay đổi lớn). Nhánh lỗi dùng khi dựng trang trên máy chủ không áp dụng cho web này; nhánh liên kết dẫn ra ngoài đã chặn ở chỗ xử lý liên kết người dùng nhập.

## Thử trên máy chủ thật bằng tài khoản sinh viên (28/12/2026, lần 12)

Chủ tài khoản tự đăng nhập và đồng ý cho gửi thử. Mọi tin đã thu hồi, mọi bài và bình luận thử đã xoá, kiểm tra lại sau khi tải lại trang.

**Chat** (gửi 6 tin tới một người, đo từ lúc bấm gửi)

| Loại | Hiện ở bên gửi | Máy chủ xác nhận |
|---|---|---|
| Chữ có dấu và icon | 0,03 giây | 1,8 giây |
| Ảnh PNG | 1,3 giây | 2,3 giây |
| GIF | 0,7 giây | 1,6 giây |
| Video MP4 | 0,5 giây | 1,4 giây |
| PDF | 0,6 giây | 1,5 giây |
| Word | 1,2 giây | 4,0 giây |

Mỗi loại chỉ gửi một lần, tệp dưới 15 KB. Thu hồi mất khoảng 0,3 giây mỗi tin. Sau khi thu hồi, liên kết trực tiếp tới tệp PDF và Word vẫn mở được vì backend không xoá tệp.

**Bảng tin:** đăng bài có ảnh (1,3 giây), đăng bài có video (1,0 giây), thích, bỏ thích, bình luận kèm icon và ảnh (0,9 giây), trả lời, sửa bình luận, xoá bình luận, sửa bài và gỡ ảnh, xoá bài: đều đạt.

**15 trang chỉ xem:** không lỗi JavaScript, không ảnh hỏng, API chậm nhất 0,41 giây.

| Lỗi chỉ lộ ra với dữ liệu thật | Cách sửa |
|---|---|
| Bài của "Hệ thống" dẫn tới `/users/null` | Chỉ hiện tên, không gắn liên kết |
| Ảnh đại diện 3840 px tải nguyên cỡ để hiện 40 px | Thu về 512 px khi tải lên; ảnh bìa 1600 px; ảnh bài viết và bình luận 2048 px. Nhận ảnh gốc tới 20 MB |
| Trang đề xuất gọi API của giảng viên, sinh viên bị 403 | Sinh viên không gọi nữa |

Ảnh đại diện đã tải lên từ trước vẫn giữ cỡ cũ cho tới khi đổi ảnh. Bộ kiểm thử thêm, sửa, xoá nay là 28/28, các bộ khác đạt hết.

## Cảm xúc và bảng icon (28/12/2026, lần 13)

- Nút Thích ở bài viết, phiên và câu hỏi luyện tập có thêm Yêu thích ❤️ và Ngạc nhiên 😮. Rê chuột, giữ tay hoặc phím mũi tên lên để chọn; bấm nhanh vẫn là Thích, bấm lại là gỡ.
- Bảng icon tăng từ 24 lên 106, chia 4 nhóm, có mục dùng gần đây.
- Danh sách bài chỉ trả về tổng số nên icon từng loại chỉ hiện sau khi chính mình thả cảm xúc.
- Sửa thêm: bấm dồn nút Thích từng gửi nhiều yêu cầu, nay chỉ gửi một.

**Kết quả trên máy chủ giả lập:** bộ mới 10/10, các bộ cũ 233/233. Chưa thả Yêu thích, Ngạc nhiên thật trên trang chính thức. Test script theo yêu cầu giảng viên: [test-script.md](test-script.md).

## Rà phần sinh viên bằng tài khoản thật (28/12/2026, lần 14)

- Mở 21 trang bằng tài khoản phu.lk trên trang chính thức: không lỗi API, không lỗi JavaScript, không ảnh hỏng, không tràn ngang.
- Thả Yêu thích và Ngạc nhiên, bình luận có icon, sửa, xoá bài, trả lời câu luyện tập: chạy đúng trên máy chủ thật.
- **Sửa:** trang Thông báo đẩy thiếu 4 công tắc mà backend có (bình luận, trả lời, lời mời kết bạn, lời mời được chấp nhận), nên ai đang tắt mục nào thì không bật lại được trên web.
- **Sửa:** form hồ sơ giới hạn họ tên 100 ký tự, giới thiệu 500 ký tự, đúng như backend.
- 7 lần "mất trang" ở trang Đề thi khi bấm tự động là do kho tệp giả lập trả về ảnh thay vì tệp tải xuống, không phải lỗi web.
- Thêm `scripts/demo-sinh-vien.cjs` và hai kịch bản demo: [trên máy](demo-test-script.md), [trên Swagger](demo-swagger.md).

**Kết quả trên máy chủ giả lập:** bộ mới 9/9, các bộ liên quan 88/88, phân quyền theo vai 108/108, script demo đúng trong 13 tình huống. Một ca đăng bài trượt một lần khi chạy song song, chạy riêng đạt 28/28 trên cả bản cũ và bản mới. Chưa gửi, sửa, rút một phiên thật bằng script.
