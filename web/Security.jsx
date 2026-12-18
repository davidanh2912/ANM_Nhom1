import React, { useEffect, useState } from "react";
import {
  ChevronRight,
  KeyRound,
  ShieldCheck,
  Monitor,
  LockKeyhole,
  History,
  RefreshCw,
  LogOut,
  Smartphone,
} from "lucide-react";
import { api, explain } from "./api.js";
import { createVault, encryptItem, unlock } from "./crypto.js";
import { Dialog, Codes, Otp, Secret } from "./ui.jsx";
import { events } from "./model.js";
const titles = {
  settings: "Cài đặt",
  factor: "Xác thực hai lớp",
  codes: "Đổi mã dự phòng",
  audit: "Nhật ký hoạt động",
  password: "Đổi mật khẩu đăng nhập",
  rotate: "Đổi mật khẩu chính và xoay khóa",
  sessions: "Phiên đăng nhập",
};
export function Security({
  page,
  change,
  close,
  user,
  items,
  login,
  logout,
  logs,
}) {
  const [error, warn] = useState(""),
    [busy, setBusy] = useState(false),
    [codes, save] = useState(null);
  const [rows, set] = useState(user ? null : logs);
  async function load() {
    try {
      set(await api(page === "sessions" ? "/sessions" : "/audit-logs"));
    } catch (err) {
      warn(explain(err));
    }
  }
  useEffect(() => {
    if (user && ["sessions", "audit"].includes(page)) load();
  }, [page]);
  const link = (key, icon) => (
    <button className="setting" onClick={() => change(key)}>
      {icon}
      {titles[key]}
      <ChevronRight />
    </button>
  );
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    warn("");
    try {
      const proof = { password: data.password, otp: data.otp };
      if (page === "codes") {
        save((await api("/2fa/codes", proof)).codes);
        return;
      }
      if (data.newPassword !== data.confirm)
        return warn("Hai lần nhập mật khẩu mới chưa khớp.");
      if (data.newPassword === data.password)
        return warn("Mật khẩu mới phải khác mật khẩu đăng nhập hiện tại.");
      if (page === "rotate") {
        if (data.master === data.newPassword)
          return warn("Hãy đặt mật khẩu chính mới.");
        try {
          await unlock(user, data.master);
        } catch {
          return warn("Mật khẩu chính chưa đúng.");
        }
        const generation = user.generation + 1;
        const { key, salt, wrapped } = await createVault(
          user.email,
          data.newPassword,
          generation,
        );
        const next = await Promise.all(
          items.map((record) =>
            encryptItem({ ...user, generation }, key, {
              ...record,
              revision: record.revision + 1,
            }),
          ),
        );
        await api("/vault/rotate-key", {
          ...proof,
          salt,
          wrapped,
          generation,
          items: next,
        });
      } else {
        let same = false;
        try {
          await unlock(user, data.newPassword);
          same = true;
        } catch {}
        if (same) return warn("Hãy chọn mật khẩu khác với mật khẩu chính.");
        await api("/auth/password", {
          ...proof,
          newPassword: data.newPassword,
        });
      }
      logout();
    } catch (err) {
      warn(explain(err));
    } finally {
      setBusy(false);
    }
  }
  const preview = !user && !["settings", "audit"].includes(page);
  return (
    <Dialog
      title={codes ? "Mã dự phòng mới" : titles[page]}
      wide={!!codes}
      close={busy || codes ? null : close}
    >
      {preview ? (
        <div className="stack">
          <p>
            Kho mẫu chỉ hoạt động trong bộ nhớ của tab. Đăng nhập hoặc tạo tài
            khoản để sử dụng kho mã hóa và xác thực bằng ứng dụng TOTP.
          </p>
          <button className="primary" onClick={() => login("login")}>
            Đăng nhập
          </button>
          <button className="outline" onClick={() => login("register")}>
            Tạo tài khoản
          </button>
        </div>
      ) : codes ? (
        <Codes codes={codes} done={close} />
      ) : page === "settings" ? (
        <div className="settings">
          <p>
            {user?.email || "Kho dùng thử · Mọi thay đổi sẽ mất khi tải lại."}
          </p>
          {link("factor", <ShieldCheck />)}
          {link("password", <KeyRound />)}
          {link("rotate", <RefreshCw />)}
          {link("sessions", <Monitor />)}
          {link("audit", <History />)}
          {user ? (
            <button className="setting danger" onClick={logout}>
              <LogOut /> Đăng xuất
            </button>
          ) : (
            <button className="primary" onClick={() => login("register")}>
              Tạo tài khoản
            </button>
          )}
        </div>
      ) : page === "factor" ? (
        <div className="stack">
          <div className="success">
            <Smartphone />
            Đã liên kết Authenticator
          </div>
          <p>
            Còn {user.remaining} mã dự phòng. Khi mất điện thoại, chọn “Dùng mã
            dự phòng” sau khi nhập mật khẩu đăng nhập để liên kết lại.
          </p>
          <button className="outline" onClick={() => change("codes")}>
            Đổi mã dự phòng
          </button>
        </div>
      ) : ["audit", "sessions"].includes(page) ? (
        <div className="stack">
          {page === "audit" && !user && <p>Nhật ký tạm thời của kho mẫu</p>}
          {!rows ? (
            <p>Đang tải…</p>
          ) : !rows.length ? (
            <p>Chưa có hoạt động nào.</p>
          ) : (
            rows.map((row, i) => (
              <div key={i} className="log">
                {row.device ? <Monitor /> : <History />}
                <div>
                  {row.device
                    ? row.device + (row.current ? " · Phiên này" : "")
                    : events[row.event]}
                  <small>
                    {new Date(row.time || row.created).toLocaleString("vi-VN")}
                  </small>
                </div>
              </div>
            ))
          )}
          {page === "sessions" && rows?.length > 1 && (
            <button
              className="outline"
              onClick={async () => {
                try {
                  await api("/sessions", {}, "DELETE");
                  await load();
                } catch (e) {
                  warn(explain(e));
                }
              }}
            >
              Đăng xuất các phiên khác
            </button>
          )}
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <p>
            {page === "codes"
              ? "Mọi mã dự phòng cũ sẽ hết hiệu lực."
              : page === "rotate"
                ? "Toàn bộ kho, kể cả thùng rác, sẽ được mã hóa lại trên thiết bị này. Mọi phiên sẽ bị thu hồi."
                : "Mọi phiên sẽ bị thu hồi. Mật khẩu chính không thay đổi."}
          </p>
          <Secret label="Mật khẩu đăng nhập hiện tại" name="password" />
          {page === "rotate" && (
            <Secret label="Mật khẩu chính hiện tại" name="master" />
          )}
          {page !== "codes" && (
            <>
              <Secret
                label={
                  page === "rotate"
                    ? "Mật khẩu chính mới"
                    : "Mật khẩu đăng nhập mới"
                }
                name="newPassword"
                placeholder="Tối thiểu 15 ký tự"
              />
              <Secret label="Nhập lại mật khẩu mới" name="confirm" />
            </>
          )}
          <Otp />
          <small>Hãy chờ mã mới nếu vừa dùng mã hiện tại.</small>
          <button className="primary" disabled={busy}>
            <LockKeyhole />
            {busy ? "Đang xử lý…" : "Xác nhận thay đổi"}
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
