import { NextRequest, NextResponse } from "next/server";
import { getAsaasConfig, type AsaasPayment } from "@/lib/crm/asaas";
import {
  isAsaasOverdueEvent,
  isAsaasPaidEvent,
  parseCrmExternalReference,
  timingSafeTokenEqual,
} from "@/lib/crm/checkout-provider";
import {
  confirmAsaasPaymentAndActivateTenant,
  markAsaasPaymentOverdue,
} from "@/lib/crm/asaas-activation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AsaasWebhookPayload = {
  event?: string;
  payment?: AsaasPayment & { externalReference?: string };
  subscription?: {
    id?: string;
    externalReference?: string;
    status?: string;
  };
};

export async function POST(request: NextRequest) {
  const { webhookToken } = getAsaasConfig();
  if (!webhookToken || webhookToken.length < 16) {
    return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
  }

  const providedToken = request.headers.get("asaas-access-token");
  if (!timingSafeTokenEqual(providedToken, webhookToken)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: AsaasWebhookPayload;
  try {
    body = (await request.json()) as AsaasWebhookPayload;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const event = typeof body.event === "string" ? body.event.trim().toUpperCase() : "";
  const payment = body.payment;
  const subscription = body.subscription;

  const externalRef = payment?.externalReference || subscription?.externalReference || "";
  const parsedRef = parseCrmExternalReference(externalRef);

  // CRITICAL ISOLATION RULE:
  // Ignore any Asaas events that do NOT carry our `crm_` externalReference prefix
  // (e.g., Novaes Connect or manual charges on the same Asaas account).
  if (!parsedRef) {
    return NextResponse.json({
      received: true,
      ignored: true,
      reason: "non_crm_reference",
    });
  }

  try {
    if (isAsaasPaidEvent(event) && payment?.id) {
      const result = await confirmAsaasPaymentAndActivateTenant({
        tenantId: parsedRef.tenantId,
        planId: parsedRef.planId,
        cycle: parsedRef.cycle,
        payment,
        kind: parsedRef.kind,
        actor: `asaas_webhook:${event}`,
      });
      return NextResponse.json({
        received: true,
        event,
        tenantId: parsedRef.tenantId,
        ...result,
      });
    }

    if (isAsaasOverdueEvent(event) && payment?.id) {
      await markAsaasPaymentOverdue({
        tenantId: parsedRef.tenantId,
        payment,
      });
      return NextResponse.json({
        received: true,
        event,
        tenantId: parsedRef.tenantId,
        markedOverdue: true,
      });
    }

    return NextResponse.json({
      received: true,
      event,
      tenantId: parsedRef.tenantId,
      handled: false,
    });
  } catch (err) {
    console.error(`[asaas-webhook] Failed to handle ${event} for ${parsedRef.tenantId}:`, err);
    return NextResponse.json(
      { error: "webhook_processing_failed" },
      { status: 500 }
    );
  }
}
