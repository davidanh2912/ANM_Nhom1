import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { api, explain } from "./api.js";
import { createVault, unlock } from "./crypto.js";
import { Brand, Secret, Otp, Recovery, Codes } from "./ui.jsx";

const titles = {
  register: "Tạo kho cá nhân",
  login: "Đăng nhập",
  setup: "Thiết lập xác thực 2FA",
  verify: "Xác thực hai lớp",
  recover: "Dùng mã dự phòng",
  reset: "Đặt lại mật khẩu",
  unlock: "Mở khóa kho",
  codes: "Mã dự phòng",
  locked: "Kho mẫu đã khóa",
};
export function Auth({ initial, user: start, enter, demo }) {
  const [phase, set] = useState(initial),
    [email, identity] = useState(start?.email || ""),
    [user, profile] = useState(start);
  const [qr, show] = useState(null),
    [codes, save] = useState(null),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!["setup", "verify", "recover", "codes"].includes(phase)) return;
    const timer = setTimeout(() => {
      show(null);
      save(null);
      location.reload();
    }, 300000);
    return () => clearTimeout(timer);
  }, [phase]);
  const go = (stage) => {
    if (stage === "login") {
      show(null);
      save(null);
    }
    warn("");
    set(stage);
  };
  async function login() {
    wait(true);
    try {
      await api("/auth/logout", {});
      localStorage.setItem("session-change", crypto.randomUUID());
      go("login");
    } catch (err) {
      warn(explain(err));
    } finally {
      wait(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const password = form.get("password"),
      master = form.get("master"),
      otp = form.get("otp"),
      recovery = form.get("recovery");
    const account = email.toLowerCase().trim();
    wait(true);
    warn("");
    try {
      let res;
      if (phase === "register") {
        if (master === password)
          return warn("Chọn hai mật khẩu khác nhau để bảo vệ kho.");
        if (master !== form.get("confirm"))
          return warn("Hai lần nhập mật khẩu chính chưa khớp.");
        const { salt, wrapped } = await createVault(account, master);
        res = await api("/auth/register", {
          email: account,
          password,
          salt,
          wrapped,
        });
      } else if (phase === "login")
        res = await api("/auth/login", { email: account, password });
      else if (phase === "reset") {
        await api("/auth/reset", {
          email: account,
          otp,
          recovery,
          newPassword: password,
        });
        go("login");
        return;
      } else if (phase === "unlock") {
        let key;
        try {
          key = await unlock(user, master);
        } catch {
          return warn("Mật khẩu chính chưa đúng hoặc khóa kho đã bị thay đổi.");
        }
        return await enter(user, key);
      } else if (phase === "locked") {
        return demo();
      } else res = await api("/2fa/verify", recovery ? { recovery } : { otp });
      if (res.next === "setup") {
        const { secret } = await api("/2fa/setup", {});
        const uri =
          "otpauth://totp/KeyVault:" +
          encodeURIComponent(account) +
          "?secret=" +
          secret +
          "&issuer=KeyVault&algorithm=SHA1&digits=6&period=30";
        const data = await QRCode.toDataURL(uri, { margin: 2, width: 192 });
        show({ data, secret });
        go("setup");
      } else if (res.next === "verify") go("verify");
      else {
        show(null);
        localStorage.setItem("member", "1");
        localStorage.setItem("session-change", crypto.randomUUID());
        if (res.codes) {
          save(res.codes);
          go("codes");
        } else {
          profile(await api("/auth/me"));
          go("unlock");
        }
      }
    } catch (err) {
      if (err.message === "CHALLENGE_EXPIRED") go("login");
      warn(explain(err));
    } finally {
      wait(false);
    }
  }
  async function finish() {
    try {
      profile(await api("/auth/me"));
      save(null);
      go("unlock");
    } catch (err) {
      warn(explain(err));
    }
  }
  return (
    <main className="auth">
      <section className={"auth-card " + (phase === "codes" ? "wide" : "")}>
        <Brand />
        <h1>{titles[phase]}</h1>
        {phase === "codes" ? (
          <Codes codes={codes} done={finish} />
        ) : (
          <form className="stack" key={phase} onSubmit={submit}>
            {["login", "register", "reset"].includes(phase) && (
              <>
                <label>
                  Email
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => identity(e.target.value)}
                    maxLength={254}
                    placeholder="ban@example.com"
                  />
                </label>
                <Secret
                  name="password"
                  label={
                    phase === "reset"
                      ? "Mật khẩu đăng nhập mới"
                      : "Mật khẩu đăng nhập"
                  }
                  autoComplete={
                    phase === "login" ? "current-password" : "new-password"
                  }
                  placeholder="Tối thiểu 15 ký tự"
                />
              </>
            )}
            {phase === "register" && (
              <>
                <Secret
                  name="master"
                  label="Mật khẩu chính"
                  placeholder="Khác mật khẩu đăng nhập, từ 15 ký tự"
                />
                <Secret name="confirm" label="Nhập lại mật khẩu chính" />
                <p className="hint">
                  Chỉ thiết bị của bạn dùng mật khẩu chính để mở kho. Nếu quên,
                  bạn sẽ mất quyền truy cập dữ liệu. Bước tiếp theo cần ứng dụng
                  Authenticator.
                </p>
              </>
            )}
            {phase === "setup" && (
              <>
                <p>
                  Quét bằng Google Authenticator hoặc ứng dụng TOTP tương thích.
                  Bạn cũng có thể nhập khóa bên dưới.
                </p>
                <img className="qr" alt="Mã QR xác thực" src={qr.data} />
                <code className="seed">{qr.secret}</code>
                <Otp />
              </>
            )}
            {phase === "verify" && (
              <>
                <p>
                  Nhập mã hiện tại từ ứng dụng Authenticator cho {email}. Nếu mã
                  đã dùng, hãy chờ mã mới.
                </p>
                <Otp />
                <button
                  type="button"
                  className="link"
                  onClick={() => go("recover")}
                >
                  Mất điện thoại? Dùng mã dự phòng
                </button>
              </>
            )}
            {phase === "recover" && (
              <>
                <p>
                  Sau khi dùng mã này, bạn cần liên kết lại ứng dụng xác thực.
                  Các phiên đang mở sẽ bị thu hồi.
                </p>
                <Recovery />
              </>
            )}
            {phase === "reset" && (
              <>
                <Otp />
                <Recovery />
                <p>
                  Thao tác này thu hồi mọi phiên. Mật khẩu chính của kho vẫn giữ
                  nguyên.
                </p>
              </>
            )}
            {phase === "unlock" && (
              <>
                <p>{user.email}</p>
                <Secret
                  label="Mật khẩu chính"
                  name="master"
                  placeholder="Chỉ xử lý trên thiết bị này"
                />
              </>
            )}
            {phase === "locked" && (
              <p>
                Kho dùng thử chỉ chứa dữ liệu mẫu. Mở lại sẽ tạo một bộ dữ liệu
                mới.
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? "Đang xử lý…"
                : {
                    login: "Đăng nhập",
                    register: "Tiếp tục",
                    unlock: "Mở kho",
                    locked: "Mở kho mẫu",
                    reset: "Đặt lại mật khẩu",
                  }[phase] || "Xác nhận"}
              {phase === "unlock" ? <LockKeyhole /> : <ArrowRight />}
            </button>
          </form>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!busy && phase !== "codes" && (
          <div className="auth-links">
            {phase === "login" ? (
              <>
                <button className="link" onClick={() => go("register")}>
                  Tạo tài khoản
                </button>
                <button className="link" onClick={() => go("reset")}>
                  Quên mật khẩu?
                </button>
              </>
            ) : (
              <button className="link" onClick={login}>
                {phase === "unlock" ? "Đăng xuất" : "Về đăng nhập"}
              </button>
            )}
            {["login", "register", "reset"].includes(phase) && (
              <button className="link muted" onClick={demo}>
                Khám phá kho mẫu
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
