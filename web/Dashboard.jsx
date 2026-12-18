import React, { useEffect, useRef, useState } from "react";
import {
  KeyRound,
  ShieldCheck,
  Star,
  Trash2,
  History,
  Folder,
  Settings,
  Plus,
  Menu as Hamburger,
  LogIn,
  Search,
  LockKeyhole,
  ChevronDown,
  List,
  LayoutGrid,
  ArrowDownUp,
  SlidersHorizontal,
  Check,
  LogOut,
  WandSparkles,
  X,
} from "lucide-react";
import { api, explain } from "./api.js";
import { encryptItem } from "./crypto.js";
import { folders as defaults, strength, strengths } from "./model.js";
import { IconButton, Dialog, Brand, Generator, Menu, Notice } from "./ui.jsx";
import { Security } from "./Security.jsx";
import { Records, RecordDialog } from "./Records.jsx";
import { Health } from "./Health.jsx";
import { copyText } from "./clipboard.js";

const tools = [
  ["generator", WandSparkles, "Tạo mật khẩu"],
  ["factor", ShieldCheck, "Xác thực 2FA"],
  ["audit", History, "Nhật ký hoạt động"],
];
const sorts = ["Mới nhất", "Cũ nhất", "Tên A → Z", "Yếu trước"];
export function Dashboard({ vault, lock, login, logout, updateItems: set }) {
  const { user, key, items } = vault;
  const [page, switchPage] = useState("all"),
    [extra, addFolder] = useState([]);
  const [query, search] = useState(""),
    [level, filter] = useState(-1),
    [order, sort] = useState(0),
    [grid, layout] = useState(false);
  const [panel, show] = useState(""),
    [selected, select] = useState(null),
    [drawer, toggle] = useState(false);
  const [message, note] = useState(""),
    [busy, wait] = useState(false),
    [logs, log] = useState([]),
    [error, warn] = useState("");
  const input = useRef(null),
    timer = useRef();
  const active = items.filter((r) => !r.deleted),
    favorites = active.filter((r) => r.favorite);
  const folders = [
    ...new Set([
      ...defaults,
      ...extra,
      ...items.map((i) => i.folder).filter(Boolean),
    ]),
  ];
  const tabs = [
    ["all", KeyRound, "Kho mật khẩu", active.length],
    ["stars", Star, "Yêu thích", favorites.length],
    ["trash", Trash2, "Thùng rác"],
  ];
  const current = tabs.find((t) => t[0] === page);
  const name = user ? user.email.split("@")[0] : "Minh Anh";
  const initials = user ? name.slice(0, 2).toUpperCase() : "MA";
  const title = current ? current[2] : page.slice(2);
  const subset =
    page === "all"
      ? active
      : page === "stars"
        ? favorites
        : page === "trash"
          ? items.filter((i) => i.deleted)
          : active.filter((i) => i.folder === title);
  const visible = subset
    .filter(
      (i) =>
        (level === -1 || strength(i.password) === level) &&
        [i.name, i.username, i.url, i.folder].some((field) =>
          field?.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .sort(
      [
        (a, b) => b.updated - a.updated,
        (a, b) => a.updated - b.updated,
        (a, b) => a.name.localeCompare(b.name, "vi"),
        (a, b) => strength(a.password) - strength(b.password),
      ][order],
    );
  function notify(text) {
    clearTimeout(timer.current);
    note(text);
    timer.current = setTimeout(() => note(""), 3600);
  }
  const copy = (value) => copyText(value, notify);
  function open(view, item = null) {
    select(item);
    show(view);
    toggle(false);
    warn("");
  }
  const close = () => {
    if (!busy) open("");
  };
  function go(p) {
    switchPage(p);
    search("");
    filter(-1);
    toggle(false);
  }
  useEffect(() => {
    const handler = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog")
      ) {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape") toggle(false);
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      clearTimeout(timer.current);
    };
  }, []);
  async function save(data, purge = false) {
    if (busy) return;
    wait(true);
    const create = !data.id;
    const record = {
      ...data,
      id: data.id || crypto.randomUUID(),
      revision: (data.revision || 0) + 1,
      updated: Date.now(),
    };
    const method = purge ? "DELETE" : create ? "POST" : "PUT";
    try {
      if (user) {
        const body = purge
          ? { revision: data.revision, generation: user.generation }
          : await encryptItem(user, key, record);
        await api("/vault" + (create ? "" : "/" + record.id), body, method);
      } else
        log((prev) => [
          { event: "vault_" + method.toLowerCase(), time: Date.now() },
          ...prev,
        ]);
      set((prev) => [
        ...(purge ? [] : [record]),
        ...prev.filter((r) => r.id !== record.id),
      ]);
      open("");
      notify(
        purge
          ? "Đã xóa vĩnh viễn"
          : data.deleted
            ? "Đã chuyển vào thùng rác"
            : user
              ? "Đã lưu vào kho mã hóa"
              : "Đã cập nhật kho mẫu trong tab này",
      );
    } catch (err) {
      if (panel) warn(explain(err));
      else notify(explain(err));
    } finally {
      wait(false);
    }
  }
  function createFolder(e) {
    e.preventDefault();
    const text = e.currentTarget.elements.folder.value.trim();
    if (!text || folders.some((f) => f.toLowerCase() === text.toLowerCase()))
      return warn("Tên thư mục trống hoặc đã tồn tại.");
    addFolder([...extra, text]);
    go("f:" + text);
    close();
  }
  const signIn = () => login("login");
  return (
    <div className="app">
      {drawer && (
        <button
          aria-label="Đóng thanh bên"
          className="backdrop"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={drawer ? "open" : ""}>
        <Brand />
        <nav>
          {tabs.map(([id, Icon, text, count]) => (
            <button
              key={id}
              className={page === id ? "current" : ""}
              onClick={() => go(id)}
            >
              <Icon />
              {text}
              {count != null && <em>{count}</em>}
            </button>
          ))}
          <h3>
            Thư mục
            <IconButton label="Thêm thư mục" onClick={() => open("folder")}>
              <Plus />
            </IconButton>
          </h3>
          {folders.map((folder, i) => (
            <button
              key={folder}
              className={page === "f:" + folder ? "current" : ""}
              onClick={() => go("f:" + folder)}
            >
              <Folder className={"folder f" + (i % 5)} />
              <span>{folder}</span>
            </button>
          ))}
          <h3>Công cụ</h3>
          {tools.map(([id, Icon, text]) => (
            <button key={id} onClick={() => open(id)}>
              <Icon />
              {text}
            </button>
          ))}
        </nav>
        <div className="side-bottom">
          <button onClick={() => open("settings")}>
            <Settings />
            Cài đặt
          </button>
          <button onClick={user ? logout : signIn}>
            {user ? (
              <>
                <LogOut />
                Đăng xuất
              </>
            ) : (
              <>
                <LogIn />
                Đăng nhập
              </>
            )}
          </button>
        </div>
      </aside>
      <section className="main">
        <header className="topbar">
          <IconButton
            label="Mở thanh bên"
            className="mobile"
            onClick={() => toggle(true)}
          >
            <Hamburger />
          </IconButton>
          <div className="search">
            <Search />
            <input
              ref={input}
              type="search"
              aria-label="Tìm kiếm trong kho"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Tìm kiếm trong kho…"
            />
            {!query && <kbd>⌘ K</kbd>}
          </div>
          <button
            className="lock"
            title="Khóa kho"
            aria-label="Khóa kho"
            onClick={lock}
          >
            <LockKeyhole />
            <span>Khóa kho</span>
          </button>
          <div className="divider" />
          <Menu
            name="Tài khoản"
            className="profile"
            btn={
              <>
                <span className="avatar">{initials}</span>
                <span className="profile-name">
                  <b>{name}</b>
                  <small>{user ? "Kho cá nhân" : "Tài khoản mẫu"}</small>
                </span>
                <ChevronDown />
              </>
            }
          >
            <button onClick={() => open("settings")}>
              <Settings />
              Cài đặt
            </button>
            {user ? (
              <button onClick={logout}>
                <LogOut />
                Đăng xuất
              </button>
            ) : (
              <>
                <button onClick={signIn}>
                  <LogIn />
                  Đăng nhập
                </button>
                <button onClick={() => login("register")}>
                  <Plus />
                  Tạo tài khoản
                </button>
              </>
            )}
          </Menu>
        </header>
        <main className="content">
          <div className="title-row">
            <h1>{title}</h1>
            {page !== "trash" && (
              <button
                className="primary"
                onClick={() =>
                  open("edit", {
                    folder: current ? "" : title,
                    favorite: page === "stars",
                  })
                }
              >
                <Plus />
                Thêm mật khẩu
              </button>
            )}
          </div>
          {page === "all" && (
            <Health
              records={active}
              open={() => open("report")}
              report={panel === "report"}
              filter={(i) => {
                filter(i);
                close();
              }}
              close={close}
            />
          )}
          <div className="toolbar">
            <h2>
              {query
                ? "Kết quả tìm kiếm"
                : page === "all"
                  ? "Tất cả mật khẩu"
                  : "Danh sách"}
              <em>{visible.length}</em>
            </h2>
            <div className="controls">
              <Menu
                name="Bộ lọc"
                className={"selector " + (level !== -1 ? "applied" : "")}
                btn={
                  <>
                    <SlidersHorizontal />
                    <span>{level === -1 ? "Bộ lọc" : strengths[level]}</span>
                    <ChevronDown />
                  </>
                }
              >
                {["Tất cả độ mạnh", ...strengths].map((s, i) => (
                  <button key={s} onClick={() => filter(i - 1)}>
                    {s}
                    {i - 1 === level && <Check />}
                  </button>
                ))}
              </Menu>
              <Menu
                name="Sắp xếp"
                className="selector"
                btn={
                  <>
                    <ArrowDownUp />
                    <span>{sorts[order]}</span>
                    <ChevronDown />
                  </>
                }
              >
                {sorts.map((s, i) => (
                  <button key={s} onClick={() => sort(i)}>
                    {s}
                    {order === i && <Check />}
                  </button>
                ))}
              </Menu>
              <div className="toggle">
                <IconButton
                  label="Dạng danh sách"
                  className={grid ? "" : "selected"}
                  onClick={() => layout(false)}
                >
                  <List />
                </IconButton>
                <IconButton
                  label="Dạng lưới"
                  className={grid ? "selected" : ""}
                  onClick={() => layout(true)}
                >
                  <LayoutGrid />
                </IconButton>
              </div>
            </div>
          </div>
          {level !== -1 && (
            <button className="clear" onClick={() => filter(-1)}>
              {strengths[level]}
              <X />
            </button>
          )}
          <Records
            items={visible}
            search={query || level !== -1}
            grid={grid}
            copy={copy}
            edit={(r) => open("edit", r)}
            view={(r) => open("view", r)}
            remove={(r) => open("remove", r)}
            save={save}
          />
        </main>
      </section>
      {selected && (
        <RecordDialog
          mode={panel}
          record={selected}
          folders={folders}
          edit={(r) => open("edit", r)}
          save={save}
          close={busy ? null : close}
          copy={copy}
          demo={!user}
          busy={busy}
          notice={message}
          errorMessage={error}
        />
      )}
      {panel === "generator" && (
        <Dialog title="Tạo mật khẩu" close={close}>
          <Generator copy={copy} />
          {message && <p role="status">{message}</p>}
        </Dialog>
      )}
      {panel === "folder" && (
        <Dialog title="Thêm thư mục" close={close}>
          <form className="stack" onSubmit={createFolder}>
            <label>
              Tên thư mục
              <input name="folder" required maxLength={45} />
            </label>
            <p>
              Thư mục được lưu cùng mật khẩu đầu tiên trong đó. Thư mục trống
              chỉ tồn tại trong phiên này.
            </p>
            {error && <p className="error">{error}</p>}
            <button className="primary">Thêm thư mục</button>
          </form>
        </Dialog>
      )}
      {[
        "settings",
        "audit",
        "factor",
        "codes",
        "sessions",
        "password",
        "rotate",
      ].includes(panel) && (
        <Security
          key={panel}
          page={panel}
          change={open}
          user={user}
          items={items}
          logs={logs}
          login={login}
          logout={logout}
          close={close}
        />
      )}
      <Notice value={message} />
    </div>
  );
}
