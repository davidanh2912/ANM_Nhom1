import { readFileSync } from "node:fs";
import { makeServer } from "./http.js";
import { localConfig } from "./local.js";
process.umask(0o077);
const env = process.env;
const port = Number(env.PORT || 8443);
const local = process.argv.includes("--local");
const config = local
  ? localConfig(".local", port)
  : {
      origin: env.APP_ORIGIN,
      key: readFileSync(env.TLS_KEY_FILE),
      cert: readFileSync(env.TLS_CERT_FILE),
      seedKey: readFileSync(env.TOTP_KEY_FILE),
      db: env.DATABASE_FILE,
    };
if (!config.db) throw new Error("Missing DATABASE_FILE");
const server = makeServer({ ...config, root: "dist" });
server.listen(port, local ? "127.0.0.1" : env.BIND_HOST || "127.0.0.1", () =>
  console.info("KeyVault • " + config.origin),
);
