import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../api/axios";
import Seo from "../seo/Seo";
import { pageSeo } from "../seo/seoConfig";
import { useAuth } from "../context/AuthContext";
import {
  ALL_PRICING_TIERS,
  TRIAL_PERIOD_DAYS,
  getPlanCheckoutCta,
  shouldRequestStarterTrial,
  fetchSubscriptionPlans,
  getTiersByFamily,
  isComplimentaryActive,
  isComplimentaryScheduled,
  getComplimentaryAccess,
} from "../utils/plans";
import {
  fetchEntitlements,
  handleCheckoutError,
  isTrialing,
} from "../utils/entitlements";
import {
  PRICING_RETURN_KEY,
  getPricingReturnPath,
  clearPricingReturnPath,
} from "../utils/pricingNavigation";

function pathFromLocationLike(from?: { pathname?: string; search?: string } | null) {
  if (!from?.pathname || from.pathname.includes("/pricing")) return null;
  return `${from.pathname}${from.search || ""}`;
}

const checkIcon = (
  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
    <path
      fillRule="evenodd"
      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
      clipRule="evenodd"
    />
  </svg>
);

type PricingTier = typeof ALL_PRICING_TIERS;
type PricingCategory = "launchvault" | "coach" | "bundle";

const CATEGORY_TABS: { id: PricingCategory; label: string }[] = [
  { id: "launchvault", label: "LaunchVault Platform" },
  { id: "coach", label: "Venture Navigator" },
  { id: "bundle", label: "Growth & Elite Bundles ✨" },
];

const VALID_CATEGORIES: PricingCategory[] = ["launchvault", "coach", "bundle"];

function resolveInitialCategory(search: string): PricingCategory {
  const tab = new URLSearchParams(search).get("tab");
  if (tab && VALID_CATEGORIES.includes(tab as PricingCategory)) {
    return tab as PricingCategory;
  }
  const returnPath = getPricingReturnPath();
  if (returnPath && returnPath.startsWith("/dashboard/coach")) {
    return "coach";
  }
  return "launchvault";
}

