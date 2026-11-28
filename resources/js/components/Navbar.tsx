import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/authContext';
import { canReviewMusic, canReviewRooms, canAccessSecurityPage, canAccessAdminConsole } from '../lib/permissions';
import { usePlatformSettings } from '../lib/settingsContext';
import { apiRequest } from '../lib/api';
import { AppNotification } from '../lib/initialData';
import { useBackableOverlay } from '../hooks/useBackableOverlay';
import {
  Building2,
  BookOpen,
  Shirt,
  Trophy,
  CheckSquare,
  Music,
  LogOut,
  Menu,
  X,
  ArrowRight,
  ArrowUpRight,
  GraduationCap,
  Settings,
  Bell,
  ShieldAlert,
} from 'lucide-react';

interface NavbarProps {
  openAuthModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ openAuthModal }) => {
  const { user, token, logout } = useAuth();
  const { settings } = usePlatformSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [darkCanvas, setDarkCanvas] = useState(false);

  const toggleContrastMode = () => {
    const next = !darkCanvas;
    setDarkCanvas(next);
    document.documentElement.classList.toggle('ecc-dark-mode', next);
  };

  useEffect(() => {
    if (!token) {
      setNotifications([]);
      return;
    }
    let active = true;
    const loadNotifs = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const notifs = await apiRequest('/notifications', {}, token);
        if (active) setNotifications(notifs || []);
      } catch { }
    };
    void loadNotifs();
    const interval = setInterval(() => {
      void loadNotifs();
    }, 30000);
    const onVisibility = () => {
      if (!document.hidden) void loadNotifs();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [token]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'POST' }, token);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch { }
  };

  const isMusicManager = canReviewMusic(user?.role, user?.email);
  const isRoomStaff = canReviewRooms(user?.role);
  const isSecurity = canAccessSecurityPage(user?.role, user?.email);
  const isSuperAdmin = canAccessAdminConsole(user?.role);

  const primaryNavItems = [
    { id: 'dashboard', path: '/', end: true, label: 'Accueil', icon: Building2 },
    { id: 'rooms', path: '/rooms', end: false, label: 'Salles & Amphis', icon: Building2 },
    { id: 'biblio', path: '/biblio', end: true, label: 'BiblioBox', icon: BookOpen },
    { id: 'laundry', path: '/laundry', end: true, label: 'Laundry', icon: Shirt },
    { id: 'sports', path: '/sports', end: true, label: 'Sports & Musique', icon: Trophy },
  ];

  const staffNavItems: { id: string; path: string; end: boolean; label: string; icon: React.ComponentType<{ className?: string }> }[] = [];

  if (isMusicManager) {
    staffNavItems.push({ id: 'music-approvals', path: '/music-approvals', end: false, label: 'Validation Salle de Musique', icon: Music });
  }

  if (isRoomStaff) {
    staffNavItems.push({ id: 'approvals', path: '/approvals', end: true, label: 'Validation des Salles', icon: CheckSquare });
  }

  if (isSecurity) {
    staffNavItems.push({ id: 'guards', path: '/guards', end: true, label: 'Poste de Sécurité', icon: ShieldAlert });
  }

  if (isSuperAdmin) {
    staffNavItems.push({ id: 'admin', path: '/admin', end: false, label: 'Administration', icon: Settings });
  }

  const navItems = [...primaryNavItems, ...staffNavItems];
  const isHome = location.pathname === '/';
  const showMobileMenu = !isHome || staffNavItems.length > 0;
  const isPathActive = (path: string, end: boolean) =>
    end ? location.pathname === path : location.pathname.startsWith(path);

  useBackableOverlay('mobile-nav', showMobileMenu && mobileMenuOpen, () => setMobileMenuOpen(false));
  useBackableOverlay('notifications-popover', showNotifications, () => setShowNotifications(false));

  useEffect(() => {
    setMobileMenuOpen(false);
    setShowNotifications(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  const handleMobileNav = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    if (location.pathname !== path) {
      navigate(path, { replace: true });
    }
    setMobileMenuOpen(false);
  };

  const userInitials = user
    ? `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'EC'
    : '';

  return (
    <header className="sticky top-0 z-50 bg-[#0B3B46] text-white py-2.5 sm:py-3 border-b border-white/15 print:hidden">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        {/* Framed Neo-Bauhaus 1px Rectangular Navbar */}
        <div className="border border-white/45 bg-[#0B3B46]/95 px-2.5 sm:px-5 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          {/* Left: Official Centrale Casablanca Logo + ECC CAMPUS Architectural Lockup */}
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2 sm:gap-3 min-w-0 shrink text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C430]"
            aria-label="ECC Campus — Retour à l'accueil"
          >
            <span className="bg-white px-1.5 sm:px-2 py-1 rounded-none border border-white/40 group-hover:border-[#F4C430] inline-flex items-center justify-center shrink-0">
              <img
                src="/CENTRALE_CASA_LOGO_OK.png"
                alt="École Centrale Casablanca"
                className="h-8 sm:h-10 w-auto object-contain"
              />
            </span>
            <span aria-hidden="true" className="h-6 w-px bg-white/30 hidden sm:inline-block shrink-0" />
            <span className="font-display font-extrabold text-sm sm:text-lg tracking-wide sm:tracking-wider text-white uppercase group-hover:text-[#F4C430] truncate">
              ECC CAMPUS
            </span>
          </Link>

          {/* Center: Horizontal Navigation Links (visible on desktop across all pages, including Home) */}
          <nav
            aria-label="Navigation principale"
            className="hidden lg:flex items-center justify-center gap-1.5 h-full"
          >
            {navItems.map((item) => {
              const isActive = isPathActive(item.path, item.end);
              return (
                <Link
                  key={item.id}
                  to={item.path}
                  className={`relative h-full px-3 flex items-center text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-white font-semibold'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-2 right-2 bottom-0 h-[3px] bg-[#F4C430]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: High-Contrast Auth / Profile & Theme Controls */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-2 text-xs">
                {/* Notification Bell */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="relative w-10 h-10 border border-white/50 hover:border-white hover:bg-white/15 text-white flex items-center justify-center rounded-none"
                    title="Notifications"
                    aria-label="Notifications"
                    aria-expanded={showNotifications}
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 bg-[#F4C430] text-[#0B3B46] font-mono font-bold text-[10px] min-w-[18px] h-[18px] px-1 flex items-center justify-center border border-[#0B3B46]">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 mt-2 w-80 bg-white text-[#0B3B46] rounded-none border border-[#0B3B46] shadow-[4px_4px_0px_#072A32] z-50 overflow-hidden">
                      <div className="px-4 py-3 bg-[#0B3B46] text-white flex items-center justify-between border-b border-white/20">
                        <div className="flex items-center gap-2">
                          <Bell className="w-3.5 h-3.5 text-[#F4C430]" />
                          <span className="font-display font-bold text-xs uppercase tracking-wider">
                            Notifications
                          </span>
                          {unreadCount > 0 && (
                            <span className="bg-[#0F9D84] text-white font-mono text-[10px] font-bold px-1.5 py-0.5">
                              {unreadCount}
                            </span>
                          )}
                        </div>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="text-[11px] text-white/80 hover:text-[#F4C430] underline underline-offset-2"
                          >
                            Tout marquer comme lu
                          </button>
                        )}
                      </div>

                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 text-xs">
                        {notifications.length === 0 ? (
                          <div className="p-5 text-center text-slate-500">
                            Aucune notification pour le moment.
                          </div>
                        ) : (
                          notifications.map((notif) => (
                            <div
                              key={notif.id}
                              className={`p-3.5 space-y-1 ${!notif.read ? 'bg-[#FEF6DC]' : 'bg-white'
                                }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-semibold text-[#0B3B46] text-[11px] flex items-center gap-1.5">
                                  {notif.type === 'WARNING' && (
                                    <span className="w-2 h-2 bg-[#F4C430] inline-block shrink-0" />
                                  )}
                                  {notif.title}
                                </span>
                                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                  {new Date(notif.createdAt).toLocaleDateString('fr-FR', {
                                    day: 'numeric',
                                    month: 'short',
                                  })}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed">
                                {notif.message}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* User Name Box */}
                <span className="h-10 px-3.5 border border-white/50 bg-[#072A32] text-white font-semibold inline-flex items-center gap-2 max-w-[170px]">
                  <span className="w-5 h-5 bg-[#F4C430] text-[#0B3B46] font-display font-extrabold text-[10px] flex items-center justify-center shrink-0">
                    {userInitials}
                  </span>
                  <span className="truncate">{user.firstName} {user.lastName}</span>
                </span>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-10 h-10 border border-white/50 hover:border-[#F4C430] hover:bg-[#F4C430] hover:text-[#0B3B46] text-white flex items-center justify-center rounded-none"
                  title="Déconnexion"
                  aria-label="Déconnexion"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="h-10 px-4 py-2 border border-[#F4C430] bg-[#F4C430] text-[#0B3B46] hover:bg-white hover:border-white hover:shadow-[3px_3px_0px_#0F9D84] hover:-translate-x-0.5 hover:-translate-y-0.5 font-display font-extrabold text-xs sm:text-[13px] tracking-wide inline-flex items-center gap-1.5 rounded-none"
              >
                <span>Connexion</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Bauhaus Light/Dark Contrast Toggle Icon (matched height & crisp border) */}
            <button
              type="button"
              onClick={toggleContrastMode}
              aria-label={darkCanvas ? 'Activer le fond clair' : 'Activer le fond sombre'}
              title={darkCanvas ? 'Fond clair' : 'Fond pétrole'}
              className="w-10 h-10 border border-white/50 hover:border-white hover:bg-white/15 text-white flex items-center justify-center rounded-none"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="w-4 h-4" fill="none">
                <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.7" />
                <path d="M10 3a7 7 0 0 1 0 14V3Z" fill="currentColor" />
              </svg>
            </button>
          </div>

          {/* Mobile / Tablet Right Controls (route-aware to prevent overflow on 360px-414px screens) */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            {/* On Home (/): show compact Connexion (or compact logout if signed in), hide hamburger for standard users */}
            {isHome && !user && (
              <button
                type="button"
                onClick={openAuthModal}
                className="h-9 px-3 py-1.5 border border-[#F4C430] bg-[#F4C430] text-[#0B3B46] hover:bg-white hover:border-white font-display font-extrabold text-xs inline-flex items-center gap-1 rounded-none shrink-0 whitespace-nowrap"
              >
                <span>Connexion</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </button>
            )}
            {isHome && user && (
              <button
                type="button"
                onClick={handleLogout}
                className="w-9 h-9 border border-white/50 hover:border-[#F4C430] hover:bg-[#F4C430] hover:text-[#0B3B46] text-white flex items-center justify-center rounded-none shrink-0"
                title="Déconnexion"
                aria-label="Déconnexion"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}

            {/* Theme Toggle (always visible on mobile) */}
            <button
              type="button"
              onClick={toggleContrastMode}
              aria-label={darkCanvas ? 'Activer le fond clair' : 'Activer le fond sombre'}
              className="w-9 h-9 border border-white/50 hover:bg-white/15 text-white flex items-center justify-center rounded-none shrink-0"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="w-4 h-4" fill="none">
                <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.7" />
                <path d="M10 3a7 7 0 0 1 0 14V3Z" fill="currentColor" />
              </svg>
            </button>

            {/* Hamburger Menu: shown on inner service pages (and for staff users with role-gated tools) */}
            {showMobileMenu && (
              <button
                type="button"
                aria-label="Menu de navigation"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="h-9 px-2.5 border border-white/50 text-white hover:bg-white/15 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-none shrink-0"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                <span className="hidden sm:inline">Menu</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Framed Drawer (nav links + divider + Connexion / account controls) */}
        {showMobileMenu && mobileMenuOpen && (
          <div className="lg:hidden border-x border-b border-white/45 bg-[#072A32] p-4 space-y-3">
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = isPathActive(item.path, item.end);
                return (
                  <Link
                    key={item.id}
                    to={item.path}
                    onClick={(e) => handleMobileNav(e, item.path)}
                    className={`w-full text-left px-3.5 py-2.5 text-sm font-medium flex items-center gap-2.5 border rounded-none ${isActive
                        ? 'bg-[#0F9D84] text-white border-[#0F9D84] font-semibold'
                        : 'text-white/85 border-white/15 hover:border-white/50 hover:bg-white/5'
                      }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            {/* External Portals: Edunao & ProES (2-column Neo-Bauhaus row) */}
            <div className="border-t border-white/15 pt-3 grid grid-cols-2 gap-2 text-xs">
              <a
                href={settings.edunao_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-none border border-white/20 hover:border-white/50 hover:bg-white/10 text-white px-3 py-2.5 font-medium flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <GraduationCap className="w-4 h-4 text-[#0F9D84] shrink-0" />
                  <span className="truncate">Edunao</span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-white/75 shrink-0" />
              </a>
              <a
                href={settings.proes_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-none border border-white/20 hover:border-white/50 hover:bg-white/10 text-white px-3 py-2.5 font-medium flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Settings className="w-4 h-4 text-[#0F9D84] shrink-0" />
                  <span className="truncate">ProES</span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-white/75 shrink-0" />
              </a>
            </div>

            <div className="pt-3 border-t border-white/20 flex justify-between items-center text-xs">
              {user ? (
                <>
                  <span className="text-white font-medium flex items-center gap-2">
                    <span className="w-6 h-6 bg-[#F4C430] text-[#0B3B46] font-display font-extrabold text-[10px] flex items-center justify-center">
                      {userInitials}
                    </span>
                    {user.firstName} {user.lastName}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-1.5 border border-white/50 text-white hover:bg-[#F4C430] hover:text-[#0B3B46] hover:border-[#F4C430] font-medium inline-flex items-center gap-1.5 rounded-none"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Déconnexion
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    openAuthModal();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full bg-[#F4C430] hover:bg-white text-[#0B3B46] font-display font-extrabold py-2.5 inline-flex items-center justify-center gap-1.5 rounded-none"
                >
                  <span>Connexion</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
