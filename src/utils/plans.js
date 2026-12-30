import api from "../api/axios";

/** SaaS plan ids sold via Stripe checkout (excludes Expert add-ons). */
export const SAAS_PLAN_IDS = [
  "starter",
  "growth",
  "pro_elite",
  "coach_starter",
  "coach_growth",
  "coach_pro_elite",
  "bundle_growth",
  "bundle_elite",
];

export const PLAN_LABELS = {
  starter: "LV Starter",
  growth: "LV Growth",
  pro_elite: "LV Pro Elite",
  coach_starter: "Coach Starter",
  coach_growth: "Coach Growth",
  coach_pro_elite: "Coach Pro Elite",
  bundle_growth: "Growth Bundle",
  bundle_elite: "Elite Bundle",
  none: "Free",
  free: "Free",
};

export function formatPlanLabel(plan) {
  if (!plan) return PLAN_LABELS.none;
  const key = String(plan).toLowerCase();
  return PLAN_LABELS[key] || plan;
}

export const TRIAL_PERIOD_DAYS = 15;

/** Fallback display metadata when GET /subscription/plans is unavailable. */
export const SAAS_PRICING_TIERS = [
  {
    id: "starter",
    family: "launchvault",
    familyLabel: "LaunchVault",
    name: "LV Starter",
    price: "$39",
    priceAmount: 39,
    period: "month",
    isPopular: false,
    isFeatured: false,
    trialEligible: true,
    trialCta: "Start 15-day free trial",
    paidCta: "Subscribe to Starter",
    features: [
      "15-day free trial (first time)",
      "1 campaign · 1,000 visits / month",
      "CSV export",
      "1.5% Connect platform fee",
    ],
  },
  {
    id: "growth",
    family: "launchvault",
    familyLabel: "LaunchVault",
    name: "LV Growth",
    price: "$149",
    priceAmount: 149,
    period: "month",
    isPopular: true,
    isFeatured: true,
    trialEligible: false,
    paidCta: "Buy Growth",
    features: [
      "5 campaigns · 10,000 visits / month",
      "A/B testing",
      "CRM tools + branding options",
      "Priority support",
    ],
  },
  {
    id: "pro_elite",
    family: "launchvault",
    familyLabel: "LaunchVault",
    name: "LV Pro Elite",
    price: "$299",
    priceAmount: 299,
    period: "month",
    isPopular: false,
    isFeatured: false,
    trialEligible: false,
    paidCta: "Buy Pro Elite",
    features: [
      "Unlimited campaigns · 50,000 visits / month",
      "Everything in Growth",
      "Integrations, white-label, team access",
    ],
  },
];

export const COACH_PRICING_TIERS = [
  {
    id: "coach_starter",
    family: "coach",
    familyLabel: "AI Business Coach",
    name: "Starter",
    price: "$49",
    priceAmount: 49,
    period: "month",
    isPopular: false,
    isFeatured: false,
    trialEligible: false,
    paidCta: "Subscribe to Starter",
    features: [
      "AI Business Coach & Strategy Guidance",
      "Diagnosis & business validation tools",
      "Targeted feedback & step-by-step roadmap",
      "Email support",
    ],
  },
  {
    id: "coach_growth",
    family: "coach",
    familyLabel: "AI Business Coach",
    name: "Growth",
    price: "$129",
    priceAmount: 129,
    period: "month",
    isPopular: false,
    isFeatured: true,
    trialEligible: false,
    paidCta: "Subscribe to Growth",
    features: [
      "Everything in Starter",
      "Advanced multi-channel validation",
      "Detailed market analysis & competitor tracking",
      "Priority coaching support",
    ],
  },
  {
    id: "coach_pro_elite",
    family: "coach",
    familyLabel: "AI Business Coach",
    name: "Pro Elite",
    price: "$349",
    priceAmount: 349,
    period: "month",
    isPopular: false,
    isFeatured: false,
    trialEligible: false,
    paidCta: "Subscribe to Pro Elite",
    features: [
      "Everything in Growth",
      "Deep executive validation & strategic reviews",
      "VIP priority support",
    ],
  },
];

