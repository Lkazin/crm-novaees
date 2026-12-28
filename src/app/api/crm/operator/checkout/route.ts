import { NextRequest } from "next/server";
import { authorizeCrmTenant, patchCrmConfig, TENANT_UUID } from "@/lib/crm/tenant-access";
import { isAllowedOrigin, privateJson } from "@/lib/crm/supabase-server";
import { getEffectiveTenantPlan, getMasterPlans } from "@/lib/crm/plans";
import {
  AI_INTELLIGENCE_TIERS,
  TEST_PAYMENT_PLAN,
  TEST_PAYMENT_PLAN_ID,
  isPlanFairUseUnlimited,
  resolvePlanAiTier,
  resolvePlanSetupFee,
} from "@/lib/crm/commercial-catalog";
import { isExpiredCheckoutInvoice, PIX_CHECKOUT_EXPIRY_MS } from "@/lib/crm/receipt-generator";
import {
  cancelAsaasSubscription,
  createAsaasPayment,
  deleteAsaasPayment,
  findOrCreateAsaasCustomer,
  getAsaasConfig,
  getAsaasPayment,
  getAsaasPixQrCode,
  type AsaasBillingType,
} from "@/lib/crm/asaas";
import { recordPlanAudit } from "@/lib/crm/plans";
import {
  buildCrmExternalReference,
  calculateCheckoutBreakdown,
  formatBrazilDateYmd,
  isValidCpfCnpj,
  normalizeCpfCnpj,
  parseCrmExternalReference,
  type CheckoutBillingCycle,
} from "@/lib/crm/checkout-provider";
import {
  confirmAsaasPaymentAndActivateTenant,
  getStoredAsaasBilling,
  loadTenantConfigByService,
  type StoredAsaasBilling,
  type StoredAsaasInvoice,
} from "@/lib/crm/asaas-activation";
import { resolveCommercialWhatsappDigits } from "@/lib/crm/support-contact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveCommercialWhatsapp(): string {
  return resolveCommercialWhatsappDigits();
}

/**
 * GET /api/crm/operator/checkout?tenant=<uuid>[&paymentId=<id>]
 * Always accessible to authenticated tenant owner/admin (even when trial expired or suspended)
 * so the customer can activate or upgrade their plan via Asaas.
 */
