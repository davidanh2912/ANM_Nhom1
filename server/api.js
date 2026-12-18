import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import {
  digest,
  token,
  hashPassword,
  seedBox,
  equal,
  base32,
  matchStep,
  makeCodes,
  recoveryDigest,
} from "./security.js";
import { schema, item } from "./validation.js";

const MINUTE = 60000,
  ACCESS = 5 * MINUTE,
  SESSION = 12 * 60 * MINUTE,
  CHALLENGE = 5 * MINUTE;
export class Fault extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}
function check(value, status = 401, code = "AUTH_FAILED") {
  if (!value) throw new Fault(status, code);
  return value;
}
function validate(schema, value) {
  const result = schema.safeParse(value);
  check(result.success, 400, "INVALID_INPUT");
  return result.data;
}
const conflict = (ok) => check(ok, 409, "STALE_VAULT");
const decodeItem = (row) => ({ ...row, box: JSON.parse(row.box) });
const dummySalt = token(16),
  dummyHash = token();
export function openService(filename, seedKey) {
  const db = new DatabaseSync(filename);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  const one = (q, ...params) => db.prepare(q).get(...params);
  const many = (q, ...params) => db.prepare(q).all(...params);
  const run = (q, ...params) => db.prepare(q).run(...params).changes;
  // No awaits inside a transaction. A failed comparison rolls back the entire operation.
  function atomic(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
  const seeds = seedBox(seedKey);
  const audit = (uid, event) =>
    run(
      "INSERT INTO audit_logs(user_id,event,time) VALUES(?,?,?)",
      uid,
      event,
      Date.now(),
    );
  function rate(key, max, minutes = 10) {
    const now = Date.now();
    const { attempts } = one(
      `INSERT INTO limits VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,
    expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING attempts`,
      digest(key),
      now + minutes * MINUTE,
      now,
      now,
    );
    check(attempts <= max, 429, "RATE_LIMIT");
  }
  function clean() {
    const time = Date.now();
    for (const table of ["sessions", "limits", "challenges"])
      run("DELETE FROM " + table + " WHERE expires<=?", time);
  }
  clean();
  const timer = setInterval(clean, MINUTE).unref();
  let hashing = 0;
  async function derive(pw, salt) {
    check(hashing < 4, 503, "BUSY");
    hashing++;
    try {
      return await hashPassword(pw, salt);
    } finally {
      hashing--;
    }
  }
  function revokeAll(uid) {
    run("DELETE FROM sessions WHERE user_id=?", uid);
    run("DELETE FROM challenges WHERE user_id=?", uid);
  }
  function issue(uid, ctx) {
    const a = token(),
      r = token(),
      now = Date.now();
    run(
      "INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?)",
      randomUUID(),
      uid,
      ctx.device,
      now,
      digest(a),
      now + ACCESS,
      digest(r),
      now + SESSION,
    );
    ctx.cookie("challenge", "", 0);
    ctx.cookie("access", a, ACCESS);
    ctx.cookie("refresh", r, SESSION);
    audit(uid, "login");
    return { authenticated: true };
  }
  function challenge(uid, kind, ctx) {
    const nonce = token();
    run(
      "INSERT INTO challenges VALUES(?,?,?,NULL,?)",
      digest(nonce),
      uid,
      kind,
      Date.now() + CHALLENGE,
    );
    ctx.cookie("challenge", nonce, CHALLENGE);
    return { next: kind === "login" ? "verify" : "setup" };
  }
  function replaceCodes(uid) {
    const codes = makeCodes();
    run("DELETE FROM recovery_codes WHERE user_id=?", uid);
    for (const code of codes)
      run(
        "INSERT INTO recovery_codes VALUES(?,?)",
        uid,
        recoveryDigest(uid, code),
      );
    audit(uid, "codes");
    return codes;
  }
  function consumeOTP(uid, otp) {
    const factor = check(
      one("SELECT * FROM two_factor_auth WHERE user_id=?", uid),
    );
    const step = matchStep(
      seeds.open(factor.secret, uid),
      otp,
      factor.last_step,
    );
    check(
      step !== null &&
        run(
          "UPDATE two_factor_auth SET last_step=? WHERE user_id=? AND last_step<?",
          step,
          uid,
          step,
        ),
    );
  }
  const consumeCode = (uid, code) =>
    check(
      run(
        "DELETE FROM recovery_codes WHERE user_id=? AND digest=?",
        uid,
        recoveryDigest(uid, code),
      ),
    );
  function renew(ctx) {
    const h = digest(ctx.cookies.refresh);
    const used = one(
      "SELECT s.id,s.user_id FROM spent_refresh t JOIN sessions s ON s.id=t.session_id WHERE t.digest=?",
      h,
    );
    if (used) {
      run("DELETE FROM sessions WHERE id=?", used.id);
      audit(used.user_id, "refresh_replay");
      throw new Fault(401, "SESSION_EXPIRED");
    }
    return atomic(() => {
      const row = check(
        one(
          "SELECT * FROM sessions WHERE refresh=? AND expires>?",
          h,
          Date.now(),
        ),
        401,
        "SESSION_EXPIRED",
      );
      const access = token(),
        refresh = token();
      run("INSERT INTO spent_refresh VALUES(?,?)", h, row.id);
      run(
        "UPDATE sessions SET access=?,access_until=?,refresh=? WHERE id=?",
        digest(access),
        Date.now() + ACCESS,
        digest(refresh),
        row.id,
      );
      ctx.cookie("access", access, ACCESS);
      ctx.cookie("refresh", refresh, row.expires - Date.now());
      return { authenticated: true };
    });
  }
  function changePassword(uid, hashed, event) {
    run(
      "UPDATE users SET salt=?,verifier=? WHERE id=?",
      hashed.salt,
      hashed.verifier,
      uid,
    );
    revokeAll(uid);
    audit(uid, event);
    return { authenticated: false };
  }
  async function route(ctx) {
    const { cookies, body, path, method } = ctx;
    const action = method + " " + path;
    const access = digest(cookies.access);
    const session = () =>
      check(
        one(
          "SELECT * FROM sessions WHERE access=? AND access_until>? AND expires>?",
          access,
          Date.now(),
          Date.now(),
        ),
        401,
        "SESSION_EXPIRED",
      );
    const account = (email) => one("SELECT * FROM users WHERE email=?", email);
    if (action === "POST /auth/register") {
      const data = validate(schema.register, body);
      rate("register:" + ctx.ip, 8, 60);
      const hash = await derive(data.password);
      return atomic(() => {
        check(!account(data.email), 409, "REGISTRATION_FAILED");
        const { id } = one(
          "INSERT INTO users(email,salt,verifier,kdf_salt,wrapped) VALUES(?,?,?,?,?) RETURNING id",
          data.email,
          hash.salt,
          hash.verifier,
          data.salt,
          JSON.stringify(data.wrapped),
        );
        audit(id, "register");
        return challenge(id, "enroll", ctx);
      });
    }
    if (action === "POST /auth/login") {
      const { email, password } = validate(schema.login, body);
      rate("login:" + email, 10);
      rate("login-ip:" + ctx.ip, 40);
      const user = account(email);
      const candidate = await derive(password, user?.salt ?? dummySalt);
      if (
        !equal(candidate.verifier, user?.verifier ?? dummyHash) ||
        !user ||
        account(email)?.verifier !== user.verifier
      ) {
        if (user) audit(user.id, "login_failed");
        throw new Fault(401, "AUTH_FAILED");
      }
      const enabled = one(
        "SELECT 1 FROM two_factor_auth WHERE user_id=?",
        user.id,
      );
      return challenge(user.id, enabled ? "login" : "enroll", ctx);
    }
    if (action === "POST /auth/reset") {
      const data = validate(schema.reset, body);
      rate("reset:" + ctx.ip, 8);
      rate("reset-user:" + data.email, 5);
      const hash = await derive(data.newPassword);
      return atomic(() => {
        const { id } = check(account(data.email));
        consumeCode(id, data.recovery);
        consumeOTP(id, data.otp);
        return changePassword(id, hash, "reset");
      });
    }
    if (action === "POST /2fa/setup" || action === "POST /2fa/verify") {
      const ch = check(
        one(
          "SELECT * FROM challenges WHERE digest=? AND expires>?",
          digest(cookies.challenge),
          Date.now(),
        ),
        401,
        "CHALLENGE_EXPIRED",
      );
      const uid = ch.user_id;
      if (path === "/2fa/setup") {
        validate(schema.empty, body);
        check(ch.kind !== "login", 403, "FORBIDDEN");
        const seed = ch.pending ? seeds.open(ch.pending, uid) : randomBytes(20);
        if (!ch.pending)
          run(
            "UPDATE challenges SET pending=? WHERE digest=?",
            seeds.seal(seed, uid),
            ch.digest,
          );
        return { secret: base32(seed) };
      }
      rate("factor:" + uid, 8, 5);
      rate("challenge:" + ch.digest, 5, 5);
      const proof = validate(schema.verify, body);
      try {
        return atomic(() => {
          check(run("DELETE FROM challenges WHERE digest=?", ch.digest));
          if (ch.kind === "login" && proof.recovery) {
            consumeCode(uid, proof.recovery);
            revokeAll(uid);
            audit(uid, "recovery");
            return challenge(uid, "recover", ctx);
          }
          check(proof.otp);
          if (ch.kind === "login") {
            consumeOTP(uid, proof.otp);
            return issue(uid, ctx);
          }
          check(ch.pending);
          const step = matchStep(seeds.open(ch.pending, uid), proof.otp, -1);
          check(step !== null);
          revokeAll(uid);
          run(
            "INSERT OR REPLACE INTO two_factor_auth VALUES(?,?,?)",
            uid,
            ch.pending,
            step,
          );
          audit(uid, "enroll");
          return { ...issue(uid, ctx), codes: replaceCodes(uid) };
        });
      } catch (err) {
        if (err instanceof Fault) audit(uid, "otp_failed");
        throw err;
      }
    }
    if (action === "POST /auth/refresh") {
      validate(schema.empty, body);
      rate("refresh:" + ctx.ip, 60, 1);
      return renew(ctx);
    }
    if (action === "POST /auth/logout") {
      validate(schema.empty, body);
      const refresh = digest(cookies.refresh);
      for (const s of many(
        "SELECT id,user_id FROM sessions WHERE access=? OR refresh=? OR id IN (SELECT session_id FROM spent_refresh WHERE digest=?)",
        access,
        refresh,
        refresh,
      )) {
        run("DELETE FROM sessions WHERE id=?", s.id);
        audit(s.user_id, "logout");
      }
      run("DELETE FROM challenges WHERE digest=?", digest(cookies.challenge));
      for (const key of ["challenge", "access", "refresh"])
        ctx.cookie(key, "", 0);
      return { authenticated: false };
    }
    const current = session();
    const uid = current.user_id;
    const user = one("SELECT * FROM users WHERE id=?", uid);
    if (action === "GET /auth/me")
      return {
        sessionId: current.id,
        email: user.email,
        salt: user.kdf_salt,
        wrapped: JSON.parse(user.wrapped),
        generation: user.generation,
        remaining: one(
          "SELECT count(*) n FROM recovery_codes WHERE user_id=?",
          uid,
        ).n,
      };
    check(ctx.scope === current.id, 401, "SESSION_CHANGED");
    if (action === "GET /sessions")
      return many(
        "SELECT id,device,created,expires FROM sessions WHERE user_id=? AND expires>? ORDER BY created DESC",
        uid,
        Date.now(),
      ).map((s) => ({ ...s, current: s.id === current.id }));
    if (action === "DELETE /sessions") {
      validate(schema.empty, body);
      run("DELETE FROM sessions WHERE user_id=? AND id<>?", uid, current.id);
      run("DELETE FROM challenges WHERE user_id=?", uid);
      audit(uid, "revoke");
      return { ok: true };
    }
    if (action === "GET /audit-logs")
      return many(
        "SELECT event,time FROM audit_logs WHERE user_id=? ORDER BY id DESC LIMIT 100",
        uid,
      );
    const list = () =>
      many("SELECT id,revision,box FROM vault_items WHERE user_id=?", uid);
    if (action === "GET /vault") {
      audit(uid, "vault_read");
      return { generation: user.generation, items: list().map(decodeItem) };
    }
    const id = path.match(/^\/vault\/([a-f0-9-]{36})$/)?.[1];
    if (id && method === "GET")
      return decodeItem(
        check(
          one(
            "SELECT id,revision,box FROM vault_items WHERE id=? AND user_id=?",
            id,
            uid,
          ),
          404,
          "NOT_FOUND",
        ),
      );
    if (
      action === "POST /vault" ||
      (id && ["DELETE", "PUT"].includes(method))
    ) {
      const data = validate(method === "DELETE" ? schema.remove : item, body);
      conflict(data.generation === user.generation);
      return atomic(() => {
        if (method === "POST") {
          check(list().length < 200, 409, "VAULT_FULL");
          conflict(
            data.revision === 1 &&
              run(
                "INSERT OR IGNORE INTO vault_items VALUES(?,?,1,?)",
                uid,
                data.id,
                JSON.stringify(data.box),
              ),
          );
        } else if (method === "PUT") {
          conflict(
            data.id === id &&
              run(
                "UPDATE vault_items SET box=?,revision=? WHERE user_id=? AND id=? AND revision=?",
                JSON.stringify(data.box),
                data.revision,
                uid,
                id,
                data.revision - 1,
              ),
          );
        } else
          conflict(
            run(
              "DELETE FROM vault_items WHERE user_id=? AND id=? AND revision=?",
              uid,
              id,
              data.revision,
            ),
          );
        audit(uid, "vault_" + method.toLowerCase());
        return { ok: true };
      });
    }
    const operation = {
      "POST /auth/password": "password",
      "POST /2fa/codes": "codes",
      "POST /vault/rotate-key": "rotate",
    }[action];
    check(operation, 404, "NOT_FOUND");
    const data = validate(schema[operation], body);
    rate("sensitive:" + uid, 8, 5);
    const candidate = await derive(data.password, user.salt);
    check(equal(candidate.verifier, user.verifier));
    const next =
      operation === "password" ? await derive(data.newPassword) : null;
    return atomic(() => {
      check(session().user_id === uid);
      consumeOTP(uid, data.otp);
      if (next) return changePassword(uid, next, "password");
      if (operation === "codes") return { codes: replaceCodes(uid) };
      const old = new Map(list().map((i) => [i.id, i.revision]));
      conflict(
        data.generation === user.generation + 1 &&
          data.items.length === old.size,
      );
      for (const i of data.items) {
        conflict(
          i.generation === data.generation && i.revision === old.get(i.id) + 1,
        );
        old.delete(i.id);
        run(
          "UPDATE vault_items SET box=?,revision=? WHERE user_id=? AND id=?",
          JSON.stringify(i.box),
          i.revision,
          uid,
          i.id,
        );
      }
      conflict(
        old.size === 0 &&
          run(
            "UPDATE users SET kdf_salt=?,wrapped=?,generation=? WHERE id=? AND generation=?",
            data.salt,
            JSON.stringify(data.wrapped),
            data.generation,
            uid,
            data.generation - 1,
          ),
      );
      revokeAll(uid);
      audit(uid, "rotate");
      return { authenticated: false };
    });
  }
  return {
    route,
    rate,
    close() {
      clearInterval(timer);
      db.close();
    },
  };
}
