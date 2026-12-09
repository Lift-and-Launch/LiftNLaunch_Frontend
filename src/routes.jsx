// src/routes/AppRoutes.tsx (or src/AppRoutes.tsx - whichever path you're using)
import React, { Suspense } from "react";
import { Routes, Route, Navigate, useLocation, useParams, Link } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import { useAuth } from "./context/AuthContext";
import { isCoachRole, isSuperAdmin, isPendingAdminSession, isPendingOtpSession } from "./utils/roles";
import { PRICING_RETURN_KEY } from "./utils/pricingNavigation";
import {
  canAccessPremiumFeatures,
  hasActiveSubscription,
  isComplimentaryActive,
  isUserTrialing,
  premiumAccessRedirect,
} from "./utils/subscription";

// Lazy load pages for better performance
const Home = React.lazy(() => import("./pages/Home"));
const Services = React.lazy(() => import("./pages/Services"));
const Campaigns = React.lazy(() => import("./pages/Campaigns"));
const CampaignDetails = React.lazy(() => import("./pages/CampaignDetails"));
const Blog = React.lazy(() => import("./pages/Blog"));
const BlogDetails = React.lazy(() => import("./pages/BlogDetails"));
const Contact = React.lazy(() => import("./pages/Contact"));
const FAQ = React.lazy(() => import("./pages/FAQ"));
const VentureNavigator = React.lazy(() => import("./pages/VentureNavigator"));
const PrivacyPolicy = React.lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = React.lazy(() => import("./pages/TermsOfService"));
const SignIn = React.lazy(() => import("./pages/SignIn"));
const SignUp = React.lazy(() => import("./pages/SignUp"));
const VerifyOtp = React.lazy(() => import("./pages/VerifyOtp"));
const ForgotPassword = React.lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = React.lazy(() => import("./pages/ResetPassword"));
const Dashboard = React.lazy(() => import("./pages/Dashboard"));
const Process = React.lazy(() => import("./pages/Process"));
const Agency = React.lazy(() => import("./pages/Agency"));
const ConsultationIntake = React.lazy(() => import("./pages/ConsultationIntake"));
const Pricing = React.lazy(() => import("./pages/Pricing"));
const PaymentSuccess = React.lazy(() => import("./pages/PaymentSuccess"));
const ActivateFunnelBuilder = React.lazy(
  () => import("./pages/ActivateFunnelBuilder"),
);
const FunnelTool = React.lazy(() => import("./pages/FunnelTool"));

// New Lift & Launch SaaS Overhaul Pages
const CampaignTypeSelection = React.lazy(
  () => import("./pages/CampaignTypeSelection"),
);
const CreateCampaign = React.lazy(() => import("./pages/CreateCampaign"));
const BusinessRegistration = React.lazy(
  () => import("./pages/BusinessRegistration"),
);
const CampaignConfiguration = React.lazy(
  () => import("./pages/CampaignConfiguration"),
);
const ReviewSubmitCampaign = React.lazy(() => import("./pages/ReviewSubmitCampaign"));
const CampaignReady = React.lazy(() => import("./pages/CampaignReady"));
const PublishCampaign = React.lazy(() => import("./pages/PublishCampaign"));
const CampaignPublishedSuccess = React.lazy(() => import("./pages/CampaignPublishedSuccess"));
const LiveWebsite = React.lazy(() => import("./pages/LiveWebsite"));
const StripeCallback = React.lazy(() => import("./pages/StripeCallback"));
const PromoteCampaign = React.lazy(() => import("./pages/PromoteCampaign"));
const CampaignAiAssistant = React.lazy(() => import("./pages/CampaignAiAssistant"));
const Profile = React.lazy(() => import("./pages/Profile"));
const CoachCases = React.lazy(() => import("./pages/coach/CoachCases"));
const CoachCaseLayout = React.lazy(() => import("./pages/coach/CoachCaseLayout"));
const CoachCaseHome = React.lazy(() => import("./pages/coach/CoachCaseHome"));
const CoachIntake = React.lazy(() => import("./pages/coach/CoachIntake"));
const CoachDiagnosis = React.lazy(() => import("./pages/coach/CoachDiagnosis"));
const CoachPlan = React.lazy(() => import("./pages/coach/CoachPlan"));
const CoachChat = React.lazy(() => import("./pages/coach/CoachChat"));
const CoachDomains = React.lazy(() => import("./pages/coach/CoachDomains"));
const CoachArtifact = React.lazy(() => import("./pages/coach/CoachArtifact"));
const CoachWorkspace = React.lazy(() => import("./pages/coach/CoachWorkspace"));
const CoachCaseload = React.lazy(() => import("./pages/coach/CoachCaseload"));
const CoachHandoffDesk = React.lazy(() => import("./pages/coach/CoachHandoffDesk"));

