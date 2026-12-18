import { createServer } from "node:https";
import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { Fault, openService } from "./api.js";
import { equal, token } from "./security.js";

const types = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".html": "text/html; charset=utf-8",
};
function loadAssets(root) {
  const files = new Map();
  if (root)
    for (const name of readdirSync(root, { recursive: true })) {
      const mime = types[extname(name)];
      if (mime)
        files.set("/" + name.replaceAll("\\", "/"), {
          data: readFileSync(join(root, name)),
          mime,
        });
    }
  return files;
}
const headers = {
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), clipboard-read=(self), clipboard-write=(self)",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};
function browser(ua) {
  return (
    ["Edg", "Firefox", "Chrome", "Safari"]
      .find((k) => ua.includes(k + "/"))
      ?.replace("Edg", "Edge") ?? "Trình duyệt"
  );
}
async function parseBody(req, limit) {
  if (
    !/^application\/json(;\s*charset=utf-8)?$/i.test(
      req.headers["content-type"] ?? "",
    )
  )
    throw new Fault(415, "JSON_REQUIRED");
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Fault(413, "BODY_TOO_LARGE");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Fault(400, "INVALID_INPUT");
  }
}
export function makeServer({
  key,
  cert,
  origin,
  db,
  seedKey,
  root,
  local = false,
}) {
  const url = new URL(origin);
  if (
    url.protocol !== "https:" ||
    origin !== url.origin ||
    seedKey.length !== 32
  )
    throw new Error("Invalid configuration");
  const files = loadAssets(root);
  const service = openService(db, seedKey);
  const server = createServer(
    {
      key,
      cert,
      minVersion: "TLSv1.3",
      requestTimeout: 15000,
      headersTimeout: 10000,
    },
    async (req, res) => {
      for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      if (!local)
        res.setHeader("Strict-Transport-Security", "max-age=31536000");
      const send = (code, value) => {
        res.writeHead(code, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(JSON.stringify(value));
      };
      try {
        if (req.headers.host !== url.host) throw new Fault(403, "FORBIDDEN");
        if (!req.url.startsWith("/api/")) {
          const file = files.get(req.url === "/" ? "/index.html" : req.url);
          if (!file || req.method !== "GET") throw new Fault(404, "NOT_FOUND");
          res.writeHead(200, { "Content-Type": file.mime });
          res.end(file.data);
          return;
        }
        const ip = req.socket.remoteAddress;
        service.rate("requests:" + ip, 240, 1);
        const method = req.method,
          path = req.url.slice(4);
        const cookieList = (req.headers.cookie || "").split(/;\s*/);
        const cookies = Object.fromEntries(
          ["csrf", "access", "refresh", "challenge"].map((k) => [
            k,
            cookieList
              .find((c) => c.startsWith("__Host-" + k + "="))
              ?.split("=")[1] || "",
          ]),
        );
        const out = [];
        const cookie = (key, value, ms) =>
          out.push(
            "__Host-" +
              key +
              "=" +
              value +
              "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
              Math.max(0, Math.floor(ms / 1000)),
          );
        if (
          req.headers["x-keyvault"] !== "1" ||
          (req.headers["sec-fetch-site"] &&
            req.headers["sec-fetch-site"] !== "same-origin")
        )
          throw new Fault(403, "FORBIDDEN");
        if (method === "GET" && path === "/csrf") {
          const csrf = /^[\w-]{43}$/.test(cookies.csrf)
            ? cookies.csrf
            : token();
          cookie("csrf", csrf, 86400000);
          res.setHeader("Set-Cookie", out);
          return send(200, { csrf });
        }
        let body;
        if (method !== "GET") {
          if (
            req.headers.origin !== origin ||
            !cookies.csrf ||
            !equal(cookies.csrf, req.headers["x-csrf-token"] ?? "")
          )
            throw new Fault(403, "CSRF");
          body = await parseBody(
            req,
            path === "/vault/rotate-key" ? 4000000 : 24576,
          );
        }
        const result = await service.route({
          path,
          method,
          cookies,
          cookie,
          body,
          ip,
          scope: req.headers["x-session-id"],
          device: browser(req.headers["user-agent"] || ""),
        });
        if (out.length) res.setHeader("Set-Cookie", out);
        send(200, result);
      } catch (err) {
        if (err instanceof Fault)
          return send(err.status, { error: err.message });
        // Never log a request, SQL value or exception text.
        send(500, { error: "INTERNAL" });
      }
    },
  );
  server.on("close", service.close);
  return server;
}