export async function GET(request: NextRequest) {
  const tenantId = request.nextUrl.searchParams.get("tenant") ?? "";
  if (!TENANT_UUID.test(tenantId)) {
    return privateJson({ error: "invalid_tenant" }, 400);
  }

  try {
    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin"]);
    if (!auth) {
      return privateJson({ error: "unauthorized" }, 401);
    }

    const [effectivePlan, masterPlans, dataObj] = await Promise.all([
      getEffectiveTenantPlan(tenantId),
      getMasterPlans(),
      loadTenantConfigByService(tenantId),
    ]);

    const asaasCfg = getAsaasConfig();
    let billing = getStoredAsaasBilling(dataObj);
    let paymentConfirmedNow = false;
    let activatedPlanName: string | undefined;

    // Optional active status check when client is waiting on PIX / Credit Card confirmation
    const paymentId = (request.nextUrl.searchParams.get("paymentId") ?? "").trim();
    if (paymentId && asaasCfg.configured) {
      const ownsPayment =
        billing.latestCheckout?.paymentId === paymentId ||
        (billing.invoices || []).some((inv) => inv.paymentId === paymentId);

      if (ownsPayment) {
        try {
          const livePayment = await getAsaasPayment(paymentId);
          const isPaid = livePayment.status === "RECEIVED" || livePayment.status === "CONFIRMED";
          if (isPaid) {
            const parsedRef = parseCrmExternalReference(livePayment.externalReference);
            if (parsedRef && parsedRef.tenantId === tenantId) {
              const res = await confirmAsaasPaymentAndActivateTenant({
                tenantId,
                planId: parsedRef.planId,
                cycle: parsedRef.cycle,
                payment: livePayment,
                kind: parsedRef.kind,
                actor: "asaas_client_poll",
              });
              paymentConfirmedNow = res.activated;
              activatedPlanName = res.planName;
              const refreshedConfig = await loadTenantConfigByService(tenantId);
              billing = getStoredAsaasBilling(refreshedConfig);
            }
          } else if (billing.latestCheckout?.paymentId === paymentId && livePayment.status) {
            billing = {
              ...billing,
              latestCheckout: {
                ...billing.latestCheckout,
                status: livePayment.status,
              },
            };
          }
        } catch (pollErr) {
          console.warn("[operator-checkout] Live Asaas payment poll warning:", pollErr);
        }
      }
    }

    // Auto-expire abandoned unpaid checkout PIX QR Codes strictly older than 5 minutes so they disappear cleanly
    // from the client financial screen without EVER canceling a fresh (< 5 min) active QR Code!
    const nowMs = Date.now();
    const latestActiveUnexpiredId =
      billing.latestCheckout?.paymentId &&
      String(billing.latestCheckout.status || "").toUpperCase() === "PENDING" &&
      ((billing.latestCheckout.pixLocalExpiresAt && Date.parse(billing.latestCheckout.pixLocalExpiresAt) > nowMs) ||
        (billing.latestCheckout.createdAt && nowMs - Date.parse(billing.latestCheckout.createdAt) < PIX_CHECKOUT_EXPIRY_MS))
        ? billing.latestCheckout.paymentId
        : null;

    const expiredPaymentIdsToClean: string[] = [];
    const cleanedInvoices = (Array.isArray(billing.invoices) ? billing.invoices : []).map((inv) => {
      if (inv.paymentId === latestActiveUnexpiredId) {
        return inv;
      }
      if (isExpiredCheckoutInvoice(inv, nowMs) && String(inv.status || "").toUpperCase() === "PENDING") {
        expiredPaymentIdsToClean.push(inv.paymentId);
        return { ...inv, status: "EXPIRED" };
      }
      return inv;
    });
    const latestIsExpiredPix =
      billing.latestCheckout &&
      billing.latestCheckout.paymentId !== latestActiveUnexpiredId &&
      String(billing.latestCheckout.status || "").toUpperCase() === "PENDING" &&
      String(billing.latestCheckout.billingType || "").toUpperCase() === "PIX" &&
      ((billing.latestCheckout.pixLocalExpiresAt && Date.parse(billing.latestCheckout.pixLocalExpiresAt) <= nowMs) ||
        (billing.latestCheckout.createdAt && nowMs - Date.parse(billing.latestCheckout.createdAt) >= PIX_CHECKOUT_EXPIRY_MS));

    if (expiredPaymentIdsToClean.length > 0 || latestIsExpiredPix) {
      billing = {
        ...billing,
        latestCheckout: latestIsExpiredPix ? undefined : billing.latestCheckout,
        invoices: cleanedInvoices,
        updatedAt: new Date().toISOString(),
      };
      void patchCrmConfig(tenantId, { asaasBilling: billing }).catch(() => {});
      if (asaasCfg.configured && expiredPaymentIdsToClean.length > 0) {
        for (const staleId of expiredPaymentIdsToClean.slice(0, 3)) {
          void deleteAsaasPayment(staleId).catch(() => {});
        }
      }
    }

    const visibleInvoices = (Array.isArray(billing.invoices) ? billing.invoices : []).filter((inv) => {
      const st = String(inv.status || "").toUpperCase();
      if (st === "EXPIRED" || st === "DELETED" || st === "CANCELED") return false;
      if (inv.paymentId === latestActiveUnexpiredId) return true;
      return !isExpiredCheckoutInvoice(inv, nowMs);
    });

    const includeSetupFeeForTenant = false;

    const checkoutCatalog = [
      ...masterPlans.filter((p) => p.status === "active" && p.id !== "crm-trial"),
      TEST_PAYMENT_PLAN,
    ];

    const paidPlans = checkoutCatalog
      .map((p) => {
        const aiTier = resolvePlanAiTier(p);
        const setupFee = resolvePlanSetupFee(p);
        const monthlyBreakdown = calculateCheckoutBreakdown({
          planId: p.id,
          planName: p.name,
          price: p.price,
          setupFee,
          billingCycle: "monthly",
          includeSetupFee: includeSetupFeeForTenant,
        });
        // Keep test plan at R$ 5,00 even if user toggles annual (Asaas minimum is R$ 5,00)
        const annualBreakdown =
          p.id === TEST_PAYMENT_PLAN_ID
            ? monthlyBreakdown
            : calculateCheckoutBreakdown({
                planId: p.id,
                planName: p.name,
                price: p.price,
                setupFee,
                billingCycle: "annual",
                includeSetupFee: includeSetupFeeForTenant,
              });
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          price: p.price,
          setupFee,
          aiTier,
          aiTierMeta: AI_INTELLIGENCE_TIERS[aiTier],
          fairUseUnlimited: isPlanFairUseUnlimited(p),
          quotaLimit: p.quotaLimit,
          maxOperators: p.maxOperators,
          maxWhatsappConnections: p.maxWhatsappConnections,
          featuresCount: p.features.length,
          featureBullets: p.featureBullets,
          isPopular: Boolean(p.isPopular),
          monthly: monthlyBreakdown,
          annual: annualBreakdown,
        };
      });

    const businessDetails = (dataObj.businessDetails && typeof dataObj.businessDetails === "object"
      ? dataObj.businessDetails
      : {}) as Record<string, string>;

    return privateJson({
      asaasConfigured: asaasCfg.configured,
      paymentConfirmedNow,
      activatedPlanName,
      includeSetupFeeForTenant,
      currentPlan: {
        planId: effectivePlan.planId,
        planName: effectivePlan.planName,
        isTrial: Boolean(effectivePlan.isTrial),
        trialStatus: effectivePlan.trialStatus,
        trialDaysLeft: effectivePlan.trialDaysLeft,
        isSuspended: effectivePlan.isSuspended,
        suspensionReason: effectivePlan.suspensionReason,
        status: effectivePlan.status,
        dueDate: effectivePlan.dueDate,
      },
      customerDefaults: {
        name: businessDetails.ownerName || auth.tenants.find((t) => t.id === tenantId)?.name || "",
        email: businessDetails.ownerEmail || auth.operatorEmail || "",
        phone: businessDetails.businessWhatsapp || "",
        cpfCnpj: businessDetails.document || "",
      },
      plans: paidPlans,
      billing: {
        asaasSubscriptionId: billing.asaasSubscriptionId || null,
        subscriptionStatus: billing.subscriptionStatus || null,
        setupFeePaid: Boolean(billing.setupFeePaid),
        latestCheckout: billing.latestCheckout || null,
        invoices: visibleInvoices,
      },
      commercialWhatsapp: resolveCommercialWhatsapp(),
    });
  } catch (err) {
    return privateJson(
      { error: "checkout_load_failed", message: err instanceof Error ? err.message : "Erro ao carregar checkout." },
      503
    );
  }
}

