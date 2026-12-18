import {
  argon2,
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

export const token = (size = 32) => randomBytes(size).toString("base64url");
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const equal = (a, b) =>
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
const derive = promisify(argon2);
export async function hashPassword(password, salt = token(16)) {
  const hash = await derive("argon2id", {
    message: Buffer.from(password),
    nonce: Buffer.from(salt, "base64url"),
    memory: 65536,
    passes: 3,
    parallelism: 1,
    tagLength: 32,
  });
  return { salt, verifier: hash.toString("base64url") };
}

// The service can decrypt TOTP seeds only. The vault key never enters this module.
export function seedBox(key) {
  return {
    seal(bytes, owner) {
      const iv = randomBytes(12),
        cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from("totp:" + owner));
      return Buffer.concat([
        iv,
        cipher.update(bytes),
        cipher.final(),
        cipher.getAuthTag(),
      ]).toString("base64url");
    },
    open(value, owner) {
      const data = Buffer.from(value, "base64url");
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        data.subarray(0, 12),
      );
      decipher.setAAD(Buffer.from("totp:" + owner));
      decipher.setAuthTag(data.subarray(-16));
      return Buffer.concat([
        decipher.update(data.subarray(12, -16)),
        decipher.final(),
      ]);
    },
  };
}
export function base32(bytes) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let result = "",
    bits = 0,
    pool = 0;
  for (const byte of bytes) {
    pool = (pool << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(pool >>> bits) & 31];
    }
  }
  return bits ? result + alphabet[(pool << (5 - bits)) & 31] : result;
}
export function totp(seed, step, digits = 6) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", seed).update(counter).digest();
  const n = mac.readUInt32BE(mac[19] & 15) & 0x7fffffff;
  return String(n % 10 ** digits).padStart(digits, "0");
}
export function matchStep(seed, code, last, now = Date.now()) {
  const current = Math.floor(now / 30000);
  let matched = -1;
  for (const step of [current - 1, current, current + 1]) {
    if (equal(totp(seed, step), code)) matched = step;
  }
  return matched > last ? matched : null;
}
export const recoveryDigest = (id, code) =>
  digest("recovery:" + id + ":" + code.replaceAll("-", "").toUpperCase());
export const makeCodes = () =>
  Array.from({ length: 10 }, () =>
    base32(randomBytes(15)).match(/.{4}/g).join("-"),
  );
