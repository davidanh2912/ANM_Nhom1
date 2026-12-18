const messages = {
  AUTH_FAILED:
    "Thông tin xác thực không đúng hoặc mã đã dùng. Hãy kiểm tra và chờ mã mới.",
  INVALID_INPUT: "Dữ liệu chưa đúng định dạng. Hãy kiểm tra lại.",
  REGISTRATION_FAILED: "Không thể đăng ký với email này. Hãy thử đăng nhập.",
  CHALLENGE_EXPIRED: "Yêu cầu xác thực đã hết hạn. Hãy đăng nhập lại.",
  RATE_LIMIT: "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.",
  SESSION_CHANGED: "Phiên đã thay đổi. Hãy đăng nhập lại.",
  SESSION_EXPIRED: "Phiên đã hết hạn. Hãy đăng nhập lại.",
  BUSY: "Máy chủ đang bận. Hãy thử lại sau.",
  STALE_VAULT: "Kho đã thay đổi ở một phiên khác. Hãy tải lại trang và mở kho.",
  VAULT_FULL: "Kho đã có 200 mục. Hãy dọn thùng rác trước khi thêm.",
  CSRF: "Phiên bảo mật đã thay đổi. Hãy tải lại trang.",
  ITEM_SIZE: "Mục vượt giới hạn 12 KiB. Hãy rút ngắn ghi chú.",
};
export const explain = (e) =>
  messages[e.message] ||
  "Không thể hoàn tất thao tác. Kiểm tra kết nối và thử lại.";
let csrf, renewal, scope;
export function bindSession(id) {
  scope = id;
}
async function request(path, body, method) {
  const headers = { "X-KeyVault": "1" };
  if (scope) headers["X-Session-Id"] = scope;
  if (body !== undefined) {
    csrf ??= (await request("/csrf", undefined, "GET")).csrf;
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = csrf;
  }
  const response = await fetch("/api" + path, {
    method,
    headers,
    body: JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
export async function api(
  path,
  body,
  method = body === undefined ? "GET" : "POST",
) {
  try {
    return await request(path, body, method);
  } catch (e) {
    if (e.message === "SESSION_CHANGED")
      window.dispatchEvent(new Event("expired"));
    if (e.message !== "SESSION_EXPIRED") throw e;
    const refresh = async () => {
      try {
        await request("/auth/me", undefined, "GET");
      } catch (err) {
        if (err.message !== "SESSION_EXPIRED") throw err;
        await request("/auth/refresh", {}, "POST");
      }
    };
    renewal ??= (
      navigator.locks
        ? navigator.locks.request("keyvault-refresh", refresh)
        : refresh()
    ).finally(() => {
      renewal = null;
    });
    try {
      await renewal;
      return await request(path, body, method);
    } catch (err) {
      if (["SESSION_EXPIRED", "SESSION_CHANGED"].includes(err.message))
        window.dispatchEvent(new Event("expired"));
      throw err;
    }
  }
}
