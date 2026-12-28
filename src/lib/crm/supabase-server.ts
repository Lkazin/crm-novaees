import "server-only";
import { cookies } from "next/headers";

const COOKIE = "nw_crm_session";
const REFRESH_COOKIE = "nw_crm_refresh";
const REFRESH_TTL_SEC = 30 * 24 * 3600;
type SupaUser = { id?: string; email?: string };
export function supabaseSettings() {
  const url = (process.env.CRM_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim() ?? "";
  const key = (process.env.CRM_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY)?.trim() ?? "";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !key || key.length < 20)
    throw new Error("crm_supabase_not_configured");
  return { url: url.replace(/\/$/, ""), key };
}
export function sessionCookieName() { return COOKIE; }
export function refreshCookieName() { return REFRESH_COOKIE; }
export async function verifyOperator() {
  let token: string | undefined;
  let refreshToken: string | undefined;
  let cookieStore: Awaited<ReturnType<typeof cookies>> | null = null;
  try {
    cookieStore = await cookies();
    token = cookieStore.get(COOKIE)?.value;
    refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  } catch {
    token = undefined;
    refreshToken = undefined;
  }

  const { url, key } = supabaseSettings();

  if (token && token.length <= 4096) {
    try {
      const res = await fetch(url + "/auth/v1/user", {
        headers: { apikey: key, Authorization: "Bearer " + token },
        cache: "no-store", signal: AbortSignal.timeout(6000)
      });
      if (res.ok) {
        const user = await res.json() as SupaUser;
        if (user.id && /^[0-9a-f-]{36}$/.test(user.id)) {
          return { token, id: user.id, email: user.email ?? "" };
        }
      }
    } catch {
      // fall through to refresh token if available
    }
  }

  // Silent session refresh when the 1-hour Supabase access token expires
  if (refreshToken && refreshToken.length >= 8 && refreshToken.length <= 2048) {
    try {
      const refRes = await fetch(url + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      });
      if (refRes.ok) {
        const refData = await refRes.json() as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
          user?: SupaUser;
        };
        const newAccess = refData.access_token;
        const userId = refData.user?.id;
        if (newAccess && newAccess.length <= 4096 && userId && /^[0-9a-f-]{36}$/.test(userId)) {
          if (cookieStore) {
            try {
              const isProd = process.env.NODE_ENV === "production";
              const accessMaxAge = Math.max(60, Math.min(Number(refData.expires_in ?? 3600) - 30, 3600));
              cookieStore.set(COOKIE, newAccess, {
                httpOnly: true,
                sameSite: "lax",
                secure: isProd,
                path: "/",
                maxAge: accessMaxAge,
              });
              if (refData.refresh_token && refData.refresh_token.length <= 2048) {
                cookieStore.set(REFRESH_COOKIE, refData.refresh_token, {
                  httpOnly: true,
                  sameSite: "lax",
                  secure: isProd,
                  path: "/",
                  maxAge: REFRESH_TTL_SEC,
                });
              }
            } catch {
              // Read-only context (e.g. Server Component): still honor refreshed token for this request
            }
          }
          return { token: newAccess, id: userId, email: refData.user?.email ?? "" };
        }
      }
    } catch {
      return null;
    }
  }

  return null;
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
