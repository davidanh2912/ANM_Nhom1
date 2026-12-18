import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Eye,
  EyeOff,
  Copy,
  RefreshCw,
  Check,
  ShieldCheck,
} from "lucide-react";
import { generate } from "./crypto.js";
import { strength, strengths } from "./model.js";

export function IconButton({ label, children, className = "", ...rest }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={"icon " + className}
      {...rest}
    >
      {children}
    </button>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/logo.svg" alt="" />
      KeyVault
    </div>
  );
}
export function Dialog({ title, children, close, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close?.();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close?.();
      }}
    >
      <div className="dialog-inner">
        <header>
          <h2>{title}</h2>
          {close && (
            <IconButton label="Đóng" onClick={close}>
              <X />
            </IconButton>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Secret({
  label,
  autoComplete = "off",
  minLength = 15,
  children,
  ...props
}) {
  const [show, set] = useState(false);
  useEffect(() => {
    if (show) {
      const t = setTimeout(() => set(false), 15000);
      return () => clearTimeout(t);
    }
  }, [show]);
  return (
    <div className="field">
      <label>
        {label}
        <input
          type={show ? "text" : "password"}
          required
          minLength={minLength}
          maxLength={256}
          autoComplete={autoComplete}
          autoCapitalize="off"
          spellCheck="false"
          {...props}
        />
      </label>
      <span className="field-end">
        {children}
        <IconButton
          label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          onClick={() => set(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </IconButton>
      </span>
    </div>
  );
}
export function Otp() {
  return (
    <label>
      Mã xác thực 6 chữ số
      <input
        name="otp"
        className="otp"
        autoComplete="one-time-code"
        placeholder="000000"
        required
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={6}
      />
    </label>
  );
}
export function Recovery() {
  return (
    <label>
      Mã dự phòng
      <input
        name="recovery"
        autoComplete="off"
        placeholder="6 nhóm, mỗi nhóm 4 ký tự"
        required
        maxLength={29}
        minLength={24}
      />
    </label>
  );
}
export function Codes({ codes, done }) {
  return (
    <div className="stack">
      <p>
        Mỗi mã chỉ dùng một lần khi mất điện thoại. Hãy lưu bộ mã này ở nơi an
        toàn, tách biệt với kho. Bạn sẽ không thể xem lại.
      </p>
      <div className="codes">
        {codes.map((c) => (
          <code key={c}>{c}</code>
        ))}
      </div>
      <button className="primary" onClick={done}>
        <Check /> Tôi đã lưu mã dự phòng
      </button>
    </div>
  );
}
export function Strength({ password }) {
  const n = strength(password);
  return (
    <span className={"strength s" + n}>
      <span className="bars">
        <i />
        <i />
        <i />
        <i />
      </span>
      {strengths[n]}
    </span>
  );
}
export function Generator({ apply, copy }) {
  const [length, size] = useState(20),
    [digits, nums] = useState(true),
    [special, symbols] = useState(true);
  const [value, set] = useState(() => generate());
  function change(n, d, s) {
    size(n);
    nums(d);
    symbols(s);
    set(generate(n, d, s));
  }
  return (
    <div className="stack">
      <div className="generated">
        <code>{value}</code>
        <IconButton
          label="Tạo lại"
          onClick={() => change(length, digits, special)}
        >
          <RefreshCw />
        </IconButton>
      </div>
      <Strength password={value} />
      <label>
        Độ dài · {length} ký tự
        <input
          type="range"
          min="12"
          max="48"
          value={length}
          onChange={(e) => change(+e.target.value, digits, special)}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={digits}
          onChange={() => change(length, !digits, special)}
        />
        Bao gồm chữ số
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={special}
          onChange={() => change(length, digits, !special)}
        />
        Bao gồm ký tự đặc biệt
      </label>
      <button
        className="primary"
        onClick={() => (apply ? apply(value) : copy(value))}
      >
        {apply ? (
          <>
            <Check /> Dùng mật khẩu này
          </>
        ) : (
          <>
            <Copy /> Sao chép mật khẩu
          </>
        )}
      </button>
    </div>
  );
}
export function Menu({ name, btn, children, className = "" }) {
  const [open, toggle] = useState(false),
    ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = (e) => {
      if (!ref.current?.contains(e.target)) toggle(false);
    };
    const esc = (e) => {
      if (e.key === "Escape") toggle(false);
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} className={"menu " + className}>
      <button
        type="button"
        aria-label={name}
        title={name}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {btn}
      </button>
      {open && (
        <div
          className={
            "popover " +
            (ref.current.getBoundingClientRect().bottom > innerHeight - 255
              ? "above"
              : "")
          }
          onClick={() => toggle(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}
export function Notice({ value }) {
  return value ? (
    <div role="status" className="toast">
      <ShieldCheck />
      {value}
    </div>
  ) : null;
}
