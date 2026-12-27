export type Incoming = { id: string; remoteJid: string; number: string; text: string; instance: string; pushName?: string };
type RecordLike = Record<string, unknown>;
const record = (value: unknown): RecordLike | null =>
  !!value && typeof value === "object" && !Array.isArray(value) ? value as RecordLike : null;

function normalizeCandidateJid(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.endsWith("@g.us") || trimmed.endsWith("@newsletter") || trimmed === "status@broadcast" || trimmed.endsWith("@lid")) {
    return "";
  }
  if (/^\d{10,15}$/.test(trimmed)) return `${trimmed}@s.whatsapp.net`;
  const m = trimmed.match(/^(\d{10,15})(?::\d+)?@(?:s\.whatsapp\.net|c\.us)$/i);
  return m ? `${m[1]}@s.whatsapp.net` : "";
}

export function parseIncoming(payload: unknown): Incoming | null {
  const body = record(payload);
  if (!body || !["messages.upsert", "MESSAGES_UPSERT"].includes(String(body.event ?? ""))) return null;
  const data = record(body.data);
  const key = record(data?.key);
  const message = record(data?.message);
  if (!data || !key || !message || key.fromMe === true) return null;

  const id = key.id;
  const remoteJid =
    normalizeCandidateJid(key.remoteJid) ||
    normalizeCandidateJid(key.remoteJidAlt) ||
    normalizeCandidateJid(key.senderPn) ||
    normalizeCandidateJid(key.participantAlt) ||
    normalizeCandidateJid(data.senderPn);

  const instance = body.instance ?? body.instanceName;
  if (typeof id !== "string" || !id || !remoteJid || typeof instance !== "string") return null;
  const number = remoteJid.split("@")[0];
  const extended = record(message.extendedTextMessage);
  const ephemeral = record(message.ephemeralMessage);
  const innerEphemeral = record(ephemeral?.message);
  const innerExtended = record(innerEphemeral?.extendedTextMessage);
  const viewOnce = record(message.viewOnceMessageV2 ?? message.viewOnceMessage);
  const innerViewOnce = record(viewOnce?.message);
  const edited = record(record(message.editedMessage)?.message);
  const editedProto = record(edited?.protocolMessage);
  const editedMsg = record(editedProto?.editedMessage);
  const docWithCaption = record(record(message.documentWithCaptionMessage)?.message);
  const docMsg = record(docWithCaption?.documentMessage);
  const btnResp = record(message.buttonsResponseMessage);
  const listResp = record(message.listResponseMessage);
  const text =
    message.conversation ??
    extended?.text ??
    innerEphemeral?.conversation ??
    innerExtended?.text ??
    innerViewOnce?.conversation ??
    editedMsg?.conversation ??
    record(editedMsg?.extendedTextMessage)?.text ??
    docMsg?.caption ??
    btnResp?.selectedDisplayText ??
    listResp?.title;
  if (typeof text !== "string" || !text.trim() || text.length > 1600) return null;
  const pushName = typeof data.pushName === "string" ? data.pushName.trim() : undefined;
  return { id, remoteJid, number, text: text.trim(), instance, pushName };
}
