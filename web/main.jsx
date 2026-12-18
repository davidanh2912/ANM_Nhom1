import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles.css";
import { Auth } from "./Auth.jsx";
import { Dashboard } from "./Dashboard.jsx";
import { api, bindSession } from "./api.js";
import { decryptItem } from "./crypto.js";
import { clearClipboard } from "./clipboard.js";
import { demoData } from "./model.js";
import { Brand } from "./ui.jsx";

function App() {
  const [phase, set] = useState("loading"),
    [account, profile] = useState(null),
    [vault, store] = useState(null);
  function demo() {
    store({ items: demoData() });
    set("vault");
  }
  function login(stage = "login") {
    bindSession(null);
    store(null);
    profile(null);
    set(stage);
  }
  function lock() {
    clearClipboard();
    if (vault?.user) {
      profile(vault.user);
      set("unlock");
    } else set("locked");
    store(null);
  }
  async function enter(user, key) {
    bindSession(user.sessionId);
    const result = await api("/vault");
    if (result.generation !== user.generation) throw new Error("STALE_VAULT");
    const items = await Promise.all(
      result.items.map((row) => decryptItem(user, key, row)),
    );
    store({ user, key, items });
    set("vault");
  }
  async function logout() {
    clearClipboard();
    login();
    try {
      await api("/auth/logout", {});
      localStorage.setItem("session-change", crypto.randomUUID());
    } catch {
      set("offline");
    }
  }
  useEffect(() => {
    const expired = () => login();
    const changed = (e) => {
      if (e.key === "session-change") location.reload();
    };
    window.addEventListener("storage", changed);
    window.addEventListener("expired", expired);
    if (!localStorage.getItem("member")) demo();
    else
      api("/auth/me")
        .then((user) => {
          profile(user);
          set("unlock");
        })
        .catch(() => login());
    return () => {
      window.removeEventListener("expired", expired);
      window.removeEventListener("storage", changed);
    };
  }, []);
  useEffect(() => {
    if (!vault) return;
    let id,
      deadline,
      disposed = false;
    const schedule = () => {
      clearTimeout(id);
      deadline = Date.now() + 300000;
      id = setTimeout(lock, 300000);
    };
    const check = () => {
      if (Date.now() >= deadline) lock();
      else schedule();
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    schedule();
    const monitor = vault.user
      ? setInterval(async () => {
          if (Date.now() >= deadline) {
            lock();
            return;
          }
          try {
            const current = await api("/auth/me");
            if (!disposed && current.sessionId !== vault.user.sessionId)
              login();
          } catch (e) {
            if (!disposed && e.message !== "SESSION_EXPIRED") lock();
          }
        }, 60000)
      : null;
    events.forEach((k) => window.addEventListener(k, check, true));
    window.addEventListener("pagehide", lock);
    window.addEventListener("focus", check);
    return () => {
      disposed = true;
      clearTimeout(id);
      clearInterval(monitor);
      events.forEach((k) => window.removeEventListener(k, check, true));
      window.removeEventListener("pagehide", lock);
      window.removeEventListener("focus", check);
    };
  }, [vault]);
  if (phase === "loading")
    return (
      <main className="auth">
        <Brand />
      </main>
    );
  if (phase === "offline")
    return (
      <main className="auth">
        <div className="auth-card stack">
          <p>
            Kho đã khóa trên thiết bị này. Chưa thể thu hồi phiên trên máy chủ.
          </p>
          <button className="primary" onClick={logout}>
            Thử đăng xuất lại
          </button>
        </div>
      </main>
    );
  if (vault)
    return (
      <Dashboard
        updateItems={(fn) =>
          store((prev) => (prev ? { ...prev, items: fn(prev.items) } : null))
        }
        vault={vault}
        lock={lock}
        login={login}
        logout={logout}
      />
    );
  return (
    <Auth
      key={phase}
      initial={phase}
      user={account}
      enter={enter}
      demo={demo}
    />
  );
}
createRoot(document.getElementById("root")).render(<App />);
