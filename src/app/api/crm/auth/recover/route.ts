import { NextRequest } from "next/server";
import { isAllowedOrigin, privateJson, supabaseSettings } from "@/lib/crm/supabase-server";
import { getSupabaseConfig } from "@/lib/crm/plans";
import { buildPasswordRecoveryEmail, resolveResendConfig, sendResendEmail } from "@/lib/crm/resend-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolvePublicBaseUrl(request: NextRequest): string {
  const customDomain = process.env.CRM_CUSTOM_DOMAIN?.trim();
  if (customDomain) return `https://${customDomain.replace(/^https?:\/\//i, "").replace(/\/$/, "")}`;
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) return configured.replace(/\/$/, "");
  const railwayDomain = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  if (railwayDomain) return `https://${railwayDomain.replace(/^https?:\/\//i, "").replace(/\/$/, "")}`;
  const fwdProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || request.nextUrl.protocol.replace(":", "");
  const fwdHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host")?.trim() || request.nextUrl.host;
  return `${fwdProto}://${fwdHost}`;
}

// The response never discloses whether a user exists (anti-enumeration).
// Prefers generating an official single-use Supabase recovery link and sending a branded email via Resend
// (bypassing Supabase's free 2/hour default mailer), with automatic fallback to /auth/v1/recover.
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, request.url)) return privateJson({ error: "forbidden" }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return privateJson({ error: "json_required" }, 415);
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 4096) return privateJson({ error: "request_too_large" }, 413);

  let value: unknown;
  try {
    value = await request.json();
  } catch {
    return privateJson({ error: "invalid_json" }, 400);
  }

  const email =
    value && typeof value === "object" && "email" in value && typeof value.email === "string"
      ? value.email.trim().toLowerCase()
      : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return privateJson({ error: "invalid_email" }, 400);
  }

  try {
    const redirectTo = new URL("/reset-password", resolvePublicBaseUrl(request)).toString();
    const { apiKey: resendKey, masterEmail } = resolveResendConfig();
    const { url: adminUrl, serviceKey } = getSupabaseConfig();

    if (resendKey && adminUrl && serviceKey) {
      const genRes = await fetch(`${adminUrl}/auth/v1/admin/generate_link`, {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "recovery",
          email,
          redirect_to: redirectTo,
          options: { redirect_to: redirectTo },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(9000),
      });

      if (genRes.ok) {
        const genData = (await genRes.json().catch(() => ({}))) as {
          action_link?: string;
          properties?: { action_link?: string };
        };
        const actionLink = genData.action_link || genData.properties?.action_link || "";
        if (actionLink) {
          const mail = buildPasswordRecoveryEmail({ email, resetUrl: actionLink });
          const sent = await sendResendEmail({
            to: email,
            subject: mail.subject,
            html: mail.html,
            text: mail.text,
            replyTo: masterEmail,
          });
          if (sent.ok) {
            return privateJson({ ok: true, channel: "email" });
          }
          console.warn("[auth-recover-resend] Resend failed, falling back to Supabase mailer:", sent.error);
        }
      } else {
        // User not found (404/422) -> return ok:true without leaking user existence
        if (genRes.status === 404 || genRes.status === 422) {
          return privateJson({ ok: true });
        }
        if (genRes.status === 429) {
          return privateJson({ error: "rate_limited" }, 429);
        }
      }
    }

    // Fallback to native Supabase recover endpoint
    const { url, key } = supabaseSettings();
    const response = await fetch(url + "/auth/v1/recover?redirect_to=" + encodeURIComponent(redirectTo), {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if (response.status === 429) return privateJson({ error: "rate_limited" }, 429);
    if (!response.ok && response.status >= 500) return privateJson({ error: "recovery_unavailable" }, 503);
    return privateJson({ ok: true });
  } catch {
    return privateJson({ error: "recovery_unavailable" }, 503);
  }
}
