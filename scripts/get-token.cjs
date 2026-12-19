#!/usr/bin/env node
// Lấy access token từ backend để test API thủ công (curl, Postman, swagger...)
//
// Usage:
//   node scripts/get-token.cjs <email> <pass>     -> tài khoản tuỳ ý
//   set SQB_PASSWORD=... && node scripts/get-token.cjs 03   -> giangvientest03@mail.com
//   (password lấy từ arg hoặc env SQB_PASSWORD — KHÔNG hardcode trong repo)
//
// Output: in token ra stdout + lưu .test-token.json (đã gitignore) để script khác dùng lại
const fs = require('fs');
const path = require('path');

const BASE = process.env.SQB_API || 'https://hieudv.id.vn/api/v1';
const OUT_FILE = path.join(__dirname, '..', '.test-token.json');

(async () => {
  const args = process.argv.slice(2);
  let email = 'giangvientest01@mail.com';
  let password = process.env.SQB_PASSWORD || '';

  if (args.length === 1 && /^\d+$/.test(args[0])) {
    email = `giangvientest${args[0].padStart(2, '0')}@mail.com`;
  } else if (args.length >= 2) {
    email = args[0];
    password = args[1];
  } else if (args.length === 1) {
    email = args[0];
  }

  if (!password) {
    console.error('Thiếu password: truyền arg thứ 2 hoặc set env SQB_PASSWORD');
    process.exit(1);
  }

  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, device_id: 'token-script', platform: 'WEB' }),
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);

  if (!json || json.code !== '1000') {
    console.error(`LOGIN FAIL: HTTP ${res.status} :: ${json?.message ?? 'unknown'}`);
    process.exit(1);
  }

  const d = json.data;
  fs.writeFileSync(
    OUT_FILE,
    JSON.stringify(
      {
        email,
        user_id: d.user_id,
        role: d.role,
        access_token: d.access_token,
        refresh_token: d.refresh_token,
        saved_at: new Date().toISOString(),
        api_base: BASE,
      },
      null,
      2,
    ),
  );

  console.log(`OK: ${email} -> user_id=${d.user_id} role=${d.role}`);
  console.log(`Saved: ${OUT_FILE}`);
  console.log('');
  console.log('access_token:');
  console.log(d.access_token);
})();
