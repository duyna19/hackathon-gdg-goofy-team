import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
if (args.some((arg) => !["--online", "--help"].includes(arg))) {
  console.error("Tham số không hợp lệ. Dùng --help để xem cách chạy.");
  process.exit(2);
}
if (args.includes("--help")) {
  console.log("node --env-file=.env.local scripts/check-setup.mjs [--online]");
  console.log("Mặc định chỉ kiểm tra biến. --online đọc schema Supabase và danh sách model Gemini.");
  console.log("Không in giá trị biến, không sửa dữ liệu, không gọi sinh nội dung AI.");
  process.exit(0);
}

let failures = 0;
const value = (name) => process.env[name]?.trim() || "";
function report(ok, label) {
  if (!ok) failures += 1;
  console.log(`${ok ? "OK" : "THIẾU/SAI"} ${label}`);
  return ok;
}
function required(name, validate = () => true) {
  const configured = value(name);
  const placeholder = /^(?:<.*>|your[_-].*|replace[_-].*|changeme)$/i.test(configured);
  return report(Boolean(configured) && !placeholder && validate(configured), name);
}
function isOrigin(input, allowLocal = false) {
  try {
    const url = new URL(input);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return (
      !url.username && !url.password && !url.search && !url.hash &&
      url.pathname === "/" &&
      (url.protocol === "https:" || (allowLocal && local && url.protocol === "http:"))
    );
  } catch {
    return false;
  }
}

console.log("Kiểm tra cấu hình UniFlow (không hiển thị giá trị biến)");
const appReady = required("APP_URL", (input) => isOrigin(input, true));
required("SESSION_SECRET", (input) => Buffer.byteLength(input) >= 32);
const supabaseUrlReady = required("SUPABASE_URL", (input) => isOrigin(input));
const supabaseKeyReady = required("SUPABASE_SERVICE_ROLE_KEY");
const geminiReady = required("GEMINI_API_KEY");
required("GOOGLE_CLIENT_ID", (input) => input.endsWith(".apps.googleusercontent.com"));
required("GOOGLE_CLIENT_SECRET");
required("TOKEN_ENCRYPTION_KEY", (input) => /^[a-f0-9]{64}$/i.test(input));
required("CRON_SECRET", (input) => Buffer.byteLength(input) >= 32);

// The app derives the callback from APP_URL when GOOGLE_REDIRECT_URI is empty.
if (appReady) {
  const expected = `${value("APP_URL").replace(/\/+$/, "")}/api/auth/gmail/callback`;
  report(!value("GOOGLE_REDIRECT_URI") || value("GOOGLE_REDIRECT_URI") === expected,
    "GOOGLE_REDIRECT_URI khớp APP_URL (hoặc để trống để app tự suy ra)");
}
if (value("DEMO_AI_LIMIT")) {
  report(/^\d+$/.test(value("DEMO_AI_LIMIT")) && Number(value("DEMO_AI_LIMIT")) > 0,
    "DEMO_AI_LIMIT là số nguyên dương");
}
const vapidNames = ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"];
if (vapidNames.some((name) => value(name))) {
  for (const name of vapidNames) required(name);
  try {
    const subject = new URL(value("VAPID_SUBJECT"));
    report(["mailto:", "https:"].includes(subject.protocol), "VAPID_SUBJECT dùng mailto: hoặc https:");
  } catch {
    report(false, "VAPID_SUBJECT phải là địa chỉ mailto: hoặc URL HTTPS");
  }
} else {
  console.log("LƯU Ý: Chưa có bộ biến VAPID; push chưa sẵn sàng cho demo.");
}

if (args.includes("--online")) {
  if (supabaseUrlReady && supabaseKeyReady) {
    try {
      const client = createClient(value("SUPABASE_URL"), value("SUPABASE_SERVICE_ROLE_KEY"), {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.from("app_meta").select("value")
        .eq("key", "schema_version").maybeSingle().abortSignal(AbortSignal.timeout(15_000));
      const schema = data?.value;
      report(!error && ["0001", "0002"].includes(schema), "Supabase đọc được schema đã biết");
      if (!error && schema === "0001") {
        console.log("LƯU Ý: Chưa thấy schema 0002; cần cấu hình cron sau khi có URL Vercel.");
      }
    } catch {
      report(false, "Supabase: không kết nối được trong 15 giây");
    }
  }
  if (geminiReady) {
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", {
        headers: { "x-goog-api-key": value("GEMINI_API_KEY") },
        signal: AbortSignal.timeout(15_000),
      });
      report(response.ok, `Gemini chấp nhận key (HTTP ${response.status})`);
      if (response.ok && value("GEMINI_MODEL")) {
        const body = await response.json();
        const modelName = `models/${value("GEMINI_MODEL").replace(/^models\//, "")}`;
        const found = body.models?.some((model) => model.name === modelName &&
          model.supportedGenerationMethods?.includes("generateContent"));
        if (found || !body.nextPageToken) {
          report(Boolean(found), "GEMINI_MODEL có trong danh sách model sinh nội dung");
        } else {
          console.log("LƯU Ý: Danh sách model còn trang sau; chưa xác minh GEMINI_MODEL.");
        }
      }
    } catch {
      report(false, "Gemini: không đọc được danh sách model");
    }
  }
  console.log("LƯU Ý: Kiểm tra này không xác nhận gói miễn phí, quota, test users, OAuth hay deploy Vercel.");
}
console.log(failures ? `Còn ${failures} kiểm tra chưa đạt. Xem docs/SETUP.md.` :
  "Các kiểm tra đã chạy đều đạt. Tiếp tục diễn tập theo docs/DEMO.md.");
process.exitCode = failures ? 1 : 0;
