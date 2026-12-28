import "server-only";
import type { StoredTenantConfig } from "./settings-types";
import {
  getMasterPlans,
  getSupabaseConfig,
  replaceTenantPlan,
  syncTenantUsageLimits,
  enforceTenantOperatorLimit,
  invalidateEffectivePlanCache,
  recordPlanAudit,
  ensureRedisReady,
  type CrmPlan,
} from "./plans";
import { syncWhatsappChannelsForPlanLimit } from "./whatsapp-slots";
import { patchCrmConfig } from "./tenant-access";
import {
  createAsaasSubscription,
  updateAsaasSubscription,
  type AsaasBillingType,
  type AsaasPayment,
} from "./asaas";
import {
  buildCrmExternalReference,
  calculateCheckoutBreakdown,
  computeNextCycleDate,
  type CheckoutBillingCycle,
} from "./checkout-provider";
import { TEST_PAYMENT_PLAN, TEST_PAYMENT_PLAN_ID } from "./commercial-catalog";
import { notifyAsaasPaymentConfirmed } from "./lifecycle-notifications";
import { notifyPaymentOverdueEmail } from "./resend-email";

export type StoredAsaasInvoice = {
  paymentId: string;
  subscriptionId?: string | null;
  planId: string;
  planName: string;
  billingCycle: CheckoutBillingCycle;
  billingType: AsaasBillingType;
  value: number;
  setupFeeIncluded: boolean;
  setupFeeBrl?: number;
  status: string;
  dueDate: string;
  paidAt?: string | null;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  transactionReceiptUrl?: string | null;
  createdAt: string;
};

export type StoredAsaasBilling = {
  asaasCustomerId?: string;
  asaasSubscriptionId?: string;
  subscriptionPlanId?: string;
  subscriptionCycle?: CheckoutBillingCycle;
  subscriptionStatus?: string;
  setupFeePaid?: boolean;
  setupFeePaidAt?: string;
  processedPaymentIds?: string[];
  latestCheckout?: {
    paymentId: string;
    planId: string;
    planName: string;
    billingCycle: CheckoutBillingCycle;
    billingType: AsaasBillingType;
    value: number;
    setupFeeBrl: number;
    recurringBrl: number;
    status: string;
    dueDate: string;
    invoiceUrl?: string | null;
    bankSlipUrl?: string | null;
    pixEncodedImage?: string | null;
    pixPayload?: string | null;
    pixExpirationDate?: string | null;
    pixLocalExpiresAt?: string | null;
    createdAt: string;
  };
  invoices?: StoredAsaasInvoice[];
  updatedAt?: string;
};

export async function loadTenantConfigByService(tenantId: string): Promise<StoredTenantConfig> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) throw new Error("plan_service_not_configured");

  const res = await fetch(
    `${url}/rest/v1/crm_tenant_settings?tenant_id=eq.${encodeURIComponent(tenantId)}&select=business_description&limit=1`,
    {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }
  );
  if (!res.ok) throw new Error(`tenant_settings_read_failed:${res.status}`);
  const rows = (await res.json()) as Array<{ business_description?: string }>;
  const raw = rows[0]?.business_description;
  if (typeof raw === "string" && raw.trim().startsWith("{")) {
    return JSON.parse(raw) as StoredTenantConfig;
  }
  return {};
}

export function getStoredAsaasBilling(config: StoredTenantConfig): StoredAsaasBilling {
  const raw = (config as Record<string, unknown>).asaasBilling;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as StoredAsaasBilling;
  }
  return {};
}

