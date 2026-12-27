# Kết quả kiểm thử API

Chạy lúc 00:58:34 28/12/2026 bằng `node scripts/test-api.cjs`. Backend: `https://hieudv.id.vn/api/v1`.

**14/14 ca đạt.**

- Chưa chạy: phần sinh viên (chưa có token)
- Chưa chạy: phần giảng viên (token hết hạn hoặc sai)
- Chưa chạy: luồng ghi dữ liệu thật (cần --write)

## Ca không đạt

Không có.

## Chưa đăng nhập

| Kết quả | Ca kiểm | API | Mong đợi | Thực tế | ms |
|---|---|---|---|---|---|
| Đạt | Token sai định dạng bị từ chối | `GET /users/me` | HTTP 401 | 401 / 9998 | 1027 |
| Đạt | Bảng tin: thiếu token bị từ chối | `GET /activity-feeds` | HTTP 401 | 401 / 9998 | 939 |
| Đạt | Hội thoại: thiếu token bị từ chối | `GET /conversations` | HTTP 401 | 401 / 9998 | 143 |
| Đạt | Phiên chờ duyệt: thiếu token bị từ chối | `GET /lecturer/sessions/reviewable` | HTTP 401 | 401 / 9998 | 1097 |
| Đạt | Hồ sơ: thiếu token bị từ chối | `GET /users/me` | HTTP 401 | 401 / 9998 | 1108 |
| Đạt | Kho luyện tập: thiếu token bị từ chối | `GET /sessions/practice-catalog` | HTTP 401 | 401 / 9998 | 146 |
| Đạt | Xếp hạng: thiếu token bị từ chối | `GET /games/leaderboard` | HTTP 401 | 401 / 9998 | 294 |
| Đạt | Đề xuất câu hỏi khi chưa đăng nhập | `POST /sessions/propose` | HTTP 401 | 401 / 9998 | 146 |
| Đạt | Duyệt câu hỏi khi chưa đăng nhập | `POST /lecturer/sessions/approve` | HTTP 401 | 401 / 9998 | 146 |

## Đăng nhập

| Kết quả | Ca kiểm | API | Mong đợi | Thực tế | ms |
|---|---|---|---|---|---|
| Đạt | Email sai định dạng | `POST /auth/login` | HTTP 400 hoặc 401 hoặc 422 | 400 / 1002 | 264 |
| Đạt | Bỏ trống email và mật khẩu | `POST /auth/login` | HTTP 400 hoặc 422 | 400 / 1002 | 295 |
| Đạt | Body không phải JSON | `POST /auth/login` | HTTP 400 | 400 / 1003 | 273 |
| Đạt | Email không tồn tại | `POST /auth/login` | HTTP 400 hoặc 401 hoặc 404 | 400 / 9990 | 378 |
| Đạt | Sai phương thức HTTP | `GET /auth/login` | HTTP 401 hoặc 404 hoặc 405 | 405 / 9997 | 141 |
