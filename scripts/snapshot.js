import { readFileSync } from "node:fs";
import { snapshot } from "../server/snapshot.js";
process.umask(0o077);
const [mode, input, output] = process.argv.slice(2);
if (!input || !output || !process.env.BACKUP_KEY_FILE)
  throw new Error(
    "Set BACKUP_KEY_FILE and run node scripts/snapshot.js save|restore input output",
  );
await snapshot(mode, input, output, readFileSync(process.env.BACKUP_KEY_FILE));
console.info("Snapshot OK");
