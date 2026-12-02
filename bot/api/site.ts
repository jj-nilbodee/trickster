// Saved progress for the guide site (ticks, calculators, characters). See src/site.ts.
import { SiteError, allowedOrigin, sync } from "../src/site.js";
import { getSiteDeps } from "./auth.js";

function cors(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  if (!allowedOrigin(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin!,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function OPTIONS(request: Request): Response {
  return new Response(null, { status: 204, headers: cors(request) });
}

export async function POST(request: Request): Promise<Response> {
  const headers = { ...cors(request), "Cache-Control": "no-store" };
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new SiteError(400, "ข้อมูลไม่ถูกต้อง");
    }
    return Response.json(await sync(getSiteDeps(), request.headers.get("Authorization"), body), { headers });
  } catch (e) {
    if (e instanceof SiteError) return Response.json({ error: e.message }, { status: e.status, headers });
    console.error("site sync failed", e);
    return Response.json({ error: "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง" }, { status: 500, headers });
  }
}
