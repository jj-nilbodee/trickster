// Vercel build step: builds the guide site (VitePress, repo root) and puts it next to the bot's own pages,
// so one domain serves the guide, /party and /api/*. Output: bot/dist (see vercel.json).
import { execSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const bot = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(bot, "..");
const out = join(bot, "dist");
const run = (cmd) => execSync(cmd, { cwd: root, stdio: "inherit" });

if (!existsSync(join(root, "package.json"))) {
  throw new Error("Repo root not found. In Vercel > Settings > Build and Deployment, turn on 'Include files outside the root directory'.");
}
run("npm ci --no-audit --no-fund");
run("npm run build");

rmSync(out, { recursive: true, force: true });
cpSync(join(root, "docs/.vitepress/dist"), out, { recursive: true });
// The bot's pages (party.html, icons) go on top; they don't share any names with the guide.
cpSync(join(bot, "public"), out, { recursive: true });
console.log("Site built into bot/dist");
