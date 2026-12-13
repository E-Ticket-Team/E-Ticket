import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';

const EventsPage = lazy(() =>
  import('./pages/EventsPage').then((m) => ({ default: m.EventsPage })),
);
const EventDetailPage = lazy(() =>
  import('./pages/EventDetailPage').then((m) => ({ default: m.EventDetailPage })),
);
const OrganizationLandingPage = lazy(() =>
  import('./pages/OrganizationLandingPage').then((m) => ({
    default: m.OrganizationLandingPage,
  })),
);
const TicketLookupPage = lazy(() =>
  import('./pages/TicketLookupPage').then((m) => ({
    default: m.TicketLookupPage,
  })),
);
const ScannerPage = lazy(() =>
  import('./pages/ScannerPage').then((m) => ({ default: m.ScannerPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterCustomerPage = lazy(() =>
  import('./pages/auth/RegisterCustomerPage').then((m) => ({
    default: m.RegisterCustomerPage,
  })),
);
const RegisterOrganizationPage = lazy(() =>
  import('./pages/auth/RegisterOrganizationPage').then((m) => ({
    default: m.RegisterOrganizationPage,
  })),
);
const CheckoutPage = lazy(() =>
  import('./pages/customer/CheckoutPage').then((m) => ({
    default: m.CheckoutPage,
  })),
);
const MyTicketsPage = lazy(() =>
  import('./pages/customer/MyTicketsPage').then((m) => ({
    default: m.MyTicketsPage,
  })),
);
const MyAccountPage = lazy(() =>
  import('./pages/customer/MyAccountPage').then((m) => ({
    default: m.MyAccountPage,
  })),
);
const OrganizerDashboardPage = lazy(() =>
  import('./pages/organizer/OrganizerDashboardPage').then((m) => ({
    default: m.OrganizerDashboardPage,
  })),
);
const EventFormPage = lazy(() =>
  import('./pages/organizer/EventFormPage').then((m) => ({
    default: m.EventFormPage,
  })),
);
const OrganizerAttendeesPage = lazy(() =>
  import('./pages/organizer/OrganizerAttendeesPage').then((m) => ({
    default: m.OrganizerAttendeesPage,
  })),
);
const OrganizerTeamPage = lazy(() =>
  import('./pages/organizer/OrganizerTeamPage').then((m) => ({
    default: m.OrganizerTeamPage,
  })),
);
const EventAnalyticsPage = lazy(() =>
  import('./pages/organizer/EventAnalyticsPage').then((m) => ({
    default: m.EventAnalyticsPage,
  })),
);
const OrganizerPromosPage = lazy(() =>
  import('./pages/organizer/OrganizerPromosPage').then((m) => ({
    default: m.OrganizerPromosPage,
  })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[55vh] flex flex-col items-center justify-center gap-3 px-4 py-16 text-center">
      <div className="w-8 h-8 rounded-full border-2 border-[#087F5B] border-t-transparent animate-spin" />
      <span className="text-xs font-semibold text-[#53665E]">Loading page...</span>
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              {/* Standalone Full-Page Auth Flows (no header or footer) */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterCustomerPage />} />
              <Route
                path="/register/organization"
                element={<RegisterOrganizationPage />}
              />

              <Route element={<Layout />}>
                {/* Public Discovery & Guest-Capable Checkout */}
                <Route path="/" element={<HomePage />} />
                <Route path="/events" element={<EventsPage />} />
                <Route path="/events/:id" element={<EventDetailPage />} />
                <Route path="/organization" element={<OrganizationLandingPage />} />
                <Route path="/checkout/:orderId" element={<CheckoutPage />} />

                {/* Authenticated Customer / Organizer / Admin Flows */}
                <Route
                  path="/my-account"
                  element={
                    <ProtectedRoute allowedRoles={['CUSTOMER', 'ORGANIZER', 'ADMIN']}>
                      <MyAccountPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-tickets"
                  element={
                    <ProtectedRoute allowedRoles={['CUSTOMER', 'ORGANIZER', 'ADMIN']}>
                      <MyTicketsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tickets"
                  element={
                    <ProtectedRoute>
                      <TicketLookupPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tickets/:code"
                  element={
                    <ProtectedRoute>
                      <TicketLookupPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<NotFoundPage />} />
              </Route>

              {/* Standalone SaaS Workspaces (Full-height sidebar & top bar, no landing footer) */}
              <Route
                path="/scanner"
                element={
                  <ProtectedRoute allowedRoles={['SCANNER', 'ORGANIZER', 'ADMIN']}>
                    <ScannerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/scanner"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <ScannerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/team"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <OrganizerTeamPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <OrganizerDashboardPage initialTab="overview" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/events"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <OrganizerDashboardPage initialTab="events" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/orders"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <OrganizerDashboardPage initialTab="orders" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/events/new"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <EventFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/events/:id/edit"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <EventFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/events/:id/analytics"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <EventAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/promos"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <OrganizerPromosPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/attendees"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <OrganizerAttendeesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizer/check-ins"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']}>
                    <OrganizerAttendeesPage checkInsOnly />
                  </ProtectedRoute>
                }
              />

              {/* System Admin Console */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage initialTab="overview" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/events"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage initialTab="events" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage initialTab="users" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/orders"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage initialTab="orders" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/tickets"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage initialTab="tickets" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/audit"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage initialTab="audit" />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