/**
 * POST /api/crm/operator/checkout
 * Creates an Asaas payment (PIX QR Code, Credit Card link, or Boleto) for the chosen commercial plan.
 * Always allowed for authenticated tenant owner/admin even when suspended / trial expired.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return privateJson({ error: "json_required" }, 415);
  }

  try {
    const asaasCfg = getAsaasConfig();
    if (!asaasCfg.configured) {
      return privateJson(
        {
          error: "asaas_not_configured",
          message: "O pagamento online via Asaas ainda está sendo ativado. Tente novamente em instantes.",
        },
        503
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    const planId = typeof body.planId === "string" ? body.planId.trim() : "";
    const billingCycle: CheckoutBillingCycle = body.billingCycle === "annual" ? "annual" : "monthly";
    const rawMethod = typeof body.billingType === "string" ? body.billingType.trim().toUpperCase() : "PIX";
    const billingType: AsaasBillingType =
      rawMethod === "CREDIT_CARD" || rawMethod === "BOLETO" ? rawMethod : "PIX";

    if (body.termsAccepted !== true) {
      return privateJson(
        {
          error: "terms_not_accepted",
          message: "É obrigatório aceitar os Termos de Uso, Política de Privacidade (LGPD) e Regras de Cobrança antes de gerar o pagamento.",
        },
        400
      );
    }

    if (!TENANT_UUID.test(tenantId)) {
      return privateJson({ error: "invalid_tenant", message: "Empresa inválida." }, 400);
    }

    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin"]);
    if (!auth) {
      return privateJson(
        {
          error: "unauthorized",
          message: "Sua sessão expirou ou você não tem permissão de faturamento. Faça login novamente para gerar o pagamento.",
        },
        401
      );
    }

    const [effectivePlan, masterPlans, dataObj] = await Promise.all([
      getEffectiveTenantPlan(tenantId),
      getMasterPlans(),
      loadTenantConfigByService(tenantId),
    ]);

    const targetPlan =
      planId === TEST_PAYMENT_PLAN_ID
        ? TEST_PAYMENT_PLAN
        : masterPlans.find(
            (p) => p.status === "active" && p.id !== "crm-trial" && p.id === planId
          );
    if (!targetPlan) {
      return privateJson({ error: "invalid_plan", message: "Plano comercial inválido ou inativo." }, 400);
    }

    const businessDetails = (dataObj.businessDetails && typeof dataObj.businessDetails === "object"
      ? { ...dataObj.businessDetails }
      : {}) as Record<string, string>;

    const cpfCnpjRaw = typeof body.cpfCnpj === "string" ? body.cpfCnpj : businessDetails.document || "";
    const cleanCpfCnpj = normalizeCpfCnpj(cpfCnpjRaw);
    if (!isValidCpfCnpj(cleanCpfCnpj)) {
      return privateJson(
        {
          error: "invalid_cpf_cnpj",
          message: "Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido para emissão da cobrança no Asaas.",
        },
        400
      );
    }

    const tenantName = auth.tenants.find((t) => t.id === tenantId)?.name || "Empresa Cliente";
    const customerName =
      (typeof body.customerName === "string" && body.customerName.trim()) ||
      businessDetails.ownerName ||
      tenantName;
    const customerEmail =
      (typeof body.customerEmail === "string" && body.customerEmail.trim().toLowerCase()) ||
      businessDetails.ownerEmail ||
      auth.operatorEmail ||
      "";
    const customerPhone =
      (typeof body.customerPhone === "string" ? body.customerPhone : businessDetails.businessWhatsapp || "").replace(/\D/g, "");

    if (!customerEmail || !customerEmail.includes("@")) {
      return privateJson(
        { error: "invalid_email", message: "Informe um e-mail válido para receber o recibo do pagamento." },
        400
      );
    }

    const billing = getStoredAsaasBilling(dataObj);
    const includeSetupFee = false;

    // Auto-cancel any previous unpaid non-subscription PENDING PIX/checkout Asaas payment
    // so regenerating a QR Code immediately voids the old one and never leaves stale charges.
    const canceledPrevIds = new Set<string>();
    const pendingIdsToCancel = new Set<string>();
    if (
      billing.latestCheckout?.paymentId &&
      (billing.latestCheckout.status || "").toUpperCase() === "PENDING"
    ) {
      pendingIdsToCancel.add(billing.latestCheckout.paymentId);
    }
    for (const inv of Array.isArray(billing.invoices) ? billing.invoices : []) {
      if (
        inv?.paymentId &&
        !inv.subscriptionId &&
        (inv.status || "").toUpperCase() === "PENDING" &&
        (inv.billingType || "").toUpperCase() === "PIX"
      ) {
        pendingIdsToCancel.add(inv.paymentId);
      }
    }
    for (const oldPaymentId of pendingIdsToCancel) {
      canceledPrevIds.add(oldPaymentId);
      try {
        await deleteAsaasPayment(oldPaymentId);
      } catch (cancelErr) {
        console.warn("[operator-checkout] Previous pending payment cleanup warning:", cancelErr);
      }
    }

    const effectiveCycle: CheckoutBillingCycle =
      targetPlan.id === TEST_PAYMENT_PLAN_ID ? "monthly" : billingCycle;
    const breakdown = calculateCheckoutBreakdown({
      planId: targetPlan.id,
      planName: targetPlan.name,
      price: targetPlan.price,
      setupFee: resolvePlanSetupFee(targetPlan),
      billingCycle: effectiveCycle,
      includeSetupFee,
    });

    // 1. Find or create Asaas customer
    const customer = await findOrCreateAsaasCustomer({
      name: customerName,
      email: customerEmail,
      cpfCnpj: cleanCpfCnpj,
      mobilePhone: customerPhone,
      externalReference: `crm_tenant:${tenantId}`,
    });

    // 2. Create Asaas payment for activation/upgrade
    const dueDate =
      billingType === "BOLETO"
        ? formatBrazilDateYmd(new Date(Date.now() + 3 * 86400000))
        : formatBrazilDateYmd(new Date());

    const refKind = includeSetupFee ? "act" : "upg";
    const externalReference = buildCrmExternalReference(refKind, tenantId, targetPlan.id, effectiveCycle);
    const cycleLabel = effectiveCycle === "annual" ? "Anual (-20%)" : "Mensal";
    const description = breakdown.includeSetupFee
      ? `Novaes CRM IA - Plano ${targetPlan.name} (${cycleLabel}) + Taxa de Implantação única`
      : `Novaes CRM IA - Plano ${targetPlan.name} (${cycleLabel})`;

    const payment = await createAsaasPayment({
      customer: customer.id,
      billingType,
      value: breakdown.totalDueTodayBrl,
      dueDate,
      description,
      externalReference,
    });

    // 3. Fetch PIX QR Code immediately when billingType === PIX (with one quick retry if Asaas is still generating it)
    let pixQrCode: { encodedImage: string; payload: string; expirationDate: string } | null = null;
    let pixQrWarning: string | null = null;
    if (billingType === "PIX") {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          pixQrCode = await getAsaasPixQrCode(payment.id);
          if (pixQrCode?.encodedImage || pixQrCode?.payload) {
            pixQrWarning = null;
            break;
          }
        } catch (qrErr) {
          const msg = qrErr instanceof Error ? qrErr.message : String(qrErr);
          console.warn(`[operator-checkout] PIX QR attempt ${attempt} failed:`, msg);
          pixQrWarning = msg.startsWith("asaas_error:") ? msg.slice("asaas_error:".length) : msg;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 650));
          }
        }
      }
    }

    const nowIso = new Date().toISOString();
    const pixLocalExpiresAt = billingType === "PIX" ? new Date(Date.now() + PIX_CHECKOUT_EXPIRY_MS).toISOString() : null;
    const newInvoice: StoredAsaasInvoice = {
      paymentId: payment.id,
      subscriptionId: payment.subscription || null,
      planId: targetPlan.id,
      planName: targetPlan.name,
      billingCycle: effectiveCycle,
      billingType,
      value: breakdown.totalDueTodayBrl,
      setupFeeIncluded: breakdown.includeSetupFee,
      setupFeeBrl: Number((breakdown.setupFeeCents / 100).toFixed(2)),
      status: payment.status || "PENDING",
      dueDate: payment.dueDate || dueDate,
      invoiceUrl: payment.invoiceUrl || null,
      bankSlipUrl: payment.bankSlipUrl || null,
      createdAt: nowIso,
    };

    const existingInvoices = (Array.isArray(billing.invoices) ? billing.invoices : []).map((inv) =>
      canceledPrevIds.has(inv.paymentId)
        ? { ...inv, status: "DELETED" }
        : inv
    );
    const updatedBilling: StoredAsaasBilling = {
      ...billing,
      asaasCustomerId: customer.id,
      latestCheckout: {
        paymentId: payment.id,
        planId: targetPlan.id,
        planName: targetPlan.name,
        billingCycle: effectiveCycle,
        billingType,
        value: breakdown.totalDueTodayBrl,
        setupFeeBrl: Number((breakdown.setupFeeCents / 100).toFixed(2)),
        recurringBrl: breakdown.recurringAmountBrl,
        status: payment.status || "PENDING",
        dueDate: payment.dueDate || dueDate,
        invoiceUrl: payment.invoiceUrl || null,
        bankSlipUrl: payment.bankSlipUrl || null,
        pixEncodedImage: pixQrCode?.encodedImage || null,
        pixPayload: pixQrCode?.payload || null,
        pixExpirationDate: pixQrCode?.expirationDate || null,
        pixLocalExpiresAt,
        createdAt: nowIso,
      },
      invoices: [newInvoice, ...existingInvoices.filter((i) => i.paymentId !== payment.id)].slice(0, 60),
      updatedAt: nowIso,
    };

    // Persist CPF/CNPJ & billing snapshot cleanly without overwriting other tenant config keys
    businessDetails.document = cleanCpfCnpj;
    if (!businessDetails.ownerName && customerName) businessDetails.ownerName = customerName;
    if (!businessDetails.ownerEmail && customerEmail) businessDetails.ownerEmail = customerEmail;
    if (!businessDetails.businessWhatsapp && customerPhone) businessDetails.businessWhatsapp = customerPhone;

    const prevTerms = (dataObj as Record<string, unknown>).termsAcceptance as
      | { marketingConsent?: boolean; marketingConsentAt?: string | null }
      | undefined;
    const resolvedMarketingConsent =
      typeof body.marketingConsent === "boolean"
        ? body.marketingConsent
        : Boolean(prevTerms?.marketingConsent);

    await patchCrmConfig(tenantId, {
      asaasBilling: updatedBilling,
      businessDetails,
      termsAcceptance: {
        accepted: true,
        acceptedAt: nowIso,
        version: "2026-lgpd-v2",
        marketingConsent: resolvedMarketingConsent,
        marketingConsentAt: resolvedMarketingConsent
          ? prevTerms?.marketingConsentAt || nowIso
          : null,
      },
    });

    return privateJson(
      {
        ok: true,
        payment: {
          id: payment.id,
          status: payment.status,
          billingType: payment.billingType,
          value: payment.value,
          dueDate: payment.dueDate,
          invoiceUrl: payment.invoiceUrl || null,
          bankSlipUrl: payment.bankSlipUrl || null,
        },
        pixQrCode,
        pixQrWarning,
        pixLocalExpiresAt,
        createdAt: nowIso,
        breakdown,
      },
      201
    );
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Erro ao gerar cobrança no Asaas.";
    const friendly = rawMsg.startsWith("asaas_error:")
      ? rawMsg.slice("asaas_error:".length)
      : "Não foi possível gerar o pagamento agora. Verifique os dados informados e tente novamente.";
    return privateJson({ error: "checkout_create_failed", message: friendly }, 502);
  }
}

/**
 * DELETE /api/crm/operator/checkout
 * Cancels the tenant's recurring Asaas auto-renewal while preserving access until paidThrough/dueDate.
 */
