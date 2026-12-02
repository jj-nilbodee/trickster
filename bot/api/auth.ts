// Discord login for the guide site. See src/site.ts for the flow.
import { SiteError, SupabaseSiteStore, auth, discordOAuth, siteKey, type SiteDeps } from "../src/site.js";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

let deps: SiteDeps | undefined;
export function getSiteDeps(): SiteDeps {
  deps ??= {
    store: new SupabaseSiteStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY")),
    key: siteKey(env("DISCORD_BOT_TOKEN")),
    clientId: env("DISCORD_APPLICATION_ID"),
    discordUser: discordOAuth(env("DISCORD_APPLICATION_ID"), env("DISCORD_CLIENT_SECRET")),
  };
  return deps;
}

export async function GET(request: Request): Promise<Response> {
  try {
    return await auth(getSiteDeps(), new URL(request.url));
  } catch (e) {
    if (e instanceof SiteError) return new Response(e.message, { status: e.status });
    console.error("site login failed", e);
    return new Response("เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง", { status: 500 });
  }
}
