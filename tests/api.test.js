import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:https";
import { readFileSync, existsSync } from "node:fs";
import { fixture, sample, from32 } from "./fixture.js";
import { totp } from "../server/security.js";
import {
  createVault,
  encryptItem,
  decryptItem,
  unlock,
} from "../web/crypto.js";

let app;
before(async () => {
  app = await fixture(18446);
});
after(() => app.close());
const now = () => Math.floor(Date.now() / 30000);
async function client() {
  const cookies = {};
  let scope = "",
    csrf = "";
  function send(
    path,
    body,
    expected = 200,
    method = body === undefined ? "GET" : "POST",
    extra = {},
  ) {
    return new Promise((resolve, reject) => {
      const req = request(
        app.origin + "/api" + path,
        {
          method,
          family: 4,
          ca: app.cert,
          headers: {
            Origin: app.origin,
            "Content-Length": Buffer.byteLength(JSON.stringify(body) ?? ""),
            "X-KeyVault": "1",
            "Content-Type": "application/json",
            "X-CSRF-Token": csrf,
            "X-Session-Id": scope,
            Cookie: Object.entries(cookies)
              .map(([k, v]) => k + "=" + v)
              .join("; "),
            ...extra,
          },
        },
        (res) => {
          let raw = "";
          res.on("data", (c) => (raw += c));
          res.on("end", () => {
            try {
              assert.equal(res.socket?.getProtocol?.() ?? "TLSv1.3", "TLSv1.3");
              assert.equal(
                res.headers["access-control-allow-origin"],
                undefined,
              );
              assert.match(
                res.headers["content-security-policy"],
                /default-src 'none'/,
              );
              assert.equal(res.headers["cache-control"], "no-store");
              for (const cookie of res.headers["set-cookie"] || []) {
                assert.ok(
                  cookie.startsWith("__Host-") &&
                    cookie.includes("Secure; HttpOnly; SameSite=Strict"),
                );
                const [k, v] = cookie.split(";")[0].split("=");
                if (v) cookies[k] = v;
                else delete cookies[k];
              }
              const data = JSON.parse(raw);
              assert.equal(
                res.statusCode,
                expected,
                path + " " + (data.error || ""),
              );
              if (expected !== 200)
                assert.deepEqual(Object.keys(data), ["error"]);
              if (data.sessionId) scope = data.sessionId;
              resolve(data);
            } catch (err) {
              reject(err);
            }
          });
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify(body));
    });
  }
  csrf = (await send("/csrf")).csrf;
  return { send, cookies };
}
async function enroll(c) {
  const secret = (await c.send("/2fa/setup", {})).secret;
  const seed = from32(secret),
    otp = totp(seed, now() - 1);
  const { codes } = await c.send("/2fa/verify", { otp });
  assert.equal(codes.length, 10);
  const user = await c.send("/auth/me");
  return { user, seed, otp, codes, secret };
}
async function register() {
  const c = await client(),
    email = crypto.randomUUID() + "@example.com",
    master = sample(),
    password = sample();
  const { key, ...wrap } = await createVault(email, master);
  const start = await c.send("/auth/register", { email, password, ...wrap });
  assert.equal(start.next, "setup");
  await c.send("/vault", undefined, 401);
  return { ...c, email, master, password, key, ...(await enroll(c)) };
}
test("Origin, CSRF, content type, schema and request size", async () => {
  const { send } = await client();
  await send("/auth/login", {}, 403, "POST", {
    Origin: "https://outside.example",
  });
  await send("/auth/login", {}, 403, "POST", { "X-CSRF-Token": "missing" });
  await send("/auth/login", {}, 415, "POST", { "Content-Type": "text/plain" });
  await send("/auth/login", { email: "not an email", password: sample() }, 400);
  await send("/auth/register", { master: sample() }, 400);
  await send("/auth/login", { email: "x".repeat(25000) }, 413);
});
test("Password alone cannot issue a session. OTP replay and spent refresh revoke access", async () => {
  const a = await register(),
    b = await client();
  await b.send("/auth/login", { email: a.email, password: sample() }, 401);
  assert.equal(
    (await b.send("/auth/login", { email: a.email, password: a.password }))
      .next,
    "verify",
  );
  await b.send("/auth/me", undefined, 401);
  await b.send("/2fa/setup", {}, 403);
  await b.send("/2fa/verify", { otp: a.otp }, 401);
  const ch = b.cookies["__Host-challenge"];
  await b.send("/2fa/verify", { otp: totp(a.seed, now()) });
  await b.send("/2fa/verify", { otp: totp(a.seed, now() + 1) }, 401, "POST", {
    Cookie:
      "__Host-challenge=" + ch + "; __Host-csrf=" + b.cookies["__Host-csrf"],
  });
  await b.send("/auth/me");
  assert.equal((await b.send("/sessions")).length, 2);
  const old = { ...b.cookies };
  await b.send("/auth/refresh", {});
  assert.ok(old["__Host-refresh"] !== b.cookies["__Host-refresh"]);
  await b.send("/auth/me", undefined, 401, "GET", {
    Cookie: "__Host-access=" + old["__Host-access"],
  });
  await b.send("/auth/refresh", {}, 401, "POST", {
    Cookie:
      "__Host-refresh=" +
      old["__Host-refresh"] +
      "; __Host-csrf=" +
      old["__Host-csrf"],
  });
  await b.send("/auth/me", undefined, 401);
  await b.send("/auth/refresh", {}, 401);
  assert.ok(
    (await a.send("/audit-logs")).some((r) => r.event === "refresh_replay"),
  );
  await a.send("/auth/logout", {});
  await a.send("/auth/refresh", {}, 401);
});
test("Ciphertext CRUD, owner isolation, stale updates and atomic key rotation", async () => {
  const a = await register(),
    b = await register();
  const data = {
    id: crypto.randomUUID(),
    revision: 1,
    name: sample(),
    password: sample(),
    notes: "Dữ liệu thử",
  };
  const path = "/vault/" + data.id;
  const item = await encryptItem(a.user, a.key, data);
  await a.send("/vault", { ...item, extra: true }, 400);
  await a.send("/vault", item, 401, "POST", {
    "X-Session-Id": b.user.sessionId,
  });
  await a.send("/vault", item);
  await b.send(path, undefined, 404);
  await b.send(path, { revision: 1, generation: 1 }, 409, "DELETE");
  assert.deepEqual(await decryptItem(a.user, a.key, await a.send(path)), data);
  const edited = { ...data, revision: 2, notes: "Đã cập nhật" };
  const next = await encryptItem(a.user, a.key, edited);
  await a.send(path, next, 200, "PUT");
  await a.send(path, next, 409, "PUT");
  await a.send(path, { revision: 1, generation: 1 }, 409, "DELETE");
  const fresh = sample(),
    { key, ...wrap } = await createVault(a.email, fresh, 2);
  const after = { ...edited, revision: 3 };
  const rotated = await encryptItem({ ...a.user, generation: 2 }, key, after);
  const proof = {
    generation: 2,
    otp: totp(a.seed, now()),
    password: a.password,
    ...wrap,
  };
  await a.send("/vault/rotate-key", { ...proof, items: [] }, 409);
  assert.deepEqual((await a.send(path)).box, next.box);
  const logs = JSON.stringify(await a.send("/audit-logs"));
  for (const file of [app.db, app.db + "-wal"]) {
    if (!existsSync(file)) continue;
    const bytes = readFileSync(file);
    for (const secret of [
      a.master,
      a.password,
      a.secret,
      a.seed,
      data.password,
      data.name,
      ...a.codes,
    ]) {
      assert.ok(
        !bytes.includes(secret) && !logs.includes(secret),
        "plaintext in DB or audit",
      );
    }
  }
  await a.send("/vault/rotate-key", { ...proof, items: [rotated] });
  await a.send("/auth/me", undefined, 401);
  await a.send("/auth/refresh", {}, 401);
  await a.send("/auth/login", { email: a.email, password: a.password });
  await a.send("/2fa/verify", { otp: totp(a.seed, now() + 1) });
  const user = await a.send("/auth/me");
  await assert.rejects(unlock(user, a.master));
  assert.deepEqual(
    await decryptItem(user, await unlock(user, fresh), await a.send(path)),
    after,
  );
  await a.send(path, { revision: 3, generation: 2 }, 200, "DELETE");
  await a.send(path, undefined, 404);
});
test("Recovery codes are single-use and a new app must be enrolled", async () => {
  const a = await register(),
    b = await client(),
    c = await client();
  const login = { email: a.email, password: a.password },
    recovery = a.codes[0];
  await b.send("/auth/login", login);
  assert.equal((await b.send("/2fa/verify", { recovery })).next, "setup");
  await b.send("/auth/me", undefined, 401);
  await a.send("/auth/me", undefined, 401);
  await c.send("/auth/login", login);
  await c.send("/2fa/verify", { recovery }, 401);
  const fresh = await enroll(b);
  assert.ok(!fresh.seed.equals(a.seed));
  await c.send("/2fa/verify", { recovery: a.codes[1] }, 401);
  const replacement = await b.send("/2fa/codes", {
    password: a.password,
    otp: totp(fresh.seed, now()),
  });
  assert.equal(replacement.codes.length, 10);
  await c.send("/auth/login", login);
  await c.send("/2fa/verify", { recovery: fresh.codes[0] }, 401);
});
test("Password reset requires both factors, preserves the vault, invalidates pending logins and sessions", async () => {
  const a = await register(),
    b = await client(),
    newPassword = sample();
  await b.send("/auth/login", { email: a.email, password: a.password });
  const data = { email: a.email, newPassword, recovery: a.codes[0] };
  await b.send("/auth/reset", { ...data, otp: a.otp }, 401);
  await b.send("/auth/reset", { ...data, otp: totp(a.seed, now()) });
  await a.send("/auth/refresh", {}, 401);
  await b.send("/2fa/verify", { otp: totp(a.seed, now() + 1) }, 401);
  await b.send("/auth/login", { email: a.email, password: a.password }, 401);
  await b.send("/auth/login", { email: a.email, password: newPassword });
  await b.send("/2fa/verify", { otp: totp(a.seed, now() + 1) });
  const profile = await b.send("/auth/me");
  assert.equal(profile.remaining, 9);
  assert.ok(await unlock(profile, a.master));
});
test("Account password change revokes cookies, including tokens held by another client", async () => {
  const a = await register(),
    b = await client();
  await b.send("/auth/login", { email: a.email, password: a.password });
  await b.send("/2fa/verify", { otp: totp(a.seed, now()) });
  await a.send("/auth/password", {
    password: a.password,
    otp: totp(a.seed, now() + 1),
    newPassword: sample(),
  });
  for (const c of [a, b]) {
    await c.send("/auth/me", undefined, 401);
    await c.send("/auth/refresh", {}, 401);
  }
});
test("Repeated invalid factors are rate limited", async () => {
  const a = await register(),
    b = await client();
  await b.send("/auth/login", { email: a.email, password: a.password });
  for (let i = 0; i < 5; i++) await b.send("/2fa/verify", { otp: a.otp }, 401);
  await b.send("/2fa/verify", { otp: a.otp }, 429);
});

test("Encrypted snapshot restores ciphertext but never sessions or spent recovery codes", async () => {
  const { snapshot } = await import("../server/snapshot.js");
  const { DatabaseSync } = await import("node:sqlite");
  const { randomBytes } = await import("node:crypto");
  const a = await register();
  const data = { id: crypto.randomUUID(), revision: 1, password: sample() };
  await a.send("/vault", await encryptItem(a.user, a.key, data));
  const file = app.db + ".encrypted",
    restored = app.db + ".restored",
    key = randomBytes(32);
  await snapshot("save", app.db, file, key);
  await assert.rejects(snapshot("restore", file, restored, randomBytes(32)));
  assert.ok(!existsSync(restored));
  await snapshot("restore", file, restored, key);
  await assert.rejects(snapshot("restore", file, restored, key));
  const db = new DatabaseSync(restored, { readOnly: true });
  try {
    for (const t of [
      "sessions",
      "recovery_codes",
      "challenges",
      "spent_refresh",
    ])
      assert.equal(db.prepare("SELECT count(*) n FROM " + t).get().n, 0);
    const row = db
      .prepare("SELECT id,box,revision FROM vault_items WHERE id=?")
      .get(data.id);
    const user = db
      .prepare(
        "SELECT email,generation,kdf_salt AS salt,wrapped FROM users WHERE email=?",
      )
      .get(a.email);
    user.wrapped = JSON.parse(user.wrapped);
    assert.deepEqual(
      await decryptItem(user, await unlock(user, a.master), {
        ...row,
        box: JSON.parse(row.box),
      }),
      data,
    );
  } finally {
    db.close();
  }
});
