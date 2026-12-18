import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { makeServer } from "../server/http.js";
import { localConfig } from "../server/local.js";
export const sample = () => randomBytes(24).toString("base64url");
export function from32(text) {
  const bits = [...text]
    .map((c) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        .indexOf(c)
        .toString(2)
        .padStart(5, "0"),
    )
    .join("");
  return Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)));
}
export async function fixture(port, root) {
  const dir = mkdtempSync(join(tmpdir(), "keyvault-"));
  const config = localConfig(dir, port);
  const srv = makeServer({ ...config, root });
  srv.listen(port, "127.0.0.1");
  await once(srv, "listening");
  return {
    ...config,
    async close() {
      srv.close();
      srv.closeAllConnections();
      await once(srv, "close");
      rmSync(dir, { force: true, recursive: true });
    },
  };
}