export const BUNDLE_PRICING_TIERS = [
  {
    id: "bundle_growth",
    family: "bundle",
    familyLabel: "Bundles",
    name: "Growth Bundle",
    price: "$499",
    priceAmount: 499,
    period: "month",
    isPopular: false,
    isFeatured: false,
    trialEligible: false,
    paidCta: "Get Growth Bundle",
    features: [
      "LaunchVault Growth ($149 value)",
      "Coach Growth ($129 value)",
      "Complete launch & validation suite",
      "Priority multi-channel support",
    ],
  },
  {
    id: "bundle_elite",
    family: "bundle",
    familyLabel: "Bundles",
    name: "Elite Bundle",
    price: "$799",
    priceAmount: 799,
    period: "month",
    isPopular: true,
    isFeatured: true,
    trialEligible: false,
    paidCta: "Get Elite Bundle",
    features: [
      "LaunchVault Pro Elite ($299 value)",
      "Coach Pro Elite ($349 value)",
      "Unlimited campaigns & highest tier validation",
      "VIP onboarding & dedicated strategy reviews",
    ],
  },
];

/** Every checkoutable tier across LaunchVault, Coach and Bundles. */
export const ALL_PRICING_TIERS = [
  ...SAAS_PRICING_TIERS,
  ...COACH_PRICING_TIERS,
  ...BUNDLE_PRICING_TIERS,
];

export const PRICING_FAMILIES = [
  {
    id: "launchvault",
    label: "LaunchVault",
    description: "Campaigns, landing pages, visits & marketing tools",
  },
  {
    id: "coach",
    label: "Venture Navigator",
    description: "Validate Your Vision. Navigate Your Business. Launch With Confidence.",
  },
  {
    id: "bundle",
    label: "Bundles",
    description: "LaunchVault & Venture Navigator at one price",
  },
];

function formatMoneyPrice(amount, currency = "usd") {
  if (typeof amount !== "number" || Number.isNaN(amount)) return null;
  const dollars = amount > 1000 ? amount / 100 : amount;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: String(currency || "usd").toUpperCase(),
      maximumFractionDigits: dollars % 1 === 0 ? 0 : 2,
    }).format(dollars);
  } catch {
    return `$${dollars % 1 === 0 ? dollars : dollars.toFixed(2)}`;
  }
}

function normalizeApiPlan(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || raw.plan || raw.planId || "").toLowerCase();
  if (!id || id === "bronze" || id === "silver" || id === "gold") return null;

  const amount =
    typeof raw.priceAmount === "number"
      ? raw.priceAmount
      : typeof raw.amount === "number"
        ? raw.amount
        : typeof raw.price === "number"
          ? raw.price
          : typeof raw.unitAmount === "number"
            ? raw.unitAmount / 100
            : null;

  const priceLabel =
    (typeof raw.priceLabel === "string" && raw.priceLabel) ||
    (typeof raw.displayPrice === "string" && raw.displayPrice) ||
    (typeof raw.price === "string" && raw.price.startsWith("$") ? raw.price : null) ||
    formatMoneyPrice(amount, raw.currency);

  return {
    id,
    name: raw.name || raw.label || null,
    price: priceLabel,
    priceAmount: amount,
    period: raw.period || raw.interval || "month",
    family: raw.family || null,
    features: Array.isArray(raw.features) ? raw.features : null,
    trialEligible: raw.trialEligible,
  };
}

function extractPlansList(payload) {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.plans)) return payload.plans;
  if (Array.isArray(payload.items)) return payload.items;
  const nested = [];
  for (const key of [
    "launchVault",
    "launchvault",
    "coach",
    "coachValidation",
    "bundles",
    "bundle",
  ]) {
    if (Array.isArray(payload[key])) nested.push(...payload[key]);
  }
  return nested;
}

/**
 * GET /subscription/plans (public) — merge live amounts onto local display metadata.
 * Never hardcode checkout prices when the API responds.
 */