export async function DELETE(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return privateJson({ error: "origin_forbidden" }, 403);
  }

  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    const cancelReason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";

    if (!TENANT_UUID.test(tenantId)) {
      return privateJson({ error: "invalid_tenant", message: "Empresa inválida." }, 400);
    }

    const auth = await authorizeCrmTenant(request, tenantId, ["owner", "admin"]);
    if (!auth) {
      return privateJson({ error: "unauthorized", message: "Acesso não autorizado." }, 401);
    }

    const dataObj = await loadTenantConfigByService(tenantId);
    const billing = getStoredAsaasBilling(dataObj);
    const subId = billing.asaasSubscriptionId;

    if (!subId) {
      return privateJson(
        { error: "no_active_subscription", message: "Não há assinatura recorrente automática ativa no Asaas." },
        404
      );
    }

    const asaasCfg = getAsaasConfig();
    if (asaasCfg.configured) {
      await cancelAsaasSubscription(subId);
    }

    const nowIso = new Date().toISOString();
    const updatedBilling: StoredAsaasBilling & { subscriptionCanceledAt?: string; cancelReason?: string } = {
      ...billing,
      subscriptionStatus: "CANCELED",
      subscriptionCanceledAt: nowIso,
      cancelReason,
      updatedAt: nowIso,
    };

    await patchCrmConfig(tenantId, { asaasBilling: updatedBilling });
    await recordPlanAudit({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actor: auth.operatorEmail || "client_owner",
      planId: dataObj.plan?.planId || "unknown",
      planName: dataObj.plan?.name || "Plano",
      action: "update",
      vigencia: "next_cycle",
      newValues: { asaasSubscriptionId: subId, subscriptionStatus: "CANCELED", cancelReason },
      affectedTenantsCount: 1,
      affectedTenants: [tenantId],
      timestamp: nowIso,
    });

    return privateJson({
      canceled: true,
      subscriptionStatus: "CANCELED",
      paidThrough: dataObj.plan?.paidThrough || dataObj.plan?.dueDate || null,
      message: "Renovação automática cancelada com sucesso. Seu acesso continua ativo até o fim do período já pago.",
    });
  } catch (err) {
    return privateJson(
      {
        error: "subscription_cancel_failed",
        message: err instanceof Error ? err.message : "Não foi possível cancelar a renovação agora.",
      },
      502
    );
  }
}
