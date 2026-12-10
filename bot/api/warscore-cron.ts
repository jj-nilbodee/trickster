// Called every 5 minutes by Supabase pg_cron (see supabase/schema.sql). Reads new war score pictures with Gemini.
import { timingSafeEqual } from "node:crypto";
import { SupabaseStore } from "../src/db.js";
import { DiscordRest } from "../src/discord.js";
import { SupabaseNewsStore } from "../src/news.js";
import { DEFAULT_GEMINI_MODEL, SupabaseWarScoreStore, geminiReader, runScoreSweep } from "../src/warscores.js";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(request: Request): Promise<Response> {
  const url = env("SUPABASE_URL"),
    key = env("SUPABASE_SERVICE_ROLE_KEY");
  // Same secret as the news cron
  const secret = await new SupabaseNewsStore(url, key).cronSecret();
  const given = request.headers.get("x-cron-secret") ?? "";
  if (!secret || !same(given, secret)) return new Response("forbidden", { status: 403 });
  try {
    const result = await runScoreSweep({
      store: new SupabaseWarScoreStore(url, key),
      members: new SupabaseStore(url, key),
      discord: new DiscordRest(env("DISCORD_BOT_TOKEN")),
      read: geminiReader(env("GEMINI_API_KEY"), process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL),
    });
    return Response.json(result);
  } catch (e) {
    console.error("score sweep failed", e);
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