export async function fetchSubscriptionPlans() {
  const res = await api.get("/subscription/plans");
  const root = res.data?.data ?? res.data;
  const apiPlans = extractPlansList(root)
    .map(normalizeApiPlan)
    .filter(Boolean);
  const byId = Object.fromEntries(apiPlans.map((p) => [p.id, p]));

  const addOns = Array.isArray(root?.addOns)
    ? root.addOns
    : Array.isArray(res.data?.addOns)
      ? res.data.addOns
      : [];

  const launchVaultCoreIds = new Set(["starter", "growth", "pro_elite"]);
  const tiers = ALL_PRICING_TIERS.map((fallback) => {
    const api = byId[fallback.id];
    if (!api) return { ...fallback };
    const rawFeatures = api.features?.length ? api.features : fallback.features;
    let features = rawFeatures;
    if (launchVaultCoreIds.has(fallback.id)) {
      features = rawFeatures.filter((f) => !/business coach included/i.test(String(f)));
    } else if (fallback.family === "coach") {
      features = rawFeatures
        .filter((f) => !/human coach escalation path/i.test(String(f)))
        .map((f) => {
          const text = String(f);
          if (/everything in coach starter/i.test(text)) return "Everything in Starter";
          if (/everything in coach growth/i.test(text)) return "Everything in Growth";
          if (/vip priority support\s*&\s*dedicated sessions/i.test(text)) {
            return "VIP priority support";
          }
          return f;
        });
    }
    const name =
      fallback.family === "coach" && api.name
        ? String(api.name).replace(/^Coach\s+/i, "")
        : api.name || fallback.name;
    return {
      ...fallback,
      name,
      price: api.price || fallback.price,
      priceAmount:
        typeof api.priceAmount === "number" ? api.priceAmount : fallback.priceAmount,
      period: api.period || fallback.period,
      features,
      trialEligible:
        typeof api.trialEligible === "boolean"
          ? api.trialEligible
          : fallback.trialEligible,
    };
  });

  // Include any unexpected checkoutable plans from API (still skip Expert add-ons).
  for (const api of apiPlans) {
    if (tiers.some((t) => t.id === api.id)) continue;
    if (!SAAS_PLAN_IDS.includes(api.id)) continue;
    tiers.push({
      id: api.id,
      family: api.family || "launchvault",
      familyLabel: api.family || "Plans",
      name: api.name || formatPlanLabel(api.id),
      price: api.price || "—",
      priceAmount: api.priceAmount,
      period: api.period || "month",
      isPopular: false,
      isFeatured: false,
      trialEligible: !!api.trialEligible,
      paidCta: `Buy ${api.name || formatPlanLabel(api.id)}`,
      features: api.features || [],
    });
  }

  return { tiers, addOns, fromApi: apiPlans.length > 0 };
}

export function getTiersByFamily(tiers = ALL_PRICING_TIERS) {
  return PRICING_FAMILIES.map((family) => ({
    ...family,
    tiers: tiers.filter((t) => t.family === family.id),
  })).filter((group) => group.tiers.length > 0);
}

/** CTA label for a pricing tier given entitlements (hides trial when trialUsed). */
export function getPlanCheckoutCta(tier, entitlements) {
  if (!tier) return "Get Started";
  if (tier.id === "starter" && tier.trialEligible && !entitlements?.trialUsed) {
    return tier.trialCta || "Start 15-day free trial";
  }
  return tier.paidCta || "Get Started";
}

/** Whether LaunchVault Starter checkout should request a trial. */
export function shouldRequestStarterTrial(entitlements) {
  return !entitlements?.trialUsed;
}

export function isUnlimitedCampaigns(entitlements) {
  if (!entitlements) return false;
  const plan = String(entitlements.plan || "").toLowerCase();
  if (plan === "pro_elite" || plan === "bundle_elite") return true;
  const max = entitlements.maxCampaigns ?? entitlements.limits?.maxCampaigns;
  if (max == null || max === -1) return true;
  if (typeof max === "string" && /unlimited/i.test(max)) return true;
  return false;
}

export function canCreateCampaign(entitlements) {
  if (!entitlements) return false;
  const hasPlan =
    !!entitlements.isSubscribed ||
    entitlements.isTrialing ||
    entitlements.subscriptionStatus === "trialing";
  if (!hasPlan) return false;
  if (isUnlimitedCampaigns(entitlements)) return true;
  const remaining = entitlements.usage?.campaignsRemaining;
  if (typeof remaining === "number") return remaining > 0;
  const max = entitlements.maxCampaigns;
  const used = entitlements.usage?.campaignsUsed ?? 0;
  return typeof max === "number" ? used < max : true;
}

export function canUseAbTesting(entitlements) {
  return !!entitlements?.features?.abTesting;
}

export function canUseBusinessCoach(entitlements) {
  return !!entitlements?.isSubscribed && !!entitlements?.features?.businessCoach;
}

/** Complimentary grant object from auth/me or entitlements. */
export function getComplimentaryAccess(source) {
  if (!source) return null;
  return (
    source.complimentaryAccess ||
    source.subscription?.complimentaryAccess ||
    null
  );
}

export function isComplimentaryActive(source) {
  const c = getComplimentaryAccess(source);
  return c?.status === "active";
}

export function isComplimentaryScheduled(source) {
  const c = getComplimentaryAccess(source);
  return c?.status === "scheduled";
}
