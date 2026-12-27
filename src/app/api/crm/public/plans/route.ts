import { NextResponse } from "next/server";
import { getMasterPlans, ALL_DEFAULT_PLANS } from "@/lib/crm/plans";
import {
  AI_INTELLIGENCE_TIERS,
  AI_INTELLIGENCE_TIER_LIST,
  resolvePlanAiTier,
  resolvePlanSetupFee,
  isPlanFairUseUnlimited,
} from "@/lib/crm/commercial-catalog";
import { billingQuote } from "@/lib/crm/billing";
import { formatCentsToBrl, parseBrlToCents } from "@/lib/crm/checkout-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveCommercialWhatsapp(): string {
  const raw =
    process.env.NEXT_PUBLIC_COMMERCIAL_WHATSAPP ||
    process.env.MASTER_NOTIFICATION_PHONE ||
    process.env.CRM_MASTER_RECOVERY_WHATSAPP ||
    "";
  return raw.replace(/\D/g, "");
}

export async function GET() {
  try {
    let plans = ALL_DEFAULT_PLANS;
    try {
      plans = await getMasterPlans();
    } catch {
      plans = ALL_DEFAULT_PLANS;
    }

    const activePlans = plans.filter((p) => p.status === "active");
    const trialPlan = activePlans.find((p) => p.id === "crm-trial") || ALL_DEFAULT_PLANS[0];
    const paidPlans = activePlans
      .filter((p) => p.id !== "crm-trial")
      .map((plan) => {
        const aiTier = resolvePlanAiTier(plan);
        const setupFee = resolvePlanSetupFee(plan);
        const annual = billingQuote(plan.price, "annual");
        const setupFeeCents = parseBrlToCents(setupFee);
        return {
          id: plan.id,
          name: plan.name,
          description: plan.description,
          price: plan.price,
          annualMonthlyPrice: annual.price,
          annualTotalPrice: formatCentsToBrl(annual.billingAmountCents),
          setupFee,
          hasSetupFee: setupFeeCents > 0,
          aiTier,
          aiTierMeta: AI_INTELLIGENCE_TIERS[aiTier],
          fairUseUnlimited: isPlanFairUseUnlimited(plan),
          quotaLimit: plan.quotaLimit,
          maxOperators: plan.maxOperators,
          maxWhatsappConnections: plan.maxWhatsappConnections,
          featuresCount: plan.features.length,
          features: plan.features,
          featureBullets: plan.featureBullets,
          isPopular: Boolean(plan.isPopular),
        };
      });

    return NextResponse.json(
      {
        trial: {
          id: trialPlan.id,
          name: trialPlan.name,
          durationDays: 7,
          quotaLimit: trialPlan.quotaLimit,
          maxOperators: trialPlan.maxOperators,
          maxWhatsappConnections: trialPlan.maxWhatsappConnections,
          aiTier: resolvePlanAiTier(trialPlan),
          description: trialPlan.description,
          featureBullets: trialPlan.featureBullets,
        },
        plans: paidPlans,
        aiTiers: AI_INTELLIGENCE_TIER_LIST,
        commercialWhatsapp: resolveCommercialWhatsapp(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch {
    return NextResponse.json({ error: "public_plans_unavailable" }, { status: 503 });
  }
}