// Website Builder Page
const WebsiteBuilder = React.lazy(() => import("./pages/WebsiteBuilder"));

const RouteLoader = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="loader" />
  </div>
);

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/signin" replace state={{ from: location }} />;
  if (isPendingAdminSession(user)) {
    return <Navigate to="/admin/verify-otp" replace state={{ from: location }} />;
  }
  if (isPendingOtpSession(user)) {
    return <Navigate to="/verify-otp" replace state={{ from: location }} />;
  }
  return children;
};

/** Paid + approved (or coach/superadmin). Blocks direct URL access to premium/AI tools. */
const PremiumRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/signin" replace state={{ from: location }} />;
  if (isPendingAdminSession(user)) {
    return <Navigate to="/admin/verify-otp" replace state={{ from: location }} />;
  }
  if (isPendingOtpSession(user)) {
    return <Navigate to="/verify-otp" replace state={{ from: location }} />;
  }

  const redirect = premiumAccessRedirect(user);
  if (redirect === "/pricing") {
    const returnTo = `${location.pathname}${location.search || ""}`;
    if (returnTo && !returnTo.includes("/pricing")) {
      sessionStorage.setItem(PRICING_RETURN_KEY, returnTo);
    }
    return (
      <Navigate
        to="/pricing"
        replace
        state={{ from: location.pathname, reason: "premium" }}
      />
    );
  }
  if (redirect) return <Navigate to={redirect} replace />;
  if (!canAccessPremiumFeatures(user)) {
    return <Navigate to="/pricing" replace />;
  }
  return children;
};

/** @deprecated Prefer PremiumRoute — kept for existing campaign builder paths. */
const PriceGatedRoute = ({ children }) => (
  <PremiumRoute>{children}</PremiumRoute>
);

const ApprovedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/signin" replace state={{ from: location }} />;
  if (isPendingAdminSession(user)) {
    return <Navigate to="/admin/verify-otp" replace state={{ from: location }} />;
  }
  if (isPendingOtpSession(user)) {
    return <Navigate to="/verify-otp" replace state={{ from: location }} />;
  }
  if (isCoachRole(user.role) || isSuperAdmin(user.role)) return children;
  if (!hasActiveSubscription(user)) {
    const returnTo =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search || ""}`
        : "/dashboard";
    if (returnTo && !returnTo.includes("/pricing")) {
      sessionStorage.setItem(PRICING_RETURN_KEY, returnTo);
    }
    return <Navigate to="/pricing" replace />;
  }
  // Active plan (paid, trial, or complimentary) can use campaign create / builder.
  if (
    isUserTrialing(user) ||
    isComplimentaryActive(user) ||
    user.isSubscribed === true ||
    user.subscription?.isSubscribed === true ||
    user.adminApprovalStatus === "approved"
  ) {
    return children;
  }
  return <Navigate to="/dashboard" replace />;
};

const AdminRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/signin" replace />;
  if (isSuperAdmin(user.role) && !user.adminOtpVerified) {
    return <Navigate to="/admin/verify-otp" replace />;
  }
  if (!isSuperAdmin(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

/** Requires authenticated coach or superadmin role (used for escalation email deep-links). */
const CoachRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/signin" replace state={{ from: location }} />;
  if (isPendingAdminSession(user)) {
    return <Navigate to="/admin/verify-otp" replace state={{ from: location }} />;
  }
  if (isPendingOtpSession(user)) {
    return <Navigate to="/verify-otp" replace state={{ from: location }} />;
  }
  if (!isCoachRole(user.role)) {
    return (
      <MainLayout>
        <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full bg-white rounded-[2rem] border border-gray-100 shadow-sm p-8 text-center space-y-4">
            <p className="text-xs font-black uppercase tracking-widest text-rose-600">
              Access denied
            </p>
            <h1 className="text-2xl font-black text-gray-900 tracking-tight">
              Coach access required
            </h1>
            <p className="text-sm font-medium text-gray-500 leading-relaxed">
              This escalation link is restricted to Lift &amp; Launch coaches and administrators.
            </p>
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-black text-xs font-black uppercase tracking-widest transition-all"
            >
              Back to dashboard
            </Link>
          </div>
        </div>
      </MainLayout>
    );
  }
  return children;
};

const CoachCaseRedirect = () => {
  const { caseId, sessionId } = useParams();
  if (sessionId) {
    return (
      <Navigate
        to={`/dashboard/coach/cases/${caseId}/chat?session=${encodeURIComponent(sessionId)}`}
        replace
      />
    );
  }
  return <Navigate to={`/dashboard/coach/cases/${caseId}`} replace />;
};

const AdminDashboardView = React.lazy(
  () => import("./components/AdminDashboardView"),
);
const AdminOtpVerify = React.lazy(() => import("./pages/AdminOtpVerify"));

const AppRoutes = () => {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <div className="loader"></div>
        </div>
      }
    >
      <Routes>
        {/* Public Routes */}
        <Route
          path="/"
          element={
            <MainLayout>
              <Home />
            </MainLayout>
          }
        />
        <Route
          path="/services"
          element={
            <MainLayout>
              <Services />
            </MainLayout>
          }
        />
        <Route
          path="/campaigns"
          element={
            <MainLayout>
              <Campaigns />
            </MainLayout>
          }
        />
        <Route
          path="/campaigns/:id"
          element={
            <MainLayout>
              <CampaignDetails />
            </MainLayout>
          }
        />
        <Route
          path="/blog"
          element={
            <MainLayout>
              <Blog />
            </MainLayout>
          }
        />
        <Route
          path="/blog/:id"
          element={
            <MainLayout>
              <BlogDetails />
            </MainLayout>
          }
        />
        <Route
          path="/contact"
          element={
            <MainLayout>
              <Contact />
            </MainLayout>
          }
        />
        <Route
          path="/faq"
          element={
            <MainLayout>
              <FAQ />
            </MainLayout>
          }
        />
        <Route
          path="/venture-navigator"
          element={
            <MainLayout>
              <VentureNavigator />
            </MainLayout>
          }
        />
        <Route
          path="/privacy"
          element={
            <MainLayout>
              <PrivacyPolicy />
            </MainLayout>
          }
        />
        <Route
          path="/terms"
          element={
            <MainLayout>
              <TermsOfService />
            </MainLayout>
          }
        />
        <Route
          path="/process"
          element={
            <MainLayout>
              <Process />
            </MainLayout>
          }
        />
        <Route
          path="/agency"
          element={
            <MainLayout>
              <Agency />
            </MainLayout>
          }
        />
        <Route
          path="/consultation-intake"
          element={
            <MainLayout>
              <ConsultationIntake />
            </MainLayout>
          }
        />
        <Route
          path="/pricing"
          element={
            <MainLayout>
              <Pricing />
            </MainLayout>
          }
        />
        <Route
          path="/payment-success"
          element={
            <ProtectedRoute>
              <PaymentSuccess />
            </ProtectedRoute>
          }
        />
        <Route
          path="/activate-funnel"
          element={
            <MainLayout>
              <ActivateFunnelBuilder />
            </MainLayout>
          }
        />

        {/* Auth Routes */}
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/verify-otp" element={<VerifyOtp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Protected Dashboard Routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Dashboard />
              </MainLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/stripe-callback"
          element={
            <ProtectedRoute>
              <StripeCallback />
            </ProtectedRoute>
          }
        />

        {/* Website Builder Route — premium only */}
        <Route
          path="/dashboard/website-builder"
          element={
            <PremiumRoute>
              <WebsiteBuilder />
            </PremiumRoute>
          }
        />

        {/* New SaaS Flow Routes */}
        <Route
          path="/dashboard/campaign/create"
          element={
            <ApprovedRoute>
              <MainLayout>
                <CreateCampaign />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/select-type"
          element={
            <ApprovedRoute>
              <MainLayout>
                <CampaignTypeSelection />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/register-business"
          element={
            <ApprovedRoute>
              <MainLayout>
                <BusinessRegistration />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/configure"
          element={
            <ApprovedRoute>
              <MainLayout>
                <CampaignConfiguration />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/review"
          element={
            <ApprovedRoute>
              <MainLayout>
                <ReviewSubmitCampaign />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/ready"
          element={
            <ApprovedRoute>
              <MainLayout>
                <CampaignReady />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/builder"
          element={
            <PriceGatedRoute>
              <MainLayout>
                <WebsiteBuilder />
              </MainLayout>
            </PriceGatedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/publish"
          element={
            <ApprovedRoute>
              <MainLayout>
                <PublishCampaign />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/published-success"
          element={
            <ApprovedRoute>
              <MainLayout>
                <CampaignPublishedSuccess />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/:id/promote"
          element={
            <ApprovedRoute>
              <MainLayout>
                <PromoteCampaign />
              </MainLayout>
            </ApprovedRoute>
          }
        />
        <Route
          path="/dashboard/campaign/:id/ai"
          element={
            <ApprovedRoute>
              <MainLayout>
                <CampaignAiAssistant />
              </MainLayout>
            </ApprovedRoute>
          }
        />

        {/* Business Coach */}
        <Route
          path="/dashboard/coach"
          element={
            <PremiumRoute>
              <MainLayout>
                <CoachCases />
              </MainLayout>
            </PremiumRoute>
          }
        />
        <Route
          path="/dashboard/coach/caseload"
          element={
            <PremiumRoute>
              <MainLayout>
                <CoachCaseload />
              </MainLayout>
            </PremiumRoute>
          }
        />
        <Route
          path="/dashboard/coach/cases/:caseId"
          element={
            <PremiumRoute>
              <MainLayout>
                <CoachCaseLayout />
              </MainLayout>
            </PremiumRoute>
          }
        >
          <Route index element={<CoachCaseHome />} />
          <Route path="intake" element={<CoachIntake />} />
          <Route path="diagnosis" element={<CoachDiagnosis />} />
          <Route path="plan" element={<CoachPlan />} />
          <Route path="chat" element={<CoachChat />} />
          <Route path="sessions/:sessionId" element={<CoachChat />} />
          <Route path="domains" element={<CoachDomains />} />
          <Route path="workspace" element={<CoachWorkspace />} />
          <Route path="artifacts/:artifactId" element={<CoachArtifact />} />
        </Route>

        {/* Human coach live handoff desk & queue */}
        <Route
          path="/coach/handoff/:ticketId"
          element={
            <CoachRoute>
              <MainLayout>
                <CoachHandoffDesk />
              </MainLayout>
            </CoachRoute>
          }
        />
        <Route
          path="/coach/handoffs"
          element={
            <CoachRoute>
              <MainLayout>
                <CoachCaseload />
              </MainLayout>
            </CoachRoute>
          }
        />

        {/* Escalation email deep-links (/coach/cases/:caseId[/sessions/:sessionId]) */}
        <Route
          path="/coach/cases/:caseId/sessions/:sessionId"
          element={
            <CoachRoute>
              <CoachCaseRedirect />
            </CoachRoute>
          }
        />
        <Route
          path="/coach/cases/:caseId"
          element={
            <CoachRoute>
              <CoachCaseRedirect />
            </CoachRoute>
          }
        />

        <Route
          path="/dashboard/profile"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Profile />
              </MainLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/live/:campaignId"
          element={<LiveWebsite />}
        />
        <Route
          path="/live/:campaignId/:version"
          element={<LiveWebsite />}
        />

        {/* Older Funnel Entry Line (Maintained for backward compat during dev) */}
        <Route
          path="/dashboard/funnel"
          element={
            <PriceGatedRoute>
              <MainLayout>
                <FunnelTool />
              </MainLayout>
            </PriceGatedRoute>
          }
        />

        {/* Admin OTP (pending token — must sit above /admin/*) */}
        <Route path="/admin/verify-otp" element={<AdminOtpVerify />} />

        {/* Admin Routes */}
        <Route
          path="/admin/*"
          element={
            <AdminRoute>
              <AdminDashboardView />
            </AdminRoute>
          }
        />
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
