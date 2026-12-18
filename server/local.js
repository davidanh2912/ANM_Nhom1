import {
  chmodSync,
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { randomBytes, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";

export function localConfig(dir, port) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const crt = join(dir, "localhost.pem"),
    key = join(dir, "localhost.key"),
    secret = join(dir, "totp.key"),
    db = join(dir, "vault.sqlite");
  if (
    !existsSync(crt) ||
    !existsSync(key) ||
    Date.parse(new X509Certificate(readFileSync(crt)).validTo) <
      Date.now() + 86400000
  ) {
    const config = join(dir, "openssl.cnf");
    writeFileSync(
      config,
      "[req]\ndistinguished_name=dn\nx509_extensions=v3\nprompt=no\n[dn]\nCN=localhost\n[v3]\nsubjectAltName=DNS:localhost,IP:127.0.0.1\nextendedKeyUsage=serverAuth\n",
    );
    execFileSync(
      "openssl",
      [
        "req",
        "-new",
        "-x509",
        "-newkey",
        "rsa:3072",
        "-nodes",
        "-days",
        "30",
        "-config",
        config,
        "-keyout",
        key,
        "-out",
        crt,
      ],
      { stdio: "ignore" },
    );
  }
  chmodSync(key, 0o600);
  if (!existsSync(secret)) {
    if (existsSync(db))
      throw new Error("Restore the original TOTP key before restarting");
    writeFileSync(secret, randomBytes(32), { mode: 0o600, flag: "wx" });
  }
  return {
    cert: readFileSync(crt),
    key: readFileSync(key),
    seedKey: readFileSync(secret),
    origin: "https://localhost:" + port,
    db,
    local: true,
  };
}
