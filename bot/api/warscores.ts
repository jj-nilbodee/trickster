// Vercel function behind the war score web page (public/warscores.html). See src/warweb.ts.
import { createClient } from "@supabase/supabase-js";
import { SupabaseStore } from "../src/db.js";
import { DiscordRest } from "../src/discord.js";
import { SupabaseLeaveStore } from "../src/leave.js";
import { siteKey } from "../src/site.js";
import { SupabaseWarScoreStore } from "../src/warscores.js";
import { WebError, importGameScores, parseViewers, warWebSummary, type WebDeps } from "../src/warweb.js";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

let deps: WebDeps | undefined;
function getDeps(): WebDeps {
  if (!deps) {
    const discord = new DiscordRest(env("DISCORD_BOT_TOKEN"));
    const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    deps = {
      deps: {
        store: new SupabaseStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY")),
        discord,
        leaves: new SupabaseLeaveStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY")),
      },
      viewers: async () => {
        const { data, error } = await sb.from("app_secrets").select("value").eq("name", "war_web_viewers").maybeSingle();
        if (error) throw error;
        return parseViewers(data?.value);
      },
      scores: new SupabaseWarScoreStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY")),
      key: siteKey(env("DISCORD_BOT_TOKEN")),
    };
  }
  return deps;
}

export async function GET(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    const wars = Math.min(Math.max(Number(new URL(request.url).searchParams.get("wars")) || 8, 1), 26);
    return Response.json(await warWebSummary(getDeps(), request.headers.get("Authorization"), wars), { headers });
  } catch (e) {
    if (e instanceof WebError) return Response.json({ error: e.message }, { status: e.status, headers });
    console.error("war score page failed", e);
    return Response.json({ error: "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง" }, { status: 500, headers });
  }
}

export async function POST(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    const body = await request.json().catch(() => null);
    return Response.json(await importGameScores(getDeps(), request.headers.get("Authorization"), body), { headers });
  } catch (e) {
    if (e instanceof WebError) return Response.json({ error: e.message }, { status: e.status, headers });
    console.error("war score import failed", e);
    return Response.json({ error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 500, headers });
  }
}
