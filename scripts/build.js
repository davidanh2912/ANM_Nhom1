import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";
rmSync("dist", { force: true, recursive: true });
await build({
  entryPoints: ["web/main.jsx"],
  bundle: true,
  minify: true,
  loader: { ".woff2": "file" },
  outdir: "dist",
  legalComments: "eof",
  logLevel: "info",
});
cpSync("web/public", "dist", { recursive: true });
cpSync("web/index.html", "dist/index.html");