export async function confirmAsaasPaymentAndActivateTenant(params: {
  tenantId: string;
  planId: string;
  cycle: CheckoutBillingCycle;
  payment: AsaasPayment;
  kind: "act" | "sub" | "upg" | "rec";
  actor?: string;
}): Promise<{
  activated: boolean;
  alreadyProcessed?: boolean;
  planName?: string;
  subscriptionId?: string;
}> {
  const { tenantId, planId, cycle, payment, kind, actor = "asaas_webhook" } = params;
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) throw new Error("plan_service_not_configured");

  // Distributed lock prevents duplicate activation if webhook + polling arrive at the exact same ms
  const redis = await ensureRedisReady();
  const lockKey = `crm:lock:asaas_pay:${payment.id}`;
  let lockAcquired = false;
  if (redis) {
    const acquired = await redis.set(lockKey, "1", "EX", 30, "NX").catch(() => null);
    if (acquired !== "OK") {
      return { activated: false, alreadyProcessed: true };
    }
    lockAcquired = true;
  }

  try {
    const dataObj = await loadTenantConfigByService(tenantId);
    const billing = getStoredAsaasBilling(dataObj);
    const processedIds = Array.isArray(billing.processedPaymentIds) ? [...billing.processedPaymentIds] : [];

    if (processedIds.includes(payment.id)) {
      return {
        activated: true,
        alreadyProcessed: true,
        subscriptionId: billing.asaasSubscriptionId,
      };
    }

    const masterPlans = await getMasterPlans();
    const targetPlan: CrmPlan | undefined =
      planId === TEST_PAYMENT_PLAN_ID
        ? TEST_PAYMENT_PLAN
        : masterPlans.find((p) => p.id === planId && p.status === "active" && p.id !== "crm-trial");
    if (!targetPlan) {
      throw new Error(`target_plan_not_found:${planId}`);
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const nextDueDate = computeNextCycleDate(cycle, now);
    const breakdown = calculateCheckoutBreakdown({
      planId: targetPlan.id,
      planName: targetPlan.name,
      price: targetPlan.price,
      setupFee: targetPlan.setupFee,
      billingCycle: cycle,
      includeSetupFee: false,
    });

    // 1. Update tenant's official commercial plan (preserving all tenant data & WhatsApps)
    const nextPlanDoc = {
      planId: targetPlan.id,
      name: targetPlan.name,
      price: breakdown.monthlyPriceFormatted,
      setupFee: targetPlan.setupFee,
      aiTier: targetPlan.aiTier,
      fairUseUnlimited: targetPlan.fairUseUnlimited ?? true,
      billingCycle: cycle,
      billingAmountCents: breakdown.recurringAmountCents,
      paidThrough: nextDueDate,
      quotaLimit: targetPlan.quotaLimit,
      maxOperators: targetPlan.maxOperators,
      maxWhatsappConnections: targetPlan.maxWhatsappConnections,
      dueDate: nextDueDate,
      status: "paid",
      autoBlock: true,
      isTrial: false,
      trialConvertedAt: dataObj.plan?.isTrial ? nowIso : dataObj.plan?.trialConvertedAt,
      contractedPlan: {
        quotaLimit: targetPlan.quotaLimit,
        features: targetPlan.features,
        price: breakdown.monthlyPriceFormatted,
        maxOperators: targetPlan.maxOperators,
        maxWhatsappConnections: targetPlan.maxWhatsappConnections,
        version: targetPlan.version,
        contractedAt: nowIso,
      },
    };

    await replaceTenantPlan(tenantId, nextPlanDoc, url, serviceKey);

    // 2. Reactivate tenant if it was suspended due to trial expiry or overdue payment
    const prevSuspension = dataObj.suspension;
    const shouldClearSuspension =
      !prevSuspension?.isSuspended ||
      dataObj.plan?.isTrial ||
      dataObj.plan?.status === "pending" ||
      dataObj.plan?.status === "trial";

    if (shouldClearSuspension) {
      await fetch(`${url}/rest/v1/crm_tenants?id=eq.${encodeURIComponent(tenantId)}`, {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "active" }),
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      }).catch(() => {});
    }

    // 3. Sync technical plan limits (quota, WhatsApp slots, operators)
    await syncTenantUsageLimits(tenantId, targetPlan.quotaLimit, url, serviceKey);
    await syncWhatsappChannelsForPlanLimit(tenantId, targetPlan.maxWhatsappConnections, url, serviceKey);
    await enforceTenantOperatorLimit(tenantId, targetPlan.maxOperators, url, serviceKey);

    // 4. Ensure recurring Asaas subscription for NEXT cycle (charging ONLY recurring price, never setup fee!)
    let subscriptionId = payment.subscription || billing.asaasSubscriptionId || undefined;
    const customerId = payment.customer || billing.asaasCustomerId;

    if (
      targetPlan.id !== TEST_PAYMENT_PLAN_ID &&
      !payment.subscription &&
      customerId &&
      (kind === "act" || kind === "upg")
    ) {
      const subRef = buildCrmExternalReference("sub", tenantId, targetPlan.id, cycle);
      const subCycle = cycle === "annual" ? "YEARLY" : "MONTHLY";
      const subBillingType: AsaasBillingType =
        payment.billingType === "CREDIT_CARD" || payment.billingType === "BOLETO"
          ? payment.billingType
          : "PIX";
      const subDesc = `Novaes CRM IA - Plano ${targetPlan.name} (${cycle === "annual" ? "Anual" : "Mensal"})`;

      try {
        if (subscriptionId) {
          const updatedSub = await updateAsaasSubscription(subscriptionId, {
            value: breakdown.recurringAmountBrl,
            billingType: subBillingType,
            cycle: subCycle,
            description: subDesc,
            externalReference: subRef,
            updatePendingPayments: false,
          });
          subscriptionId = updatedSub.id || subscriptionId;
        } else {
          const createdSub = await createAsaasSubscription({
            customer: customerId,
            billingType: subBillingType,
            value: breakdown.recurringAmountBrl,
            nextDueDate,
            cycle: subCycle,
            description: subDesc,
            externalReference: subRef,
          });
          subscriptionId = createdSub.id;
        }
      } catch (subErr) {
        console.error(`[asaas-activation] Subscription sync warning for tenant ${tenantId}:`, subErr);
      }
    }

    // 5. Update Asaas billing history & Master paymentHistory
    processedIds.unshift(payment.id);
    const existingInvoices = Array.isArray(billing.invoices) ? [...billing.invoices] : [];
    const invIdx = existingInvoices.findIndex((i) => i.paymentId === payment.id);
    const paidDate = payment.paymentDate || payment.confirmedDate || nowIso;

    if (invIdx >= 0) {
      existingInvoices[invIdx] = {
        ...existingInvoices[invIdx],
        status: payment.status || "RECEIVED",
        paidAt: paidDate,
        subscriptionId: subscriptionId || existingInvoices[invIdx].subscriptionId,
        invoiceUrl: payment.invoiceUrl || existingInvoices[invIdx].invoiceUrl,
        transactionReceiptUrl: payment.transactionReceiptUrl || existingInvoices[invIdx].transactionReceiptUrl,
      };
    } else {
      existingInvoices.unshift({
        paymentId: payment.id,
        subscriptionId: subscriptionId || null,
        planId: targetPlan.id,
        planName: targetPlan.name,
        billingCycle: cycle,
        billingType: payment.billingType || "PIX",
        value: Number(payment.value || breakdown.recurringAmountBrl),
        setupFeeIncluded: kind === "act",
        status: payment.status || "RECEIVED",
        dueDate: payment.dueDate || nextDueDate,
        paidAt: paidDate,
        invoiceUrl: payment.invoiceUrl || null,
        bankSlipUrl: payment.bankSlipUrl || null,
        transactionReceiptUrl: payment.transactionReceiptUrl || null,
        createdAt: nowIso,
      });
    }

    const updatedBilling: StoredAsaasBilling = {
      ...billing,
      asaasCustomerId: customerId || billing.asaasCustomerId,
      asaasSubscriptionId: subscriptionId,
      subscriptionPlanId: targetPlan.id,
      subscriptionCycle: cycle,
      subscriptionStatus: "ACTIVE",
      setupFeePaid: billing.setupFeePaid || kind === "act" || true,
      setupFeePaidAt: billing.setupFeePaidAt || nowIso,
      processedPaymentIds: processedIds.slice(0, 100),
      latestCheckout:
        billing.latestCheckout?.paymentId === payment.id
          ? { ...billing.latestCheckout, status: payment.status || "RECEIVED" }
          : billing.latestCheckout,
      invoices: existingInvoices.slice(0, 60),
      updatedAt: nowIso,
    };

    const existingPaymentHistory = Array.isArray(dataObj.paymentHistory) ? [...dataObj.paymentHistory] : [];
    if (!existingPaymentHistory.some((entry) => entry.asaasPaymentId === payment.id)) {
      existingPaymentHistory.unshift({
        id: `pay_${payment.id}`,
        asaasPaymentId: payment.id,
        planId: targetPlan.id,
        planName: targetPlan.name,
        amount: Number(payment.value || breakdown.recurringAmountBrl).toFixed(2).replace(".", ","),
        billingCycle: cycle,
        method: `Asaas (${payment.billingType || "PIX"})`,
        status: "paid",
        paidAt: paidDate,
        dueDate: nextDueDate,
        receiptUrl: payment.transactionReceiptUrl || payment.invoiceUrl || null,
      });
    }

    const configPatch: Record<string, unknown> = {
      asaasBilling: updatedBilling,
      paymentHistory: existingPaymentHistory.slice(0, 60),
    };
    if (shouldClearSuspension) {
      configPatch.suspension = {
        isSuspended: false,
        publicReason: "",
        internalNote: "",
        updatedAt: nowIso,
        actor,
      };
    }

    await patchCrmConfig(tenantId, configPatch);

    // Clear trial & effective plan Redis caches immediately
    await invalidateEffectivePlanCache(tenantId);
    if (redis) {
      await redis.del(`crm:trial:active:${tenantId}`).catch(() => {});
    }

    await recordPlanAudit({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actor,
      planId: targetPlan.id,
      planName: targetPlan.name,
      action: "payment_marked_paid",
      vigencia: "immediate",
      newValues: {
        asaasPaymentId: payment.id,
        asaasSubscriptionId: subscriptionId,
        value: payment.value,
        billingType: payment.billingType,
        billingCycle: cycle,
        dueDate: nextDueDate,
      },
      affectedTenantsCount: 1,
      affectedTenants: [tenantId],
      timestamp: nowIso,
    });

    // Notify Master & paying client via official WhatsApp (non-blocking)
    const biz = (dataObj.businessDetails && typeof dataObj.businessDetails === "object"
      ? dataObj.businessDetails
      : {}) as Record<string, string>;
    let tenantDisplayName = biz.ownerName || tenantId;
    try {
      const rT = await fetch(`${url}/rest/v1/crm_tenants?id=eq.${encodeURIComponent(tenantId)}&select=name&limit=1`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (rT.ok) {
        const rows = (await rT.json()) as Array<{ name?: string }>;
        if (rows[0]?.name) tenantDisplayName = rows[0].name;
      }
    } catch {}
    const customDomain = (process.env.CRM_CUSTOM_DOMAIN || "crm.novaesweb.site").trim();
    const rawSlug =
      typeof (dataObj as Record<string, unknown>).privateAccessSlug === "string"
        ? String((dataObj as Record<string, unknown>).privateAccessSlug)
        : typeof biz.privateAccessSlug === "string"
          ? biz.privateAccessSlug
          : "";
    const panelUrl = rawSlug
      ? `https://${customDomain}/acesso-${rawSlug}`
      : `https://${customDomain}/entrar`;

    void notifyAsaasPaymentConfirmed({
      tenantName: tenantDisplayName,
      ownerName: biz.ownerName,
      ownerPhone: biz.businessWhatsapp,
      ownerEmail: biz.ownerEmail,
      planName: targetPlan.name,
      billingCycle: cycle,
      valueBrl: Number(payment.value || breakdown.recurringAmountBrl),
      billingType: payment.billingType || "PIX",
      paymentId: payment.id,
      paidAt: paidDate,
      nextDueDate,
      panelUrl,
      receiptUrl: payment.transactionReceiptUrl || payment.invoiceUrl || undefined,
    }).catch(() => {});

    return {
      activated: true,
      planName: targetPlan.name,
      subscriptionId,
    };
  } finally {
    if (lockAcquired && redis) {
      await redis.del(lockKey).catch(() => {});
    }
  }
}

