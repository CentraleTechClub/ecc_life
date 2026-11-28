import React, { useState, useEffect, Suspense, lazy } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
} from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/authContext';
import { PlatformSettingsProvider, usePlatformSettings } from './lib/settingsContext';
import {
  canAccessAdminConsole,
  canAccessSecurityPage,
  canReviewMusic,
  canReviewRooms,
} from './lib/permissions';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Dashboard } from './features/dashboard/Dashboard';
import { AuthModal } from './features/auth/AuthModal';
import { Invitations } from './features/dashboard/Invitations';
import { apiRequest } from './lib/api';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

const RoomsView = lazy(() =>
  import('./features/rooms/RoomsView').then((m) => ({ default: m.RoomsView }))
);
const BiblioView = lazy(() =>
  import('./features/library/BiblioView').then((m) => ({ default: m.BiblioView }))
);
const LaundryView = lazy(() =>
  import('./features/laundry/LaundryView').then((m) => ({ default: m.LaundryView }))
);
const SportsView = lazy(() =>
  import('./features/sports/SportsView').then((m) => ({ default: m.SportsView }))
);
const ApprovalsView = lazy(() =>
  import('./features/admin/ApprovalsView').then((m) => ({ default: m.ApprovalsView }))
);
const MusicApprovalsView = lazy(() =>
  import('./features/admin/MusicApprovalsView').then((m) => ({ default: m.MusicApprovalsView }))
);
const GuardsView = lazy(() =>
  import('./features/admin/GuardsView').then((m) => ({ default: m.GuardsView }))
);
const AdminView = lazy(() =>
  import('./features/admin/AdminView').then((m) => ({ default: m.AdminView }))
);

const TAB_TO_PATH: Record<string, string> = {
  dashboard: '/',
  rooms: '/rooms',
  biblio: '/biblio',
  laundry: '/laundry',
  sports: '/sports',
  approvals: '/approvals',
  'music-approvals': '/music-approvals',
  guards: '/guards',
  admin: '/admin',
};

const RoleGuard: React.FC<{ allowed: boolean; children: React.ReactElement }> = ({ allowed, children }) => {
  const { isLoading } = useAuth();
  if (isLoading) return null;
  if (!allowed) return <Navigate to="/" replace />;
  return children;
};

const ResetPasswordRoute: React.FC<{
  onOpenReset: (token: string, email: string) => void;
}> = ({ onOpenReset }) => {
  const { token = '' } = useParams();
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    onOpenReset(token, params.get('email') || '');
  }, [token, location.search, onOpenReset]);

  return null;
};

const RouteFallback: React.FC = () => (
  <div className="py-16 text-center font-mono text-xs text-ecc-muted">
    Chargement de l’espace…
  </div>
);

