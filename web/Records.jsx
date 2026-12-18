import React, { useEffect, useState } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  Star,
  Ellipsis,
  Pencil,
  Trash2,
  RotateCcw,
  WandSparkles,
  Check,
  KeyRound,
} from "lucide-react";
import {
  Dialog,
  Generator,
  IconButton,
  Menu,
  Secret,
  Strength,
} from "./ui.jsx";
import { Logo } from "./Logos.jsx";
import { relative } from "./model.js";

function Mask({ record, copy }) {
  const [visible, show] = useState(false),
    [copied, mark] = useState(false);
  useEffect(() => {
    if (visible) {
      const id = setTimeout(() => show(false), 15000);
      return () => clearTimeout(id);
    }
  }, [visible]);
  useEffect(() => {
    if (copied) {
      const id = setTimeout(() => mark(false), 1800);
      return () => clearTimeout(id);
    }
  }, [copied]);
  return (
    <div className="mask">
      <span className={visible ? "visible" : "dots"}>
        {visible ? record.password : "••••••••"}
      </span>
      <IconButton
        label={(visible ? "Ẩn" : "Hiện") + " mật khẩu " + record.name}
        onClick={() => show(!visible)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </IconButton>
      <IconButton
        label={"Sao chép mật khẩu " + record.name}
        onClick={async () => mark(await copy(record.password))}
      >
        {copied ? <Check /> : <Copy />}
      </IconButton>
    </div>
  );
}
function Identity({ record }) {
  return (
    <>
      <Logo record={record} />
      <span className="identity">
        <b>{record.name}</b>
        <small>{record.username}</small>
      </span>
    </>
  );
}
export function Records({
  items,
  grid,
  copy,
  edit,
  view,
  save,
  remove,
  search,
}) {
  if (!items.length)
    return (
      <div className="empty">
        <KeyRound />
        <h3>{search ? "Không tìm thấy mật khẩu" : "Chưa có mật khẩu"}</h3>
        <p>
          {search
            ? "Thử tìm với từ khóa khác hoặc xóa bộ lọc."
            : "Các mục được thêm vào đây sẽ xuất hiện trong danh sách."}
        </p>
      </div>
    );
  return (
    <div className={grid ? "records grid" : "records list"}>
      {!grid && (
        <div className="table-head row">
          <span>Tài khoản</span>
          <span>Mật khẩu</span>
          <span>Độ mạnh</span>
          <span>Cập nhật</span>
          <span />
        </div>
      )}
      {items.map((r) => (
        <article className="row" key={r.id + ":" + r.revision}>
          <button className="account" onClick={() => view(r)}>
            <Identity record={r} />
          </button>
          <Mask record={r} copy={copy} />
          <Strength password={r.password} />
          <span className="date">{relative(r.updated)}</span>
          <div className="actions">
            {r.deleted ? (
              <IconButton
                label="Khôi phục"
                onClick={() => save({ ...r, deleted: false })}
              >
                <RotateCcw />
              </IconButton>
            ) : (
              <IconButton
                className={r.favorite ? "favorite" : ""}
                label={(r.favorite ? "Bỏ yêu thích " : "Yêu thích ") + r.name}
                onClick={() => save({ ...r, favorite: !r.favorite })}
              >
                <Star />
              </IconButton>
            )}
            <Menu
              name={"Thao tác " + r.name}
              btn={<Ellipsis />}
              className="more"
            >
              <button onClick={() => view(r)}>
                <Eye /> Xem chi tiết
              </button>
              {!r.deleted && (
                <button onClick={() => edit(r)}>
                  <Pencil /> Chỉnh sửa
                </button>
              )}
              <button onClick={() => copy(r.username)}>
                <Copy /> Sao chép tài khoản
              </button>
              <button className="danger" onClick={() => remove(r)}>
                <Trash2 />
                {r.deleted ? "Xóa vĩnh viễn" : "Chuyển vào thùng rác"}
              </button>
            </Menu>
          </div>
        </article>
      ))}
    </div>
  );
}
export function RecordDialog({
  mode,
  record,
  folders,
  save,
  edit,
  close,
  copy,
  demo,
  busy,
  notice,
  errorMessage,
}) {
  const [generator, toggle] = useState(false),
    [password, set] = useState(record.password || "");
  const [error, warn] = useState("");
  const add = !record.id;
  if (mode === "remove")
    return (
      <Dialog
        title={record.deleted ? "Xóa vĩnh viễn?" : "Chuyển vào thùng rác?"}
        close={close}
      >
        <div className="stack">
          <p>
            {record.deleted
              ? "Bạn không thể khôi phục mục này sau khi xóa."
              : "Bạn có thể khôi phục mục này trong Thùng rác."}
          </p>
          <b>{record.name}</b>
          {errorMessage && <p className="error">{errorMessage}</p>}
          <button
            disabled={busy}
            className="primary red"
            onClick={() => save({ ...record, deleted: true }, record.deleted)}
          >
            {record.deleted ? "Xóa vĩnh viễn" : "Chuyển vào thùng rác"}
          </button>
        </div>
      </Dialog>
    );
  if (mode === "view")
    return (
      <Dialog title="Chi tiết mật khẩu" close={close}>
        <div className="stack">
          <div className="account">
            <Identity record={record} />
            <IconButton
              label="Sao chép tài khoản"
              onClick={() => copy(record.username)}
            >
              <Copy />
            </IconButton>
          </div>
          <div className="detail">
            <span>Mật khẩu</span>
            <Mask record={record} copy={copy} />
          </div>
          {notice && <p role="status">{notice}</p>}
          <Strength password={record.password} />
          <div className="detail">
            <span>Trang web</span>
            {record.url || "Chưa thêm"}
          </div>
          <div className="detail">
            <span>Thư mục</span>
            {record.folder || "Không có"}
          </div>
          {record.notes && (
            <div className="detail">
              <span>Ghi chú</span>
              {record.notes}
            </div>
          )}
          {!record.deleted && (
            <button className="primary" onClick={() => edit(record)}>
              <Pencil /> Chỉnh sửa
            </button>
          )}
        </div>
      </Dialog>
    );
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (!data.name.trim() || !data.username.trim())
      return warn("Vui lòng nhập tên và tài khoản.");
    if (data.url) {
      try {
        const url = new URL(data.url);
        if (url.protocol !== "https:" || url.username || url.password)
          throw new Error();
      } catch {
        return warn(
          "Vui lòng nhập địa chỉ HTTPS hợp lệ, không chứa thông tin đăng nhập.",
        );
      }
    }
    save({
      ...record,
      ...data,
      password,
      favorite: !!data.favorite,
      deleted: false,
    });
  }
  return (
    <Dialog title={add ? "Thêm mật khẩu" : "Chỉnh sửa mật khẩu"} close={close}>
      <form onSubmit={submit} className="stack" autoComplete="off">
        {demo && (
          <p className="hint">
            Kho mẫu chỉ lưu tạm thời. Vui lòng không nhập thông tin thật.
          </p>
        )}
        <label>
          Tên dịch vụ
          <input
            name="name"
            required
            defaultValue={record.name}
            maxLength={80}
            placeholder="Ví dụ: Google"
          />
        </label>
        <label>
          Trang web
          <input
            name="url"
            defaultValue={record.url}
            maxLength={512}
            placeholder="https://example.com"
            type="url"
          />
        </label>
        <label>
          Email hoặc tên đăng nhập
          <input
            name="username"
            maxLength={256}
            defaultValue={record.username}
            required
          />
        </label>
        <Secret
          label="Mật khẩu"
          className="has-wand"
          autoComplete="new-password"
          minLength={1}
          maxLength={512}
          value={password}
          onChange={(e) => set(e.target.value)}
        >
          <IconButton label="Tạo mật khẩu" onClick={() => toggle(true)}>
            <WandSparkles />
          </IconButton>
        </Secret>
        {password && <Strength password={password} />}
        <label>
          Thư mục
          <select name="folder" defaultValue={record.folder || ""}>
            <option value="">Không có thư mục</option>
            {folders.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Ghi chú
          <textarea
            rows={2}
            name="notes"
            maxLength={1800}
            defaultValue={record.notes}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            name="favorite"
            defaultChecked={record.favorite}
          />
          Thêm vào yêu thích
        </label>
        {(error || errorMessage) && (
          <p role="alert" className="error">
            {error || errorMessage}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Đang lưu…" : "Lưu mật khẩu"}
        </button>
      </form>
      {generator && (
        <Dialog title="Tạo mật khẩu" close={() => toggle(false)}>
          <Generator
            apply={(v) => {
              set(v);
              toggle(false);
            }}
          />
        </Dialog>
      )}
    </Dialog>
  );
}