export async function markAsaasPaymentOverdue(params: {
  tenantId: string;
  payment: AsaasPayment;
}): Promise<void> {
  const { tenantId, payment } = params;
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return;

  const dataObj = await loadTenantConfigByService(tenantId);
  const billing = getStoredAsaasBilling(dataObj);
  const invoices = Array.isArray(billing.invoices) ? [...billing.invoices] : [];
  const idx = invoices.findIndex((i) => i.paymentId === payment.id);
  if (idx >= 0) {
    invoices[idx] = { ...invoices[idx], status: "OVERDUE" };
  }

  const nextPlan = {
    ...(dataObj.plan || {}),
    status: "pending",
  };
  await replaceTenantPlan(tenantId, nextPlan, url, serviceKey).catch(() => {});
  const overdueNotified = Array.isArray((billing as Record<string, unknown>).overdueNotifiedPaymentIds)
    ? ([...((billing as Record<string, unknown>).overdueNotifiedPaymentIds as string[])])
    : [];
  const shouldNotifyOverdue = Boolean(payment.id) && !overdueNotified.includes(payment.id);
  if (shouldNotifyOverdue) {
    overdueNotified.unshift(payment.id);
  }

  await patchCrmConfig(tenantId, {
    asaasBilling: {
      ...billing,
      invoices,
      overdueNotifiedPaymentIds: overdueNotified.slice(0, 60),
      updatedAt: new Date().toISOString(),
    },
  }).catch(() => {});
  await invalidateEffectivePlanCache(tenantId);

  if (shouldNotifyOverdue) {
    const biz = (dataObj.businessDetails && typeof dataObj.businessDetails === "object"
      ? dataObj.businessDetails
      : {}) as Record<string, string>;
    let tenantDisplayName = biz.ownerName || tenantId;
    try {
      const rT = await fetch(`${url}/rest/v1/crm_tenants?id=eq.${encodeURIComponent(tenantId)}&select=name&limit=1`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (rT.ok) {
        const rows = (await rT.json()) as Array<{ name?: string }>;
        if (rows[0]?.name) tenantDisplayName = rows[0].name;
      }
    } catch {}

    const customDomain = (process.env.CRM_CUSTOM_DOMAIN || "crm.novaesweb.site").trim();
    const rawSlug =
      typeof (dataObj as Record<string, unknown>).privateAccessSlug === "string"
        ? String((dataObj as Record<string, unknown>).privateAccessSlug)
        : "";
    const panelUrl = rawSlug
      ? `https://${customDomain}/acesso-${rawSlug}`
      : `https://${customDomain}/entrar`;

    void notifyPaymentOverdueEmail({
      tenantName: tenantDisplayName,
      ownerName: biz.ownerName,
      ownerEmail: biz.ownerEmail,
      planName: String(dataObj.plan?.name || "Novaes CRM IA"),
      valueBrl: Number(payment.value || 0),
      dueDate: String(payment.dueDate || dataObj.plan?.dueDate || new Date().toISOString().slice(0, 10)),
      paymentId: payment.id,
      invoiceUrl: payment.invoiceUrl || payment.bankSlipUrl || undefined,
      panelUrl,
    }).catch(() => {});
  }
}
