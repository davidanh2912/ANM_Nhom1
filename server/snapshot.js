import { DatabaseSync, backup } from "node:sqlite";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const version = Buffer.from("KV-DB-1");
function check(db) {
  if (
    db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
    db.prepare("PRAGMA foreign_key_check").get()
  )
    throw new Error("Database integrity check failed");
}
export async function snapshot(mode, input, output, key) {
  if (key.length !== 32 || !["save", "restore"].includes(mode))
    throw new Error("Invalid snapshot configuration");
  const dir = mkdtempSync(join(tmpdir(), "kv-snapshot-"));
  const path = join(dir, "snapshot.sqlite");
  try {
    if (mode === "save") {
      const source = new DatabaseSync(input, { readOnly: true });
      try {
        await backup(source, path);
      } finally {
        source.close();
      }
    } else {
      const bytes = readFileSync(input);
      if (!bytes.subarray(0, version.length).equals(version))
        throw new Error("Unknown format");
      const cipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(version.length, version.length + 12),
      );
      cipher.setAAD(version);
      cipher.setAuthTag(bytes.subarray(-16));
      const raw = Buffer.concat([
        cipher.update(bytes.subarray(version.length + 12, -16)),
        cipher.final(),
      ]);
      writeFileSync(path, raw, { flag: "wx", mode: 0o600 });
    }
    const db = new DatabaseSync(path);
    try {
      db.exec(
        "PRAGMA journal_mode=DELETE; PRAGMA foreign_keys=ON; DELETE FROM sessions; DELETE FROM challenges; DELETE FROM limits; DELETE FROM recovery_codes;",
      );
      if (mode === "restore") {
        // No sessions, recovery codes or previously accepted time steps may become valid again.
        db.prepare("UPDATE two_factor_auth SET last_step=max(last_step,?)").run(
          Math.floor(Date.now() / 30000) + 1,
        );
      }
      db.exec("VACUUM");
      check(db);
    } finally {
      db.close();
    }
    let out = readFileSync(path);
    if (mode === "save") {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(version);
      out = Buffer.concat([
        version,
        iv,
        cipher.update(out),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
    }
    writeFileSync(output, out, { flag: "wx", mode: 0o600 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
