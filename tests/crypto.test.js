import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { sample, from32 } from "./fixture.js";
import {
  createVault,
  unlock,
  encryptItem,
  decryptItem,
  generate,
} from "../web/crypto.js";
import {
  hashPassword,
  seedBox,
  totp,
  base32,
  matchStep,
  makeCodes,
} from "../server/security.js";

test("RFC 6238 HMAC-SHA1 Appendix B + boundary and replay", () => {
  const seed = Buffer.from("12345678901234567890");
  for (const [sec, expected] of [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ]) {
    assert.equal(totp(seed, Math.floor(sec / 30), 8), expected);
  }
  const now = 100 * 30000;
  for (const i of [99, 100, 101])
    assert.equal(matchStep(seed, totp(seed, i), -1, now), i);
  for (const i of [98, 102])
    assert.equal(matchStep(seed, totp(seed, i), -1, now), null);
  assert.equal(matchStep(seed, totp(seed, 100), 100, now), null);
  assert.deepEqual(from32(base32(seed)), seed);
});
test("Seed encryption authenticates the owner and server key", () => {
  const key = randomBytes(32),
    vault = seedBox(key),
    raw = randomBytes(20);
  const value = vault.seal(raw, 3);
  assert.deepEqual(vault.open(value, 3), raw);
  assert.throws(() => vault.open(value, 1));
  assert.throws(() => seedBox(randomBytes(32)).open(value, 3));
});
test("Argon2id verifier has a fresh salt and is reproducible", async () => {
  const pw = sample();
  const a = await hashPassword(pw),
    b = await hashPassword(pw);
  assert.ok(a.salt !== b.salt && a.verifier !== b.verifier);
  assert.ok((await hashPassword(pw, a.salt)).verifier === a.verifier);
});
test("Non-extractable vault key + GCM rejects changed context and changed envelope", async () => {
  const pw = sample(),
    email = "test@example.com",
    generation = 1;
  const { key, ...wrap } = await createVault(email, pw);
  const user = { email, generation, ...wrap };
  const record = {
    id: crypto.randomUUID(),
    revision: 1,
    password: sample(),
    notes: "Kiểm tra",
  };
  const encrypted = await encryptItem(user, key, record);
  assert.notEqual(
    encrypted.box.iv,
    (await encryptItem(user, key, record)).box.iv,
  );
  assert.equal(key.extractable, false);
  await assert.rejects(unlock(user, sample()));
  await assert.rejects(unlock({ ...user, generation: 2 }, pw));
  await assert.rejects(unlock({ ...user, email: "other@example.com" }, pw));
  const restored = await unlock(user, pw);
  assert.deepEqual(await decryptItem(user, restored, encrypted), record);
  for (const field of ["tag", "ciphertext", "iv"]) {
    const v = encrypted.box[field];
    await assert.rejects(
      decryptItem(user, key, {
        ...encrypted,
        box: {
          ...encrypted.box,
          [field]: (v[0] === "A" ? "B" : "A") + v.slice(1),
        },
      }),
    );
  }
  await assert.rejects(decryptItem(user, key, { ...encrypted, revision: 2 }));
  await assert.rejects(
    decryptItem(user, key, { ...encrypted, id: crypto.randomUUID() }),
  );
});
test("Password generator respects character sets and recovery codes carry 120 bits", () => {
  for (const n of [12, 16, 30, 48]) {
    const pw = generate(n);
    assert.ok(
      pw.length === n &&
        /[A-Z]/.test(pw) &&
        /[a-z]/.test(pw) &&
        /\d/.test(pw) &&
        /\W|_/.test(pw),
    );
    assert.ok(/^[a-z]+$/i.test(generate(n, false, false)));
  }
  const codes = makeCodes();
  assert.ok(
    codes.every((s) => s.replaceAll("-", "").length === 24) &&
      new Set(codes).size === 10,
  );
});
