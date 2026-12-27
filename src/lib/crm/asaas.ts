import "server-only";

export type AsaasBillingType = "PIX" | "CREDIT_CARD" | "BOLETO" | "UNDEFINED";
export type AsaasSubscriptionCycle = "MONTHLY" | "YEARLY";

export type AsaasCustomer = {
  id: string;
  name: string;
  email?: string;
  cpfCnpj?: string;
  mobilePhone?: string;
  externalReference?: string;
};

export type AsaasPayment = {
  id: string;
  customer: string;
  subscription?: string | null;
  value: number;
  netValue?: number;
  billingType: AsaasBillingType;
  status: string;
  dueDate: string;
  paymentDate?: string | null;
  confirmedDate?: string | null;
  description?: string;
  externalReference?: string;
  invoiceUrl?: string;
  bankSlipUrl?: string;
  transactionReceiptUrl?: string;
};

export type AsaasPixQrCode = {
  encodedImage: string;
  payload: string;
  expirationDate: string;
};

export type AsaasSubscription = {
  id: string;
  customer: string;
  billingType: AsaasBillingType;
  value: number;
  nextDueDate: string;
  cycle: AsaasSubscriptionCycle;
  status: string;
  description?: string;
  externalReference?: string;
};

export function getAsaasConfig() {
  const apiKey = (process.env.ASAAS_API_KEY ?? "").trim();
  const baseUrl = (process.env.ASAAS_API_BASE_URL || "https://api.asaas.com/v3").trim().replace(/\/$/, "");
  const webhookToken = (process.env.ASAAS_WEBHOOK_TOKEN ?? "").trim();
  return {
    apiKey,
    baseUrl,
    webhookToken,
    configured: apiKey.length >= 16,
  };
}

async function asaasRequest<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: Record<string, unknown> } = {}
): Promise<T> {
  const { apiKey, baseUrl, configured } = getAsaasConfig();
  if (!configured) {
    throw new Error("asaas_not_configured");
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      access_token: apiKey,
      "User-Agent": "NovaesWeb-CRM-AI/1.0",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errors = (parsed as { errors?: Array<{ description?: string; code?: string }> } | null)?.errors;
    const description = errors?.map((e) => e.description || e.code).filter(Boolean).join(" · ");
    throw new Error(description ? `asaas_error:${description}` : `asaas_http_${response.status}`);
  }

  return parsed as T;
}

export async function findOrCreateAsaasCustomer(input: {
  name: string;
  email: string;
  cpfCnpj: string;
  mobilePhone?: string;
  externalReference: string;
}): Promise<AsaasCustomer> {
  const cleanCpfCnpj = input.cpfCnpj.replace(/\D/g, "");
  const cleanPhone = (input.mobilePhone || "").replace(/\D/g, "");

  // 1. Try finding existing customer by externalReference or cpfCnpj
  try {
    const byRef = await asaasRequest<{ data?: AsaasCustomer[] }>(
      `/customers?externalReference=${encodeURIComponent(input.externalReference)}&limit=1`
    );
    if (byRef.data?.[0]?.id) {
      const existing = byRef.data[0];
      // Ensure cpfCnpj/email are up to date
      if (existing.cpfCnpj !== cleanCpfCnpj || (input.email && existing.email !== input.email)) {
        return await asaasRequest<AsaasCustomer>(`/customers/${existing.id}`, {
          method: "PUT",
          body: {
            name: input.name,
            email: input.email,
            cpfCnpj: cleanCpfCnpj,
            ...(cleanPhone.length >= 10 ? { mobilePhone: cleanPhone } : {}),
            notificationDisabled: false,
          },
        });
      }
      return existing;
    }
  } catch {}

  try {
    const byDoc = await asaasRequest<{ data?: AsaasCustomer[] }>(
      `/customers?cpfCnpj=${encodeURIComponent(cleanCpfCnpj)}&limit=1`
    );
    if (byDoc.data?.[0]?.id) {
      return byDoc.data[0];
    }
  } catch {}

  // 2. Create new customer
  return await asaasRequest<AsaasCustomer>("/customers", {
    method: "POST",
    body: {
      name: input.name,
      email: input.email,
      cpfCnpj: cleanCpfCnpj,
      ...(cleanPhone.length >= 10 ? { mobilePhone: cleanPhone } : {}),
      externalReference: input.externalReference,
      notificationDisabled: false,
    },
  });
}

export async function createAsaasPayment(input: {
  customer: string;
  billingType: AsaasBillingType;
  value: number;
  dueDate: string;
  description: string;
  externalReference: string;
}): Promise<AsaasPayment> {
  return await asaasRequest<AsaasPayment>("/payments", {
    method: "POST",
    body: {
      customer: input.customer,
      billingType: input.billingType,
      value: Number(input.value.toFixed(2)),
      dueDate: input.dueDate,
      description: input.description.slice(0, 500),
      externalReference: input.externalReference.slice(0, 100),
    },
  });
}

export async function getAsaasPayment(paymentId: string): Promise<AsaasPayment> {
  return await asaasRequest<AsaasPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

export async function deleteAsaasPayment(paymentId: string): Promise<{ deleted?: boolean; id?: string }> {
  return await asaasRequest<{ deleted?: boolean; id?: string }>(
    `/payments/${encodeURIComponent(paymentId)}`,
    { method: "DELETE" }
  );
}

export async function getAsaasPixQrCode(paymentId: string): Promise<AsaasPixQrCode> {
  return await asaasRequest<AsaasPixQrCode>(`/payments/${encodeURIComponent(paymentId)}/pixQrCode`);
}

export async function createAsaasSubscription(input: {
  customer: string;
  billingType: AsaasBillingType;
  value: number;
  nextDueDate: string;
  cycle: AsaasSubscriptionCycle;
  description: string;
  externalReference: string;
}): Promise<AsaasSubscription> {
  return await asaasRequest<AsaasSubscription>("/subscriptions", {
    method: "POST",
    body: {
      customer: input.customer,
      billingType: input.billingType,
      value: Number(input.value.toFixed(2)),
      nextDueDate: input.nextDueDate,
      cycle: input.cycle,
      description: input.description.slice(0, 500),
      externalReference: input.externalReference.slice(0, 100),
    },
  });
}

export async function updateAsaasSubscription(
  subscriptionId: string,
  input: {
    value?: number;
    billingType?: AsaasBillingType;
    cycle?: AsaasSubscriptionCycle;
    description?: string;
    externalReference?: string;
    updatePendingPayments?: boolean;
  }
): Promise<AsaasSubscription> {
  return await asaasRequest<AsaasSubscription>(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "PUT",
    body: {
      ...(input.value !== undefined ? { value: Number(input.value.toFixed(2)) } : {}),
      ...(input.billingType ? { billingType: input.billingType } : {}),
      ...(input.cycle ? { cycle: input.cycle } : {}),
      ...(input.description ? { description: input.description.slice(0, 500) } : {}),
      ...(input.externalReference ? { externalReference: input.externalReference.slice(0, 100) } : {}),
      updatePendingPayments: input.updatePendingPayments ?? false,
    },
  });
}

export async function cancelAsaasSubscription(subscriptionId: string): Promise<{ deleted?: boolean; id?: string }> {
  return await asaasRequest<{ deleted?: boolean; id?: string }>(
    `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "DELETE" }
  );
}
