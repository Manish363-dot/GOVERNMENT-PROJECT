import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PublicLayout } from '@/layouts/PublicLayout';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Toaster } from 'sonner';

import { RouteSEO } from '@/components/RouteSEO';
import { WelcomeSplash } from '@/components/WelcomeSplash';
import { ScrollToTop } from '@/components/ScrollToTop';
import { RentalComingSoonProvider } from '@/contexts/RentalComingSoonContext';
import { RentalAdminGuard } from '@/rental/components/RentalAdminGuard';
import { useAuth as useRentalAuth } from '@/rental/context/AuthContext';
import { isAdminPortalHost } from '@/utils/domain';

// --- Lazy Load Pages ---
// 1. Landing Page & Public Status Lazy Pages
const HomePage = lazy(() => import('@/landing-page/MainLandingPage').then(m => ({ default: m.MainLandingPage })));
const TermsOfUsePage = lazy(() => import('@/landing-page/TermsOfUsePage').then(m => ({ default: m.TermsOfUsePage })));
const AboutWebsitePage = lazy(() => import('@/landing-page/AboutWebsitePage').then(m => ({ default: m.AboutWebsitePage })));
const WebsitePolicyPage = lazy(() => import('@/landing-page/WebsitePolicyPage').then(m => ({ default: m.WebsitePolicyPage })));
const SiteMapPage = lazy(() => import('@/landing-page/SiteMapPage').then(m => ({ default: m.SiteMapPage })));
const ContactPage = lazy(() => import('@/landing-page/ContactPage').then(m => ({ default: m.ContactPage })));
const OurInitiativePage = lazy(() => import('@/landing-page/OurInitiativePage').then(m => ({ default: m.OurInitiativePage })));
const VisionMissionPage = lazy(() => import('@/landing-page/VisionMissionPage').then(m => ({ default: m.VisionMissionPage })));
const AlmoraBlocksPage = lazy(() => import('@/landing-page/AlmoraBlocksPage').then(m => ({ default: m.AlmoraBlocksPage })));
const StaffDirectoryPage = lazy(() => import('@/landing-page/StaffDirectoryPage').then(m => ({ default: m.StaffDirectoryPage })));
const MediaGalleryPage = lazy(() => import('@/landing-page/MediaGalleryPage').then(m => ({ default: m.MediaGalleryPage })));
const NotFoundPage = lazy(() => import('@/landing-page/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const ServerErrorPage = lazy(() => import('@/landing-page/ServerErrorPage').then(m => ({ default: m.ServerErrorPage })));
const MaintenancePage = lazy(() => import('@/landing-page/MaintenancePage').then(m => ({ default: m.MaintenancePage })));

// 2. SWM Public Pages & SWM Admin Dashboard Pages
const SafaiPortalPage = lazy(() => import('@/swm/pages/SafaiPortalPage').then(m => ({ default: m.SafaiPortalPage })));
const ComplaintPage = lazy(() => import('@/swm/pages/ComplaintPage').then(m => ({ default: m.ComplaintPage })));
const CleanlinessBylawsPage = lazy(() => import('@/swm/pages/CleanlinessBylawsPage').then(m => ({ default: m.CleanlinessBylawsPage })));
const SwmRulesPage = lazy(() => import('@/swm/pages/SwmRulesPage').then(m => ({ default: m.SwmRulesPage })));

const DashboardPage = lazy(() => import('@/swm/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
const LiveTrackingPage = lazy(() => import('@/swm/dashboard/LiveTrackingPage').then(m => ({ default: m.LiveTrackingPage })));
const VehicleHistoryPage = lazy(() => import('@/swm/dashboard/VehicleHistoryPage').then(m => ({ default: m.VehicleHistoryPage })));
const ComplaintsPage = lazy(() => import('@/swm/dashboard/ComplaintsPage').then(m => ({ default: m.ComplaintsPage })));
const VehiclesPage = lazy(() => import('@/swm/dashboard/VehiclesPage').then(m => ({ default: m.VehiclesPage })));
const MediaDailyWorkPage = lazy(() => import('@/swm/dashboard/MediaDailyWorkPage').then(m => ({ default: m.MediaDailyWorkPage })));

// 3. Rental Public & Unified Admin Platform Pages
const RentalRootLayout = lazy(() => import('@/rental/RentalRootLayout').then(m => ({ default: m.RentalRootLayout })));
const RentalPortalPage = lazy(() => import('@/rental/RentalPortalPage').then(m => ({ default: m.RentalPortalPage })));
const RentalCheckStatusPage = lazy(() => import('@/rental/pages/RentalCheckStatusPage').then(m => ({ default: m.RentalCheckStatusPage })));
const AvailableShopsPage = lazy(() => import('@/rental/pages/AvailableShopsPage').then(m => ({ default: m.AvailableShopsPage })));
const RentalAdminSignInPage = lazy(() => import('@/rental/RentalAdminSignInPage').then(m => ({ default: m.RentalAdminSignInPage })));
const AdminPortalHubPage = lazy(() => import('@/rental/admin/AdminPortalHubPage').then(m => ({ default: m.AdminPortalHubPage })));
const RegisterTenantPage = lazy(() => import('@/rental/admin/RegisterTenantPage').then(m => ({ default: m.RegisterTenantPage })));
const TenantListPage = lazy(() => import('@/rental/admin/TenantListPage').then(m => ({ default: m.TenantListPage })));
const TenantProfilePage = lazy(() => import('@/rental/admin/TenantProfilePage').then(m => ({ default: m.TenantProfilePage })));
const PropertyManagementPage = lazy(() => import('@/rental/admin/PropertyManagementPage').then(m => ({ default: m.PropertyManagementPage })));
const ShopAllotmentHistoryPage = lazy(() => import('@/rental/admin/ShopAllotmentHistoryPage').then(m => ({ default: m.ShopAllotmentHistoryPage })));
const BillingManagementPage = lazy(() => import('@/rental/admin/BillingManagementPage').then(m => ({ default: m.BillingManagementPage })));
const CollectRentPage = lazy(() => import('@/rental/admin/CollectRentPage').then(m => ({ default: m.CollectRentPage })));
const CollectMultiRentPage = lazy(() => import('@/rental/admin/CollectMultiRentPage').then(m => ({ default: m.CollectMultiRentPage })));
const DemandChallanPage = lazy(() => import('@/rental/admin/DemandChallanPage').then(m => ({ default: m.DemandChallanPage })));
const AdminDashboardPage = lazy(() => import('@/rental/admin/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const SubAdminManagementPage = lazy(() => import('@/rental/admin/SubAdminManagementPage').then(m => ({ default: m.SubAdminManagementPage })));
const RegisterSubAdminPage = lazy(() => import('@/rental/admin/RegisterSubAdminPage').then(m => ({ default: m.RegisterSubAdminPage })));
const RegisterPropertyPage = lazy(() => import('@/rental/admin/RegisterPropertyPage').then(m => ({ default: m.RegisterPropertyPage })));
const RentLedgerPage = lazy(() => import('@/rental/admin/RentLedgerPage').then(m => ({ default: m.RentLedgerPage })));
const RecordsAuditPage = lazy(() => import('@/rental/admin/RecordsAuditPage').then(m => ({ default: m.RecordsAuditPage })));
const AdminNoticesPage = lazy(() => import('@/rental/admin/AdminNoticesPage').then(m => ({ default: m.AdminNoticesPage })));

const PageLoader = () => (
  <div className="flex h-screen w-full items-center justify-center bg-slate-50/50">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600"></div>
  </div>
);

const AdminEntryGate = () => {
  const { user, isAuthenticated, isVerifying } = useRentalAuth();
  if (isVerifying) {
    return <PageLoader />;
  }
  const isAdmin = Boolean(
    isAuthenticated &&
      user &&
      (user.role === 'SUPER_ADMIN' || user.role === 'SUB_ADMIN')
  );
  if (isAdmin) {
    return <Navigate to="/portal-select" replace />;
  }
  return <RentalAdminSignInPage initialRole="admin" />;
};

const isMaintenanceMode = import.meta.env.VITE_MAINTENANCE_MODE === 'true';

function App() {
  if (isMaintenanceMode) {
    return (
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <MaintenancePage />
        </Suspense>
      </BrowserRouter>
    );
  }

  const isAdminHost = isAdminPortalHost();

  return (
    <BrowserRouter>
      <ScrollToTop />
      {!isAdminHost && <WelcomeSplash />}
      <RentalComingSoonProvider>
        <RouteSEO />
        <Suspense fallback={<PageLoader />}>
          {isAdminHost ? (
            /* ── ADMIN SUBDOMAIN (`amazpa.zilapanchayatalmora.in`) ROUTES ONLY ── */
            <Routes>
              <Route element={<RentalRootLayout />}>
                <Route path="/" element={<AdminEntryGate />} />
                <Route path="/login" element={<AdminEntryGate />} />
                <Route path="/rental/signin" element={<AdminEntryGate />} />
                <Route path="/rental/login" element={<AdminEntryGate />} />
                <Route path="/rental/admin/login" element={<AdminEntryGate />} />
                <Route path="/rental/admin/signin" element={<AdminEntryGate />} />

                {/* 2-Portal Selector Hub (SWM Portal | Rental Portal) */}
                <Route
                  path="/portal-select"
                  element={
                    <RentalAdminGuard>
                      <AdminPortalHubPage />
                    </RentalAdminGuard>
                  }
                />

                {/* Option 1: SWM & Fleet Management Portal */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<DashboardPage />} />
                  <Route path="tracking" element={<LiveTrackingPage />} />
                  <Route path="history" element={<VehicleHistoryPage />} />
                  <Route path="route-replay" element={<Navigate to="/dashboard/history" replace />} />
                  <Route path="complaints" element={<ComplaintsPage />} />
                  <Route path="vehicles" element={<VehiclesPage />} />
                  <Route path="media" element={<MediaDailyWorkPage />} />
                </Route>

                {/* Option 2: Commercial Rental & Asset Management Portal */}
                <Route path="/rental/admin/dashboard" element={<RentalAdminGuard><AdminDashboardPage /></RentalAdminGuard>} />
                <Route path="/rental/admin" element={<RentalAdminGuard><AdminDashboardPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/subadmins" element={<RentalAdminGuard><SubAdminManagementPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/register-subadmin" element={<RentalAdminGuard><RegisterSubAdminPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/register-property" element={<RentalAdminGuard><RegisterPropertyPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/ledger" element={<RentalAdminGuard><RentLedgerPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/bahi-khata" element={<RentalAdminGuard><RentLedgerPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/records" element={<RentalAdminGuard><RecordsAuditPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/audit" element={<RentalAdminGuard><RecordsAuditPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/register-tenant" element={<RentalAdminGuard><RegisterTenantPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/tenants" element={<RentalAdminGuard><TenantListPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/tenants/:id" element={<RentalAdminGuard><TenantProfilePage /></RentalAdminGuard>} />
                <Route path="/rental/admin/tenant/:id" element={<RentalAdminGuard><TenantProfilePage /></RentalAdminGuard>} />
                <Route path="/rental/admin/properties" element={<RentalAdminGuard><PropertyManagementPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/properties/:id/allotment-history" element={<RentalAdminGuard><ShopAllotmentHistoryPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/billing" element={<RentalAdminGuard><BillingManagementPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/collect-multi/:tenantId" element={<RentalAdminGuard><CollectMultiRentPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/collect-rent/:billId" element={<RentalAdminGuard><CollectRentPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/demand-challan/:billId" element={<RentalAdminGuard><DemandChallanPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/bill/:billId" element={<RentalAdminGuard><DemandChallanPage /></RentalAdminGuard>} />
                <Route path="/rental/admin/notices" element={<RentalAdminGuard><AdminNoticesPage /></RentalAdminGuard>} />
              </Route>

              {/* Status & Fallback */}
              <Route path="/500" element={<ServerErrorPage />} />
              <Route path="/error" element={<ServerErrorPage />} />
              <Route path="/maintenance" element={<MaintenancePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          ) : (
            /* ── PUBLIC CITIZEN PORTAL (`zilapanchayatalmora.in`) ROUTES ONLY ── */
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />

                {/* Safai & Solid Waste Management Public Pages */}
                <Route path="/safai-portal" element={<SafaiPortalPage />} />
                <Route path="/swm" element={<SafaiPortalPage />} />
                <Route path="/pledge" element={<SafaiPortalPage />} />
                <Route path="/swachhata-pledge" element={<SafaiPortalPage />} />
                <Route path="/daily-work" element={<HomePage />} />
                <Route path="/dailywork" element={<HomePage />} />
                <Route path="/waste-protocol" element={<SafaiPortalPage />} />
                <Route path="/waste-segregation" element={<SafaiPortalPage />} />

                {/* Official Portal Sub-Pages */}
                <Route path="/our-initiative" element={<OurInitiativePage />} />
                <Route path="/initiative" element={<OurInitiativePage />} />
                <Route path="/vision-mission" element={<VisionMissionPage />} />
                <Route path="/blocks" element={<AlmoraBlocksPage />} />
                <Route path="/almora-blocks" element={<AlmoraBlocksPage />} />
                <Route path="/development-blocks" element={<AlmoraBlocksPage />} />
                <Route path="/staff-directory" element={<StaffDirectoryPage />} />
                <Route path="/staff-info" element={<StaffDirectoryPage />} />
                <Route path="/gallery" element={<MediaGalleryPage />} />
                <Route path="/media" element={<MediaGalleryPage />} />
                <Route path="/media-gallery" element={<MediaGalleryPage />} />
                <Route path="/blogs" element={<MediaGalleryPage />} />
                <Route path="/terms-of-use" element={<TermsOfUsePage />} />
                <Route path="/about-website" element={<AboutWebsitePage />} />
                <Route path="/website-policy" element={<WebsitePolicyPage />} />
                <Route path="/sitemap" element={<SiteMapPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/notices" element={<HomePage />} />
                <Route path="/notices-and-updates" element={<HomePage />} />
                <Route path="/complaint" element={<ComplaintPage />} />
                <Route path="/complaints" element={<ComplaintPage />} />
                <Route path="/complaint/register" element={<ComplaintPage />} />
                <Route path="/complaints/register" element={<ComplaintPage />} />
                <Route path="/complaint/track" element={<ComplaintPage />} />
                <Route path="/complaints/track" element={<ComplaintPage />} />
                <Route path="/bylaws" element={<CleanlinessBylawsPage />} />
                <Route path="/cleanliness-bylaws" element={<CleanlinessBylawsPage />} />
                <Route path="/bylaws/cleanliness" element={<CleanlinessBylawsPage />} />
                <Route path="/rules" element={<SwmRulesPage />} />
                <Route path="/swm-rules-2026" element={<SwmRulesPage />} />
                <Route path="/bylaws/swm-rules-2026" element={<SwmRulesPage />} />
                <Route path="/bylaws/rules-2026" element={<SwmRulesPage />} />
              </Route>

              {/* Public Commercial Asset & Rental Citizen Pages Only (Zero Admin Routes) */}
              <Route element={<RentalRootLayout />}>
                <Route path="/rental" element={<RentalPortalPage />} />
                <Route path="/rental-portal" element={<RentalPortalPage />} />
                <Route path="/rental-system" element={<RentalPortalPage />} />
                <Route path="/rental/check-status" element={<RentalCheckStatusPage />} />
                <Route path="/rental/available-shops" element={<AvailableShopsPage />} />
                <Route path="/rental/check-rent" element={<RentalCheckStatusPage />} />
                <Route path="/rental/dues" element={<RentalCheckStatusPage />} />
              </Route>

              {/* Status & 404 Catch-All (Blocks /signin, /signup, /dashboard, /rental/admin on Public Site) */}
              <Route path="/500" element={<ServerErrorPage />} />
              <Route path="/error" element={<ServerErrorPage />} />
              <Route path="/maintenance" element={<MaintenancePage />} />
              <Route path="/under-maintenance" element={<MaintenancePage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          )}
        </Suspense>
      </RentalComingSoonProvider>
      <Toaster position="top-right" richColors />
    </BrowserRouter>
  );
}

export default App;