const MainApp: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const { settings } = usePlatformSettings();

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [resetContext, setResetContext] = useState<{ token: string; email: string } | null>(null);
  const [actionAlert, setActionAlert] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const { user, token } = useAuth();

  useEffect(() => {
    if (navigationType === 'PUSH') {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, navigationType]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        window.dispatchEvent(new Event('campus:refresh-data'));
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const pathname = location.pathname;

    const processLinks = async () => {
      if (
        pathname.includes('confirm-biblio') ||
        params.has('confirmBiblio') ||
        params.get('action') === 'confirm-biblio'
      ) {
        if (!token) {
          setAuthModalOpen(true);
          return;
        }
        const reservationId = params.get('reservationId') || params.get('resId');
        const confirmationToken = params.get('token');
        if (reservationId && confirmationToken) {
          try {
            const res = await apiRequest(
              '/biblio/confirm-member-link',
              {
                method: 'POST',
                body: JSON.stringify({ reservationId, token: confirmationToken }),
              },
              token
            );
            setActionAlert({
              type: 'success',
              text: res.message || 'Présence confirmée avec succès sur le box !',
            });
            navigate('/biblio', { replace: true });
          } catch (e: any) {
            setActionAlert({
              type: 'error',
              text: e.message || 'Erreur lors de la confirmation du box.',
            });
            navigate('/biblio', { replace: true });
          }
        }
      }

      if (
        pathname.includes('confirm-sport') ||
        params.has('confirmSport') ||
        params.get('action') === 'confirm-sport' ||
        params.get('action') === 'confirm-reservation'
      ) {
        if (!token) {
          setAuthModalOpen(true);
          return;
        }
        const reservationId = params.get('reservationId') || params.get('resId');
        const confirmationToken = params.get('token');
        if (reservationId && confirmationToken) {
          try {
            const res = await apiRequest(
              '/sports/confirm-participant-link',
              {
                method: 'POST',
                body: JSON.stringify({ reservationId, token: confirmationToken }),
              },
              token
            );
            setActionAlert({
              type: 'success',
              text: res.message || 'Participation sportive confirmée !',
            });
            navigate('/sports', { replace: true });
          } catch (e: any) {
            setActionAlert({
              type: 'error',
              text: e.message || 'Erreur lors de la confirmation sportive.',
            });
            navigate('/sports', { replace: true });
          }
        }
      }

      if (pathname.includes('verify-email') || pathname.includes('activate') || params.has('activateToken')) {
        const actToken = params.get('token') || params.get('activateToken');
        if (actToken) {
          try {
            const res = await apiRequest('/auth/verify-email', {
              method: 'POST',
              body: JSON.stringify({ token: actToken }),
            });
            setActionAlert({
              type: 'success',
              text: res.message || 'Compte activé avec succès !',
            });
          } catch (e: any) {
            setActionAlert({
              type: 'error',
              text: e.message || 'Lien d’activation invalide.',
            });
          } finally {
            navigate('/', { replace: true });
          }
        }
      }
    };

    void processLinks();
  }, [token, location.pathname, location.search, navigate]);

  const setCurrentTab = (tab: string) => {
    const target = TAB_TO_PATH[tab] || '/';
    if (location.pathname !== target) {
      navigate(target);
    }
  };

  const openResetModal = React.useCallback((resetToken: string, email: string) => {
    setResetContext({ token: resetToken, email });
    setAuthModalOpen(true);
  }, []);

  const isDashboard =
    location.pathname === '/' ||
    location.pathname.startsWith('/reset-password/') ||
    location.pathname === '/verify-email' ||
    location.pathname === '/confirm-biblio' ||
    location.pathname === '/confirm-sport';

  const routesElement = (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route
          path="/"
          element={
            <Dashboard
              setCurrentTab={setCurrentTab}
              openAuthModal={() => { setResetContext(null); setAuthModalOpen(true); }}
            />
          }
        />
        <Route path="/rooms" element={<RoomsView initialTab="BROWSE" />} />
        <Route path="/rooms/my-requests" element={<RoomsView initialTab="MY_REQUESTS" />} />
        <Route path="/biblio" element={<BiblioView />} />
        <Route path="/laundry" element={<LaundryView />} />
        <Route path="/sports" element={<SportsView />} />
        <Route
          path="/approvals"
          element={
            <RoleGuard allowed={canReviewRooms(user?.role) && Boolean(token)}>
              <ApprovalsView />
            </RoleGuard>
          }
        />
        <Route
          path="/music-approvals"
          element={
            <RoleGuard allowed={canReviewMusic(user?.role, user?.email) && Boolean(token)}>
              <MusicApprovalsView initialTab="PENDING" />
            </RoleGuard>
          }
        />
        <Route
          path="/music-approvals/history"
          element={
            <RoleGuard allowed={canReviewMusic(user?.role, user?.email) && Boolean(token)}>
              <MusicApprovalsView initialTab="HISTORY" />
            </RoleGuard>
          }
        />
        <Route
          path="/guards"
          element={
            <RoleGuard allowed={canAccessSecurityPage(user?.role, user?.email) && Boolean(token)}>
              <GuardsView />
            </RoleGuard>
          }
        />
        <Route
          path="/admin"
          element={
            <RoleGuard allowed={canAccessAdminConsole(user?.role) && Boolean(token)}>
              <AdminView />
            </RoleGuard>
          }
        />
        <Route
          path="/reset-password/:token"
          element={
            <>
              <ResetPasswordRoute onOpenReset={openResetModal} />
              <Dashboard
                setCurrentTab={setCurrentTab}
                openAuthModal={() => { setResetContext(null); setAuthModalOpen(true); }}
              />
            </>
          }
        />
        <Route
          path="/verify-email"
          element={
            <Dashboard
              setCurrentTab={setCurrentTab}
              openAuthModal={() => { setResetContext(null); setAuthModalOpen(true); }}
            />
          }
        />
        <Route
          path="/confirm-biblio"
          element={
            <Dashboard
              setCurrentTab={setCurrentTab}
              openAuthModal={() => { setResetContext(null); setAuthModalOpen(true); }}
            />
          }
        />
        <Route
          path="/confirm-sport"
          element={
            <Dashboard
              setCurrentTab={setCurrentTab}
              openAuthModal={() => { setResetContext(null); setAuthModalOpen(true); }}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7F7] bg-swiss-grid ecc-workspace-shell text-[#0B3B46] font-sans">
      <Navbar openAuthModal={() => { setResetContext(null); setAuthModalOpen(true); }} />

      {settings.campus_banner_enabled && settings.campus_banner_message && (
        <div className="bg-[#FEF6DC] border-b border-[#0B3B46] text-[#0B3B46] text-xs py-2.5 px-4 print:hidden">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 font-medium text-center">
            <Info className="w-4 h-4 text-[#92400E] shrink-0" />
            <span>{settings.campus_banner_message}</span>
          </div>
        </div>
      )}

      <main key={user?.id || 'anonymous'} className="flex-1 w-full">
        {actionAlert && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div
              className={`px-4 py-3 rounded-none font-medium flex items-center justify-between text-xs border ${
                actionAlert.type === 'success'
                  ? 'bg-[#E6F5F2] text-[#0B3B46] border-[#0F9D84]'
                  : 'bg-[#FDF0F0] text-[#B91C1C] border-[#B91C1C]'
              }`}
            >
              <div className="flex items-center gap-2">
                {actionAlert.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#0F9D84] shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                )}
                <span>{actionAlert.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionAlert(null)}
                className="text-[#4B656D] hover:text-[#0B3B46] text-xs font-bold px-1"
                aria-label="Fermer l'alerte"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {isDashboard ? (
          <>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 empty:hidden [&:has(section)]:pt-4">
              <Invitations />
            </div>
            {routesElement}
          </>
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
            <Invitations />
            {routesElement}
          </div>
        )}
      </main>

      <Footer />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          if (location.pathname.startsWith('/reset-password/')) {
            setResetContext(null);
            navigate('/', { replace: true });
          }
        }}
        resetContext={resetContext}
        onResetSuccess={(msg) => {
          setActionAlert({ type: 'success', text: msg });
          setResetContext(null);
          navigate('/', { replace: true });
        }}
      />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <PlatformSettingsProvider>
        <AuthProvider>
          <MainApp />
        </AuthProvider>
      </PlatformSettingsProvider>
    </BrowserRouter>
  );
};

export default App;
