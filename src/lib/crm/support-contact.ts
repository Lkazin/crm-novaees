export const NOVAESWEB_SUPPORT_WHATSAPP_DIGITS = "5521981309575";
export const NOVAESWEB_SUPPORT_WHATSAPP_DISPLAY = "(21) 98130-9575";

export function resolveCommercialWhatsappDigits(): string {
  const configured = (
    process.env.NEXT_PUBLIC_COMMERCIAL_WHATSAPP ||
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ||
    ""
  ).replace(/\D/g, "");
  if (configured.length >= 10) {
    return configured.startsWith("55") ? configured : `55${configured}`;
  }
  return NOVAESWEB_SUPPORT_WHATSAPP_DIGITS;
}

export function buildNovaesSupportWhatsappUrl(message?: string, digitsOverride?: string): string {
  const raw = (digitsOverride || NOVAESWEB_SUPPORT_WHATSAPP_DIGITS).replace(/\D/g, "");
  const normalized = raw.length >= 10 ? (raw.startsWith("55") ? raw : `55${raw}`) : NOVAESWEB_SUPPORT_WHATSAPP_DIGITS;
  const text = message?.trim() || "Olá! Preciso de suporte no NovaesWeb CRM IA.";
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}
