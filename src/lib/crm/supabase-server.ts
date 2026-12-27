import "server-only";
import { cookies } from "next/headers";

const COOKIE = "nw_crm_session";
type SupaUser = { id?: string; email?: string };
export function supabaseSettings() {
  const url = (process.env.CRM_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim() ?? "";
  const key = (process.env.CRM_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY)?.trim() ?? "";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !key || key.length < 20)
    throw new Error("crm_supabase_not_configured");
  return { url: url.replace(/\/$/, ""), key };
}
export function sessionCookieName() { return COOKIE; }
export async function verifyOperator() {
  let token: string | undefined;
  try {
    token = (await cookies()).get(COOKIE)?.value;
  } catch {
    token = undefined;
  }
  if (!token || token.length > 4096) return null;
  const {url,key} = supabaseSettings();
  const res = await fetch(url+"/auth/v1/user", {
    headers: { apikey: key, Authorization: "Bearer "+token },
    cache: "no-store", signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) return null;
  const user = await res.json() as SupaUser;
  if (!user.id || !/^[0-9a-f-]{36}$/.test(user.id)) return null;
  return { token, id: user.id, email: user.email ?? "" };
}
export async function supabaseRows<T>(path: string, token: string): Promise<T> {
  const {url,key} = supabaseSettings();
  const result = await fetch(url+"/rest/v1/"+path, {
    headers: { apikey: key, Authorization: "Bearer "+token, Accept: "application/json" },
    cache: "no-store", signal: AbortSignal.timeout(7000)
  });
  if (!result.ok) throw new Error("crm_data_unavailable");
  return await result.json() as T;
}
export function privateJson(value: unknown, status = 200) {
  return Response.json(value,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
function parseAllowedHosts(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((item) => item.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+$/, ""))
    .filter(Boolean);
}

export function isAllowedOrigin(origin: string | null, requestUrl: string): boolean {
  if (!origin) return true;
  try {
    const o = new URL(origin);
    const u = new URL(requestUrl);
    const oHost = o.hostname.toLowerCase();
    const uHost = u.hostname.toLowerCase();
    if (o.origin === u.origin) return true;
    // Behind reverse proxies (Railway, Vercel, Nginx), TLS terminates at the edge
    // so requestUrl can be http://<host> while Origin is https://<host>.
    if (oHost === uHost && (o.protocol === "https:" || o.protocol === "http:")) return true;

    if (o.protocol === "https:") {
      // Railway switches RAILWAY_PUBLIC_DOMAIN to the custom domain once attached,
      // while the Master panel can still be accessed via the service's Railway URL
      // (RAILWAY_STATIC_URL / RAILWAY_SERVICE_CRM_AI_APP_URL). Allow all configured
      // first-party hosts while keeping strict CSRF protection against third-party origins.
      const allowedHosts = new Set<string>([
        ...parseAllowedHosts(process.env.RAILWAY_PUBLIC_DOMAIN),
        ...parseAllowedHosts(process.env.RAILWAY_STATIC_URL),
        ...parseAllowedHosts(process.env.RAILWAY_SERVICE_CRM_AI_APP_URL),
        ...parseAllowedHosts(process.env.CRM_CUSTOM_DOMAIN ?? "crm.novaesweb.site"),
        ...parseAllowedHosts(process.env.APP_PUBLIC_HOSTS),
        ...parseAllowedHosts(process.env.APP_ADMIN_HOSTS),
        ...parseAllowedHosts(process.env.APP_SITE_HOSTS),
        ...parseAllowedHosts(process.env.APP_CLIENT_HOSTS),
        ...parseAllowedHosts(process.env.NEXT_PUBLIC_SITE_URL),
        "crm-ai-app-production.up.railway.app",
      ]);
      if (allowedHosts.has(oHost)) return true;
    }

    const localHosts = ["localhost", "127.0.0.1", "host.docker.internal", "0.0.0.0"];
    if (localHosts.includes(oHost) && localHosts.includes(uHost)) return true;
    return false;
  } catch {
    return false;
  }
}
