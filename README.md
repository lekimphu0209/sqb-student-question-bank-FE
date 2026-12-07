# SQB – Social Network for Student-Generated Question Bank (BTL IT4409)

Frontend Web + bộ test kiểm chứng backend `https://snsqb.duckdns.org/api/v1`.

## Cấu trúc
```
.
├─ sqb-frontend/        # Web app (React 18 + TypeScript + Vite + Tailwind)
├─ docs/
│  ├─ Social Network for Student-Generated Question Bank.pdf   # slide yêu cầu gốc
│  ├─ slide-requirements.txt                                   # text trích từ PDF
│  ├─ openapi.json                                             # OpenAPI backend (tải từ Swagger)
│  ├─ api-summary.txt                                          # danh sách endpoint theo nhóm
│  └─ websocket-stomp.txt                                      # đặc tả STOMP chat
├─ PLAN.md              # kế hoạch, business flow, phân công
└─ docker-compose.yml
```

## Chạy dev
```bash
cd sqb-frontend
npm install
npm run dev        # http://localhost:5173  (proxy /api -> backend)
```

## Chạy bằng Docker
```bash
docker compose up -d --build     # http://localhost:8080
```
Nginx trong container phục vụ SPA và proxy `/api/` (REST + WebSocket) sang backend.

## Lưu ý chuẩn API thực tế
- Envelope `{ code, message, data }`, thành công `code = "1000"`.
- Request/response dùng **snake_case** (khác với schema Swagger camelCase).
- Login cần `device_id` và `platform` (`WEB`).

## CI/CD (GitHub Actions)

Ba workflow trong `.github/workflows/`:

| Workflow | Trigger | Chức năng |
|---|---|---|
| `ci.yml` | push/PR vào `main` | Typecheck + build trên Node 20/22, kiểm chứng Dockerfile build được |
| `deploy-vercel.yml` | push vào `main` | Build prebuilt + deploy production lên Vercel |
| `docker.yml` | push vào `main`, tag `v*` | Build & push image lên `ghcr.io/<owner>/sqb-frontend` |

### Setup secrets (repo Settings → Secrets and variables → Actions)

Cho **deploy Vercel** cần 3 secrets:

| Secret | Lấy ở đâu |
|---|---|
| `VERCEL_TOKEN` | https://vercel.com/account/tokens → Create Token |
| `VERCEL_ORG_ID` | Chạy `vercel link` trong `sqb-frontend/` → file `.vercel/project.json` |
| `VERCEL_PROJECT_ID` | Cùng file `.vercel/project.json` (`projectId`) |

Nếu app cần env build-time (`VITE_API_BASE`, `VITE_WS_URL`), set chúng trong **Vercel Dashboard → Project Settings → Environment Variables** — `vercel pull` sẽ nạp tự động khi build.

Cho **Docker GHCR** không cần secret thêm — workflow dùng `GITHUB_TOKEN` mặc định. Image sau khi push: `docker pull ghcr.io/<owner>/sqb-frontend:latest`

### Chạy thủ công
Cả 2 workflow deploy đều hỗ trợ chạy tay: tab **Actions** → chọn workflow → **Run workflow**.