export default function Pricing() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [hovered, setHovered] = useState<string | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [tiers, setTiers] = useState<PricingTier>(ALL_PRICING_TIERS);
  const [activeCategory, setActiveCategory] = useState<PricingCategory>(() =>
    resolveInitialCategory(location.search)
  );
  const [plansLoading, setPlansLoading] = useState(true);
  const [entitlements, setEntitlements] = useState<Record<string, unknown> | null>(
    null
  );

  useEffect(() => {
    const tab = new URLSearchParams(location.search).get("tab");
    if (tab && VALID_CATEGORIES.includes(tab as PricingCategory)) {
      setActiveCategory(tab as PricingCategory);
    }
  }, [location.search]);

  useEffect(() => {
    const fromState = pathFromLocationLike(
      (location.state as { from?: { pathname?: string; search?: string } } | null)?.from
    );
    if (fromState) {
      sessionStorage.setItem(PRICING_RETURN_KEY, fromState);
    }
  }, [location.state]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setPlansLoading(true);
      try {
        const { tiers: live } = await fetchSubscriptionPlans();
        if (!cancelled && live?.length) setTiers(live as PricingTier);
      } catch (err) {
        console.warn("Could not load live plan prices; using fallbacks:", err);
      } finally {
        if (!cancelled) setPlansLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setEntitlements(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchEntitlements();
        if (!cancelled) setEntitlements(data);
      } catch (err) {
        console.warn("Could not load entitlements for pricing:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleBack = () => {
    const fromState = pathFromLocationLike(
      (location.state as { from?: { pathname?: string; search?: string } } | null)?.from
    );
    const target = fromState || getPricingReturnPath() || "/dashboard";
    clearPricingReturnPath();
    navigate(target, { replace: true });
  };

  const complimentary = getComplimentaryAccess(entitlements) || getComplimentaryAccess(user);
  const complimentaryActive =
    isComplimentaryActive(entitlements) || isComplimentaryActive(user);
  const complimentaryScheduled =
    isComplimentaryScheduled(entitlements) || isComplimentaryScheduled(user);

  const handleGetStarted = async (planId: string) => {
    if (!user) {
      toast.error("Please sign in to continue with checkout.");
      navigate("/signin", { state: { from: location } });
      return;
    }

    if (complimentaryActive) {
      toast.error(
        "You already have complimentary Pro Elite access. No Stripe checkout is needed."
      );
      return;
    }

    setLoadingPlan(planId);
    try {
      const body: { plan: string; trial?: boolean } = { plan: planId };
      if (planId === "starter" && shouldRequestStarterTrial(entitlements)) {
        body.trial = true;
      }

      const response = await api.post("/subscription/create-checkout-session", body);

      if (response.data.success && response.data.url) {
        window.location.href = response.data.url;
        return;
      }
      toast.error(response.data?.message || "Could not start checkout.");
    } catch (error: unknown) {
      console.error("Subscription Error:", error);
      handleCheckoutError(error);
    } finally {
      setLoadingPlan(null);
    }
  };

  const alreadySubscribed = !!(
    (entitlements?.isSubscribed && !isTrialing(entitlements)) ||
    complimentaryActive
  );

  const familyGroups = getTiersByFamily(tiers).filter(
    (group) => group.id === activeCategory
  );

  const complimentaryNote = (() => {
    if (complimentaryActive && complimentary) {
      const ends = complimentary.endsAt
        ? new Date(complimentary.endsAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : null;
      return ends
        ? `Complimentary Pro Elite is active until ${ends}.`
        : "Complimentary Pro Elite is active on your account.";
    }
    if (complimentaryScheduled && complimentary) {
      const starts = complimentary.startsAt
        ? new Date(complimentary.startsAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : null;
      return starts
        ? `Free Pro Elite is scheduled to start on ${starts} after your current plan ends.`
        : "Free Pro Elite is scheduled to start after your current plan ends.";
    }
    return null;
  })();

  return (
    <div className="w-full bg-white">
      <Seo
        title={pageSeo.pricing.title}
        description={pageSeo.pricing.description}
        path={pageSeo.pricing.path}
      />
      <section className="w-full px-4 pt-4 pb-12 md:pt-5 md:pb-16 border-b-2 border-amber-200">
        <div className="max-w-6xl mx-auto">
          <button
            type="button"
            onClick={handleBack}
            className="text-sm font-semibold text-gray-600 hover:text-gray-900 mb-3"
          >
            ← Back
          </button>

          <div className="text-center mb-6 md:mb-8">
            <p className="text-xs font-semibold text-yellow-600 uppercase tracking-wide mb-1">
              LaunchVault · Venture Navigator · Bundles
            </p>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 mb-1.5">
              Choose Your Plan
            </h1>
            <p className="text-gray-600 text-sm md:text-base max-w-xl mx-auto">
              Start with a {TRIAL_PERIOD_DAYS}-day LaunchVault Starter trial, pick Venture
              Navigator on its own, or get both in a Bundle. Card on file at checkout · 1.5%
              Connect fee.
            </p>
            <div className="mt-5 inline-flex flex-wrap justify-center p-1 rounded-xl bg-gray-100 border border-gray-200 gap-1">
              {CATEGORY_TABS.map((tab) => {
                const active = activeCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveCategory(tab.id)}
                    className={`px-4 py-2 text-xs md:text-sm font-bold rounded-lg transition-all ${
                      active
                        ? tab.id === "bundle"
                          ? "bg-yellow-400 text-gray-900 shadow-sm"
                          : "bg-white text-gray-900 shadow-sm border border-gray-200"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            {plansLoading && (
              <p className="mt-2 text-[11px] font-semibold text-gray-400">Loading live prices…</p>
            )}
            {isTrialing(entitlements) && (
              <p className="mt-3 inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-4 py-1.5 text-xs font-bold text-amber-900">
                Free trial —{" "}
                {typeof entitlements?.trialDaysRemaining === "number"
                  ? `${entitlements.trialDaysRemaining} day${entitlements.trialDaysRemaining === 1 ? "" : "s"} left`
                  : "active"}
              </p>
            )}
            {complimentaryNote && (
              <p className="mt-3 inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-4 py-1.5 text-xs font-bold text-indigo-900">
                {complimentaryNote}
              </p>
            )}
          </div>

          <div className="space-y-12">
            {familyGroups.map((group) => (
              <div key={group.id}>
                <div className="text-center mb-5">
                  <h2 className="text-lg sm:text-xl font-bold text-gray-900">{group.label}</h2>
                  <p className="text-xs sm:text-sm text-gray-500 mt-1">{group.description}</p>
                </div>

                <div className="flex flex-col lg:flex-row items-stretch justify-center gap-5 lg:gap-6 pt-2 flex-wrap">
                  {group.tiers.map((tier) => {
                    const isFeatured = tier.isFeatured;
                    const isHovered = hovered === tier.id;
                    const busy = loadingPlan === tier.id;
                    const cta = getPlanCheckoutCta(tier, entitlements);
                    const showTrialBadge =
                      tier.id === "starter" &&
                      tier.trialEligible &&
                      !entitlements?.trialUsed;

                    return (
                      <div
                        key={tier.id}
                        onMouseEnter={() => setHovered(tier.id)}
                        onMouseLeave={() => setHovered(null)}
                        className={[
                          "relative flex flex-col rounded-2xl border bg-white w-full lg:max-w-[340px]",
                          "transition-all duration-300 ease-in-out",
                          isFeatured
                            ? "border-yellow-400 shadow-xl ring-2 ring-yellow-400/40 lg:-mt-1 z-10"
                            : "border-gray-200 shadow-md",
                          isHovered && !isFeatured ? "-translate-y-1 shadow-lg" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {showTrialBadge && (
                          <div className="absolute z-20 -top-3 left-1/2 -translate-x-1/2">
                            <span className="bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold px-3 py-1 rounded-full whitespace-nowrap">
                              {TRIAL_PERIOD_DAYS}-day free trial
                            </span>
                          </div>
                        )}

                        <div
                          className={`w-full rounded-t-2xl px-5 py-5 ${
                            isFeatured
                              ? "bg-yellow-400 text-black"
                              : "bg-yellow-50 text-gray-900"
                          }`}
                        >
                          <h3 className="font-bold text-xl">{tier.name}</h3>
                          <div className="mt-2 flex items-baseline gap-1 flex-wrap">
                            <span className="font-extrabold text-3xl">{tier.price}</span>
                            <span
                              className={`text-sm font-medium ${
                                isFeatured ? "text-black/70" : "text-gray-600"
                              }`}
                            >
                              / {tier.period}
                            </span>
                          </div>
                          {tier.id === "starter" && showTrialBadge && (
                            <p
                              className={`mt-2 text-xs font-semibold ${
                                isFeatured ? "text-black/70" : "text-gray-600"
                              }`}
                            >
                              Then {tier.price}/{tier.period} · cancel anytime during trial
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col flex-1 px-5 pt-4 pb-5 gap-3">
                          <ul className="flex flex-col gap-2.5 flex-1">
                            {tier.features.map((feature) => (
                              <li key={feature} className="flex items-start gap-2">
                                <span className="text-yellow-500 mt-0.5">{checkIcon}</span>
                                <span className="text-sm text-gray-700 leading-snug">
                                  {feature}
                                </span>
                              </li>
                            ))}
                          </ul>

                          <button
                            type="button"
                            disabled={!!loadingPlan || alreadySubscribed}
                            onClick={() => handleGetStarted(tier.id)}
                            className={`mt-3 w-full py-2.5 rounded-full text-sm font-semibold transition-all duration-200 disabled:opacity-60 ${
                              busy
                                ? "cursor-wait"
                                : alreadySubscribed
                                  ? "cursor-not-allowed"
                                  : "cursor-pointer"
                            } ${
                              isFeatured
                                ? "bg-gray-900 hover:bg-black text-white"
                                : "bg-yellow-400 hover:bg-yellow-500 text-black"
                            }`}
                          >
                            {busy
                              ? "Redirecting…"
                              : alreadySubscribed
                                ? complimentaryActive
                                  ? "Complimentary access active"
                                  : "Already subscribed"
                                : cta}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
