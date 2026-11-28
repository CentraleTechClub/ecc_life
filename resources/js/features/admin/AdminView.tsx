import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, type Role } from '../../lib/authContext';
import { apiRequest } from '../../lib/api';
import {
  DEFAULT_PLATFORM_SETTINGS,
  usePlatformSettings,
  type PlatformSettings,
  type StagiairesShuttleRow,
  type StudentShuttleRow,
} from '../../lib/settingsContext';
import { campusDate } from '../../lib/campusTime';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import {
  Activity,
  AlertCircle,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Shirt,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';

type AdminTab = 'overview' | 'quotas' | 'settings' | 'resources' | 'users';

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'STUDENT', label: 'Étudiant (STUDENT)' },
  { value: 'CLUB_LEAD', label: 'Responsable Club (CLUB_LEAD)' },
  { value: 'SCOLARITE_STAFF', label: 'Service Scolarité (SCOLARITE_STAFF)' },
  { value: 'CAMPUS_STAFF', label: 'Campus Manager (CAMPUS_STAFF)' },
  { value: 'BIBLIO_ADMIN', label: 'Admin BiblioBox (BIBLIO_ADMIN)' },
  { value: 'LAUNDRY_ADMIN', label: 'Admin Laverie (LAUNDRY_ADMIN)' },
  { value: 'MUSIC_APPROVER', label: 'Approbateur Musique (MUSIC_APPROVER)' },
  { value: 'SECURITY_GUARD', label: 'Poste de Sécurité (SECURITY_GUARD)' },
  { value: 'PLATFORM_ADMIN', label: 'Super-Administrateur (PLATFORM_ADMIN)' },
];

const RESOURCE_TYPE_LABELS: Record<string, string> = {
  ROOM: 'Salles & Amphis',
  BOX: 'BiblioBox',
  LAUNDRY: 'Laverie',
  SPORT: 'Sports',
  MUSIC: 'Salle de Musique',
};

export const AdminView: React.FC = () => {
  const { user, token, refreshProfile } = useAuth();
  const { applySettings, refreshSettings } = usePlatformSettings();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab') as AdminTab | null;
  const activeTab: AdminTab =
    rawTab && ['overview', 'quotas', 'settings', 'resources', 'users'].includes(rawTab)
      ? rawTab
      : 'overview';

  const setActiveTab = (tab: AdminTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'overview') next.delete('tab');
        else next.set('tab', tab);
        return next;
      },
      { replace: true }
    );
  };

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Overview state
  const [overview, setOverview] = useState<any | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Quotas state
  const [quotaSearch, setQuotaSearch] = useState('');
  const [quotaData, setQuotaData] = useState<{
    limits: { biblioSessions: number; laundryHours: number };
    students: any[];
    recentResets: any[];
  }>({ limits: { biblioSessions: 5, laundryHours: 8 }, students: [], recentResets: [] });
  const [loadingQuotas, setLoadingQuotas] = useState(false);
  const [busyQuotaKey, setBusyQuotaKey] = useState<string | null>(null);
  const [confirmGlobalReset, setConfirmGlobalReset] = useState<'BIBLIO_SESSIONS' | 'LAUNDRY_HOURS' | null>(null);

  // Settings state
  const [formSettings, setFormSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [priorityEmailsText, setPriorityEmailsText] = useState(
    DEFAULT_PLATFORM_SETTINGS.sports_priority_emails.join('\n')
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Resources & Blocked slots state
  const [resourcesList, setResourcesList] = useState<any[]>([]);
  const [resourceFilter, setResourceFilter] = useState<string>('ALL');
  const [blockedSlots, setBlockedSlots] = useState<any[]>([]);
  const [loadingResources, setLoadingResources] = useState(false);
  const [newResourceModal, setNewResourceModal] = useState(false);
  const [newResource, setNewResource] = useState({
    name: '',
    code: '',
    type: 'ROOM',
    capacity: 30,
    location: '',
    equipment: '',
  });
  const [blockForm, setBlockForm] = useState({
    resourceId: 1,
    title: 'Examen / Maintenance officielle',
    date: campusDate(),
    startTime: '08:30',
    endTime: '12:00',
  });

  // Users & Roles state
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [usersList, setUsersList] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [newUserModal, setNewUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    role: 'CLUB_LEAD' as Role,
    password: '',
    studentId: '',
    roomNumber: '',
    currentPassword: '',
  });
  const [roleConfirmModal, setRoleConfirmModal] = useState<{
    mode: 'ROLE' | 'DELETE';
    targetUser: any;
    nextRole?: Role;
    currentPassword: string;
    error?: string;
  } | null>(null);

  useBackableOverlay('admin-new-resource', newResourceModal, () => setNewResourceModal(false));
  useBackableOverlay('admin-new-user', newUserModal, () => setNewUserModal(false));
  useBackableOverlay('admin-role-confirm', Boolean(roleConfirmModal), () => setRoleConfirmModal(null));
  useBackableOverlay('admin-global-reset', Boolean(confirmGlobalReset), () => setConfirmGlobalReset(null));

  const loadOverview = async () => {
    if (!token) return;
    setLoadingOverview(true);
    try {
      const data = await apiRequest('/admin/overview', {}, token);
      setOverview(data);
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Impossible de charger les statistiques.' });
    } finally {
      setLoadingOverview(false);
    }
  };

  const loadQuotas = async (search = quotaSearch) => {
    if (!token) return;
    setLoadingQuotas(true);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const data = await apiRequest(`/admin/quotas${q}`, {}, token);
      setQuotaData(data);
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Impossible de charger les quotas étudiants.' });
    } finally {
      setLoadingQuotas(false);
    }
  };

  const loadAdminSettings = async () => {
    if (!token) return;
    try {
      const data = await apiRequest<{ settings: PlatformSettings }>('/admin/settings', {}, token);
      if (data?.settings) {
        setFormSettings(data.settings);
        setPriorityEmailsText((data.settings.sports_priority_emails || []).join('\n'));
      }
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Impossible de charger les paramètres.' });
    }
  };

  const loadResourcesAndBlocks = async () => {
    if (!token) return;
    setLoadingResources(true);
    try {
      const [resData, blocksData] = await Promise.all([
        apiRequest('/admin/resources', {}, token),
        apiRequest('/admin/blocked-slots', {}, token),
      ]);
      const list = resData?.resources || [];
      setResourcesList(list);
      if (list.length > 0 && !list.some((r: any) => r.id === blockForm.resourceId)) {
        setBlockForm((prev) => ({ ...prev, resourceId: list[0].id }));
      }
      setBlockedSlots(blocksData || []);
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Impossible de charger le catalogue.' });
    } finally {
      setLoadingResources(false);
    }
  };

  const loadUsers = async (search = userSearch, role = userRoleFilter) => {
    if (!token) return;
    setLoadingUsers(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (role) params.set('role', role);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/admin/users${qs}`, {}, token);
      setUsersList(data?.users || []);
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Impossible de charger les comptes.' });
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    if (activeTab === 'overview') void loadOverview();
    if (activeTab === 'quotas') void loadQuotas();
    if (activeTab === 'settings') void loadAdminSettings();
    if (activeTab === 'resources') void loadResourcesAndBlocks();
    if (activeTab === 'users') void loadUsers();
  }, [activeTab, token]);

  if (user?.role !== 'PLATFORM_ADMIN') {
    return (
      <div className="p-6 bg-ecc-surface border border-ecc-border text-xs text-ecc-navy">
        Accès strictement réservé aux super-administrateurs CentraleTech (`PLATFORM_ADMIN`).
      </div>
    );
  }

  // --- Handlers: Quotas ---
  const handleResetStudentQuota = async (studentId: number, kind: 'biblio' | 'laundry') => {
    const key = `${kind}:${studentId}`;
    setBusyQuotaKey(key);
    setBanner(null);
    try {
      const endpoint = kind === 'biblio' ? `/biblio/quota-reset/${studentId}` : `/laundry/quota-reset/${studentId}`;
      const res = await apiRequest(endpoint, { method: 'POST' }, token);
      setBanner({ type: 'success', text: res.message });
      await loadQuotas();
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Échec de la réinitialisation du quota.' });
    } finally {
      setBusyQuotaKey(null);
    }
  };

  const handleConfirmGlobalReset = async () => {
    if (!confirmGlobalReset) return;
    setBusyQuotaKey('global');
    setBanner(null);
    try {
      const res = await apiRequest(
        '/admin/quotas/reset-all',
        { method: 'POST', body: JSON.stringify({ quotaType: confirmGlobalReset }) },
        token
      );
      setBanner({ type: 'success', text: res.message });
      setConfirmGlobalReset(null);
      await loadQuotas();
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Échec de la réinitialisation globale.' });
    } finally {
      setBusyQuotaKey(null);
    }
  };

  // --- Handlers: Settings ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setBanner(null);
    try {
      const parsedPriorityEmails = priorityEmailsText
        .split(/[\n,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      const payload: PlatformSettings = {
        ...formSettings,
        sports_priority_emails: parsedPriorityEmails,
      };

      const res = await apiRequest<{ message: string; settings: PlatformSettings }>(
        '/admin/settings',
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
        token
      );

      setFormSettings(res.settings);
      applySettings(res.settings);
      await refreshSettings();
      await refreshProfile();
      window.dispatchEvent(new Event('campus:refresh-settings'));
      setBanner({ type: 'success', text: res.message });
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Erreur lors de la sauvegarde des paramètres.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const updateStudentShuttleRow = (idx: number, field: keyof StudentShuttleRow, value: string | number) => {
    setFormSettings((prev) => ({
      ...prev,
      shuttle_student_rows: prev.shuttle_student_rows.map((row, i) =>
        i === idx ? { ...row, [field]: value } : row
      ),
    }));
  };

  const addStudentShuttleRow = () => {
    setFormSettings((prev) => ({
      ...prev,
      shuttle_student_rows: [
        ...prev.shuttle_student_rows,
        {
          days: 'Lundi–Vendredi',
          service: 'Navette Étudiant',
          seats: 17,
          departure: 'Campus Bouskoura',
          arrival: 'Technopark',
          depTime: '18h00',
          arrTime: '18h20',
        },
      ],
    }));
  };

  const removeStudentShuttleRow = (idx: number) => {
    setFormSettings((prev) => ({
      ...prev,
      shuttle_student_rows: prev.shuttle_student_rows.filter((_, i) => i !== idx),
    }));
  };

  const updateStagiairesShuttleRow = (idx: number, patch: Partial<StagiairesShuttleRow>) => {
    setFormSettings((prev) => ({
      ...prev,
      shuttle_stagiaires_rows: prev.shuttle_stagiaires_rows.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    }));
  };

  // --- Handlers: Resources & Blocked Slots ---
  const handleToggleResourceStatus = async (resItem: any) => {
    const nextStatus = resItem.status === 'AVAILABLE' ? 'MAINTENANCE' : 'AVAILABLE';
    setBanner(null);
    try {
      const res = await apiRequest(
        `/admin/resources/${resItem.id}`,
        { method: 'PUT', body: JSON.stringify({ status: nextStatus }) },
        token
      );
      setResourcesList((prev) => prev.map((r) => (r.id === resItem.id ? res.resource : r)));
      setBanner({
        type: 'success',
        text: `${resItem.name} (${resItem.code}) est maintenant ${nextStatus === 'AVAILABLE' ? 'Disponible' : 'En maintenance'}.`,
      });
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Impossible de modifier le statut.' });
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const res = await apiRequest(
        '/admin/resources',
        { method: 'POST', body: JSON.stringify(newResource) },
        token
      );
      setResourcesList((prev) => [...prev, res.resource]);
      setNewResourceModal(false);
      setNewResource({ name: '', code: '', type: 'ROOM', capacity: 30, location: '', equipment: '' });
      setBanner({ type: 'success', text: res.message });
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Erreur lors de la création de la ressource.' });
    }
  };

  const handleCreateBlockedSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const res = await apiRequest(
        '/admin/blocked-slots',
        { method: 'POST', body: JSON.stringify(blockForm) },
        token
      );
      setBlockedSlots((prev) => [res.blockedSlot, ...prev]);
      setBanner({ type: 'success', text: res.message });
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Impossible de bloquer ce créneau.' });
    }
  };

  const handleDeleteBlockedSlot = async (slotId: number) => {
    setBanner(null);
    try {
      const res = await apiRequest(`/admin/blocked-slots/${slotId}`, { method: 'DELETE' }, token);
      setBlockedSlots((prev) => prev.filter((b) => b.id !== slotId));
      setBanner({ type: 'success', text: res.message });
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Erreur lors du déblocage.' });
    }
  };

  // --- Handlers: Users & Roles ---
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const res = await apiRequest(
        '/admin/users',
        { method: 'POST', body: JSON.stringify(newUserForm) },
        token
      );
      setNewUserModal(false);
      setNewUserForm({
        email: '',
        firstName: '',
        lastName: '',
        role: 'CLUB_LEAD',
        password: '',
        studentId: '',
        roomNumber: '',
        currentPassword: '',
      });
      setBanner({ type: 'success', text: res.message });
      await loadUsers();
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Erreur lors de la création du compte.' });
    }
  };

  const handleConfirmUserAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleConfirmModal) return;
    const { mode, targetUser, nextRole, currentPassword } = roleConfirmModal;

    try {
      if (mode === 'ROLE' && nextRole) {
        const res = await apiRequest(
          `/admin/users/${targetUser.id}/role`,
          {
            method: 'PUT',
            body: JSON.stringify({ role: nextRole, currentPassword }),
          },
          token
        );
        setRoleConfirmModal(null);
        if (res.selfDemoted) {
          await refreshProfile();
          navigate('/', { replace: true });
          return;
        }
        setBanner({ type: 'success', text: res.message });
        await loadUsers();
      } else if (mode === 'DELETE') {
        const res = await apiRequest(
          `/admin/users/${targetUser.id}`,
          {
            method: 'DELETE',
            body: JSON.stringify({ currentPassword }),
          },
          token
        );
        setRoleConfirmModal(null);
        if (res.selfDeleted) {
          await refreshProfile();
          navigate('/', { replace: true });
          return;
        }
        setBanner({ type: 'success', text: res.message });
        await loadUsers();
      }
    } catch (err: any) {
      setRoleConfirmModal((prev) =>
        prev ? { ...prev, error: err.message || 'Action refusée.' } : null
      );
    }
  };

  // --- Handlers: Queue Maintenance ---
  const handleQueueAction = async (kind: 'retry' | 'flush') => {
    setBanner(null);
    try {
      const endpoint = kind === 'retry' ? '/admin/queue/retry-failed' : '/admin/queue/flush-failed';
      const res = await apiRequest(endpoint, { method: 'POST' }, token);
      setBanner({ type: 'success', text: res.message });
      await loadOverview();
    } catch (e: any) {
      setBanner({ type: 'error', text: e.message || 'Opération sur la file refusée.' });
    }
  };

  const filteredResources = resourcesList.filter((r) =>
    resourceFilter === 'ALL' ? true : r.type === resourceFilter
  );

  return (
    <div className="space-y-6 text-xs">
      {/* Header */}
      <div className="bg-ecc-navy text-white p-5 sm:p-6 border border-ecc-navy flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-ecc-teal text-white shrink-0">
              <Shield className="w-5 h-5" />
            </span>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide">
                Console Super-Administration — CentraleTech
              </h1>
              <p className="text-white/75 text-xs mt-0.5">
                Statistiques globales, réinitialisation séparée des quotas Biblio &amp; Laverie, paramètres dynamiques, ressources et gouvernance des comptes.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 py-1.5 bg-[#072A32] border border-white/30 font-mono text-[11px] text-[#F4C430] font-semibold">
            {user.email}
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-ecc-surface p-2 border border-ecc-border">
        {[
          { id: 'overview' as const, label: 'Statistiques & Système', icon: BarChart3 },
          { id: 'quotas' as const, label: 'Quotas Biblio & Laverie', icon: RotateCcw },
          { id: 'settings' as const, label: 'Paramètres Globaux', icon: Settings },
          { id: 'resources' as const, label: 'Ressources & Fermetures', icon: Wrench },
          { id: 'users' as const, label: 'Comptes & Rôles', icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 font-medium inline-flex items-center gap-1.5 border ${
                selected
                  ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                  : 'bg-ecc-canvas text-ecc-navy border-ecc-border hover:border-ecc-navy'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`px-4 py-3 font-medium flex items-center justify-between gap-2 border ${
            banner.type === 'success'
              ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
              : 'bg-ecc-danger-tint text-ecc-danger border-ecc-danger-border'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="font-bold px-1">
            ✕
          </button>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 1: OVERVIEW & STATISTICS                                     */}
      {/* ================================================================ */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="px-3.5 py-1.5 bg-ecc-surface border border-ecc-border hover:border-ecc-navy text-ecc-navy font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
              <span>Actualiser les indicateurs</span>
            </button>
          </div>

          {!overview ? (
            <div className="py-12 text-center font-mono text-ecc-muted bg-ecc-surface border border-ecc-border">
              Chargement des statistiques de la plateforme…
            </div>
          ) : (
            <>
              {/* KPI Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-ecc-surface p-4 border border-ecc-border space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ecc-muted">
                    Comptes Vérifiés
                  </span>
                  <div className="font-display text-2xl font-extrabold text-ecc-navy font-mono">
                    {overview.users.verified}
                    <span className="text-xs font-normal text-ecc-muted"> / {overview.users.total}</span>
                  </div>
                  <p className="text-[11px] text-ecc-muted">
                    {overview.users.unverified} en attente d’activation e-mail
                  </p>
                </div>

                <div className="bg-ecc-surface p-4 border border-ecc-border space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ecc-muted">
                    Réservations Actives
                  </span>
                  <div className="font-display text-2xl font-extrabold text-ecc-teal-dark font-mono">
                    {overview.reservations.thisWeek}
                    <span className="text-xs font-normal text-ecc-muted"> cette semaine</span>
                  </div>
                  <p className="text-[11px] text-ecc-muted">
                    Aujourd’hui : <strong>{overview.reservations.today}</strong> • 30j :{' '}
                    <strong>{overview.reservations.last30Days}</strong>
                  </p>
                </div>

                <div className="bg-ecc-surface p-4 border border-ecc-border space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ecc-muted">
                    Arbitrages en Attente
                  </span>
                  <div className="font-display text-2xl font-extrabold text-ecc-amber font-mono">
                    {overview.reservations.pendingApprovals}
                  </div>
                  <p className="text-[11px] text-ecc-muted">
                    Demandes Salles &amp; Musique à traiter
                  </p>
                </div>

                <div className="bg-ecc-surface p-4 border border-ecc-border space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ecc-muted">
                    Catalogue &amp; Contenus
                  </span>
                  <div className="font-display text-2xl font-extrabold text-ecc-navy font-mono">
                    {overview.content.totalResources - overview.content.maintenanceResources}
                    <span className="text-xs font-normal text-ecc-muted"> / {overview.content.totalResources} actifs</span>
                  </div>
                  <p className="text-[11px] text-ecc-muted">
                    {overview.content.publishedEdts}/7 EDT • {overview.content.activeAnnouncements} affiche(s)
                  </p>
                </div>
              </div>

              {/* Breakdown Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
                  <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-ecc-teal-dark" />
                    <span>Réservations par service (30 derniers jours)</span>
                  </h2>
                  <div className="space-y-3">
                    {Object.entries(overview.reservations.byType as Record<string, number>).map(([type, count]) => {
                      const maxVal = Math.max(1, ...Object.values(overview.reservations.byType as Record<string, number>));
                      const pct = Math.round((count / maxVal) * 100);
                      return (
                        <div key={type} className="space-y-1">
                          <div className="flex justify-between font-medium">
                            <span>{RESOURCE_TYPE_LABELS[type] || type}</span>
                            <span className="font-mono font-bold text-ecc-navy">{count}</span>
                          </div>
                          <div className="h-2 bg-ecc-canvas border border-ecc-border overflow-hidden">
                            <div className="h-full bg-ecc-teal" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
                  <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5">
                    Top 10 des espaces les plus sollicités (30j)
                  </h2>
                  {overview.reservations.topResources.length === 0 ? (
                    <p className="text-ecc-muted py-6 text-center">Aucune réservation sur les 30 derniers jours.</p>
                  ) : (
                    <div className="divide-y divide-ecc-border">
                      {overview.reservations.topResources.map((item: any) => (
                        <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-ecc-navy">{item.name}</span>
                            <span className="ml-2 text-[10px] font-mono text-ecc-muted">
                              {item.code} • {RESOURCE_TYPE_LABELS[item.type] || item.type}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 bg-ecc-teal-tint text-ecc-teal-dark border border-ecc-teal-border font-mono font-bold">
                            {item.count} rés.
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Roles & System Health */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-ecc-surface p-5 border border-ecc-border space-y-3">
                  <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5">
                    Répartition des comptes par rôle
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {Object.entries(overview.users.byRole as Record<string, number>).map(([role, count]) => (
                      <div key={role} className="p-2.5 bg-ecc-canvas border border-ecc-border">
                        <div className="text-[10px] font-mono text-ecc-muted truncate">{role}</div>
                        <div className="font-display text-base font-bold text-ecc-navy font-mono mt-0.5">{count}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-ecc-surface p-5 border border-ecc-border space-y-3">
                  <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5">
                    État Opérationnel &amp; File d’E-mails
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                    <div className="p-2.5 bg-ecc-canvas border border-ecc-border">
                      <span className="text-ecc-muted block">Moteur Base de données</span>
                      <strong className="text-ecc-navy uppercase">{overview.system.dbDriver}</strong>
                    </div>
                    <div className="p-2.5 bg-ecc-canvas border border-ecc-border">
                      <span className="text-ecc-muted block">Mode E-mail (.env)</span>
                      <strong className={overview.system.emailDeliveryMode === 'live' ? 'text-ecc-teal-dark' : 'text-ecc-amber'}>
                        {overview.system.emailDeliveryMode.toUpperCase()}
                      </strong>
                    </div>
                    <div className="p-2.5 bg-ecc-canvas border border-ecc-border">
                      <span className="text-ecc-muted block">Tâches SMTP en file</span>
                      <strong className="text-ecc-navy">{overview.system.pendingJobs}</strong>
                    </div>
                    <div className="p-2.5 bg-ecc-canvas border border-ecc-border">
                      <span className="text-ecc-muted block">Tâches en échec</span>
                      <strong className={overview.system.failedJobs > 0 ? 'text-ecc-danger' : 'text-ecc-teal-dark'}>
                        {overview.system.failedJobs}
                      </strong>
                    </div>
                  </div>
                  {overview.system.failedJobs > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => void handleQueueAction('retry')}
                        className="px-3 py-1.5 bg-ecc-navy hover:bg-ecc-teal text-white font-medium"
                      >
                        Relancer les e-mails en échec
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQueueAction('flush')}
                        className="px-3 py-1.5 bg-ecc-surface border border-ecc-danger-border text-ecc-danger hover:bg-ecc-danger-tint font-medium"
                      >
                        Purger le journal d’échecs
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Activity */}
              <div className="bg-ecc-surface border border-ecc-border overflow-x-auto">
                <div className="px-5 py-3.5 bg-ecc-canvas border-b border-ecc-border font-display font-bold text-sm text-ecc-navy">
                  Dernières réservations enregistrées
                </div>
                {overview.reservations.recent.length === 0 ? (
                  <div className="p-8 text-center text-ecc-muted">Aucune activité récente.</div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-ecc-navy text-white text-[10px] uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-2.5">Espace</th>
                        <th className="px-4 py-2.5">Demandeur</th>
                        <th className="px-4 py-2.5">Créneau</th>
                        <th className="px-4 py-2.5">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ecc-border">
                      {overview.reservations.recent.map((r: any) => (
                        <tr key={r.id} className="hover:bg-ecc-canvas/60">
                          <td className="px-4 py-2.5 font-semibold text-ecc-navy">
                            {r.resourceName}{' '}
                            <span className="text-[10px] font-mono text-ecc-muted">({r.resourceType})</span>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ecc-navy">{r.requesterName}</div>
                            <div className="text-[10px] text-ecc-muted">{r.requesterEmail}</div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px]">
                            {r.startTime ? new Date(r.startTime).toLocaleString('fr-FR', { timeZone: 'Africa/Casablanca', dateStyle: 'short', timeStyle: 'short' }) : ''}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[10px] font-semibold">{r.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: SEPARATE BIBLIO & LAUNDRY QUOTA RESETS                    */}
      {/* ================================================================ */}
      {activeTab === 'quotas' && (
        <div className="space-y-6">
          <div className="bg-ecc-surface p-5 border border-ecc-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display font-bold text-sm text-ecc-navy">
                Gestion Séparée des Quotas Hebdomadaires (BiblioBox &amp; Laverie)
              </h2>
              <p className="text-ecc-muted">
                Plafonds actifs : <strong>{quotaData.limits.biblioSessions} réservations/semaine</strong> en BiblioBox et{' '}
                <strong>{quotaData.limits.laundryHours}h/semaine</strong> en Laverie. Chaque bouton réinitialise uniquement le module choisi.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmGlobalReset('BIBLIO_SESSIONS')}
                className="px-3.5 py-2 bg-ecc-amber-tint hover:bg-ecc-amber hover:text-white text-ecc-amber border border-ecc-amber-border font-semibold inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Réinitialiser Biblio (Tous)</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmGlobalReset('LAUNDRY_HOURS')}
                className="px-3.5 py-2 bg-ecc-teal-tint hover:bg-ecc-teal hover:text-white text-ecc-teal-dark border border-ecc-teal-border font-semibold inline-flex items-center gap-1.5"
              >
                <Shirt className="w-3.5 h-3.5" />
                <span>Réinitialiser Laverie (Tous)</span>
              </button>
            </div>
          </div>

          {/* Search bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadQuotas(quotaSearch);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ecc-muted absolute left-3 top-2.5" />
              <input
                type="text"
                value={quotaSearch}
                onChange={(e) => setQuotaSearch(e.target.value)}
                placeholder="Filtrer un élève par nom, prénom, e-mail ou matricule…"
                aria-label="Filtrer un élève pour les quotas"
                className="w-full pl-9 pr-3 py-2 bg-ecc-surface border border-ecc-border text-ecc-navy focus:outline-none focus:border-ecc-teal"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-ecc-navy hover:bg-ecc-teal text-white font-medium"
            >
              Rechercher
            </button>
          </form>

          {/* Student Quotas Table */}
          <div className="bg-ecc-surface border border-ecc-border overflow-x-auto">
            {loadingQuotas ? (
              <div className="p-10 text-center font-mono text-ecc-muted">Chargement des quotas étudiants…</div>
            ) : quotaData.students.length === 0 ? (
              <div className="p-10 text-center text-ecc-muted">Aucun compte étudiant vérifié trouvé.</div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead className="bg-ecc-navy text-white text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Étudiant</th>
                    <th className="px-4 py-3">BiblioBox (Semaine)</th>
                    <th className="px-4 py-3">Action Biblio</th>
                    <th className="px-4 py-3">Laverie (Semaine)</th>
                    <th className="px-4 py-3">Action Laverie</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ecc-border">
                  {quotaData.students.map((st) => (
                    <tr key={st.id} className="hover:bg-ecc-canvas/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ecc-navy">
                          {st.firstName} {st.lastName}
                        </div>
                        <div className="text-[11px] text-ecc-muted">{st.email}</div>
                        {(st.studentId || st.roomNumber) && (
                          <div className="text-[10px] font-mono text-ecc-muted">
                            {st.studentId || ''} {st.roomNumber ? `• Ch. ${st.roomNumber}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className="font-bold text-ecc-navy">{st.biblioUsed}</span> / {st.biblioLimit} rés.
                        <span className="block text-[10px] text-ecc-muted">
                          Reste : {st.biblioRemaining}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={busyQuotaKey === `biblio:${st.id}`}
                          aria-label={`Réinitialiser Biblio pour ${st.email}`}
                          onClick={() => void handleResetStudentQuota(st.id, 'biblio')}
                          className="px-3 py-1.5 bg-ecc-surface hover:bg-ecc-navy hover:text-white border border-ecc-border text-ecc-navy font-medium disabled:opacity-50"
                        >
                          Réinitialiser Biblio
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className="font-bold text-ecc-navy">{st.laundryUsed}h</span> / {st.laundryLimit}h
                        <span className="block text-[10px] text-ecc-muted">
                          Reste : {st.laundryRemaining}h
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={busyQuotaKey === `laundry:${st.id}`}
                          aria-label={`Réinitialiser Laverie pour ${st.email}`}
                          onClick={() => void handleResetStudentQuota(st.id, 'laundry')}
                          className="px-3 py-1.5 bg-ecc-surface hover:bg-ecc-teal hover:text-white border border-ecc-border text-ecc-navy font-medium disabled:opacity-50"
                        >
                          Réinitialiser Laverie
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Audit log of recent resets */}
          {quotaData.recentResets.length > 0 && (
            <div className="bg-ecc-surface border border-ecc-border overflow-x-auto">
              <div className="px-4 py-3 bg-ecc-canvas border-b border-ecc-border font-display font-bold text-ecc-navy">
                Journal récent des réinitialisations de quotas
              </div>
              <table className="w-full text-left border-collapse">
                <thead className="bg-ecc-canvas text-[10px] uppercase text-ecc-muted border-b border-ecc-border">
                  <tr>
                    <th className="px-4 py-2">Étudiant</th>
                    <th className="px-4 py-2">Module</th>
                    <th className="px-4 py-2">Effectué par</th>
                    <th className="px-4 py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ecc-border">
                  {quotaData.recentResets.map((qr: any) => (
                    <tr key={qr.id}>
                      <td className="px-4 py-2 font-medium text-ecc-navy">
                        {qr.studentName} <span className="text-ecc-muted">({qr.studentEmail})</span>
                      </td>
                      <td className="px-4 py-2 font-mono text-[11px]">
                        {qr.quotaType === 'BIBLIO_SESSIONS' ? 'BiblioBox' : 'Laverie'} (S{qr.weekNumber}/{qr.year})
                      </td>
                      <td className="px-4 py-2 text-ecc-muted">{qr.resetBy}</td>
                      <td className="px-4 py-2 font-mono text-[11px] text-ecc-muted">
                        {qr.resetAt ? new Date(qr.resetAt).toLocaleString('fr-FR', { timeZone: 'Africa/Casablanca' }) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: DYNAMIC PLATFORM SETTINGS                                 */}
      {/* ================================================================ */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* Quotas & Durations */}
          <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
            <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5">
              1. Quotas Hebdomadaires, Durées Maximales &amp; Effectifs Minimums
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cfg-biblio-limit" className="block font-semibold text-ecc-navy mb-1">
                  Quota BiblioBox (réservations / semaine)
                </label>
                <input
                  id="cfg-biblio-limit"
                  type="number"
                  min={1}
                  max={50}
                  value={formSettings.biblio_weekly_limit_sessions}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, biblio_weekly_limit_sessions: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-biblio-hours" className="block font-semibold text-ecc-navy mb-1">
                  Durée max par créneau BiblioBox (heures)
                </label>
                <input
                  id="cfg-biblio-hours"
                  type="number"
                  min={1}
                  max={12}
                  value={formSettings.biblio_max_session_hours}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, biblio_max_session_hours: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-biblio-co" className="block font-semibold text-ecc-navy mb-1">
                  Co-participants requis BiblioBox (hors demandeur)
                </label>
                <input
                  id="cfg-biblio-co"
                  type="number"
                  min={0}
                  max={10}
                  value={formSettings.biblio_min_co_participants}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, biblio_min_co_participants: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-laundry-limit" className="block font-semibold text-ecc-navy mb-1">
                  Quota Laverie (heures / semaine)
                </label>
                <input
                  id="cfg-laundry-limit"
                  type="number"
                  min={1}
                  max={40}
                  value={formSettings.laundry_weekly_limit_hours}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, laundry_weekly_limit_hours: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-laundry-max" className="block font-semibold text-ecc-navy mb-1">
                  Durée max par créneau Laverie (heures)
                </label>
                <input
                  id="cfg-laundry-max"
                  type="number"
                  min={1}
                  max={8}
                  value={formSettings.laundry_max_session_hours}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, laundry_max_session_hours: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-sport-co" className="block font-semibold text-ecc-navy mb-1">
                  Co-équipiers requis Session Sport Fermée
                </label>
                <input
                  id="cfg-sport-co"
                  type="number"
                  min={0}
                  max={20}
                  value={formSettings.sport_private_min_co_participants}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, sport_private_min_co_participants: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>
            </div>
          </div>

          {/* Room Routing & Music Room Rules */}
          <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
            <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5">
              2. Horaires d’Aiguillage Salles &amp; Règles Salle de Musique
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cfg-scol-start" className="block font-semibold text-ecc-navy mb-1">
                  Début plage Scolarité (Lun–Ven)
                </label>
                <input
                  id="cfg-scol-start"
                  type="time"
                  value={formSettings.room_scolarite_start}
                  onChange={(e) => setFormSettings((p) => ({ ...p, room_scolarite_start: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-scol-end" className="block font-semibold text-ecc-navy mb-1">
                  Fin plage Scolarité (Lun–Ven)
                </label>
                <input
                  id="cfg-scol-end"
                  type="time"
                  value={formSettings.room_scolarite_end}
                  onChange={(e) => setFormSettings((p) => ({ ...p, room_scolarite_end: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-music-advance" className="block font-semibold text-ecc-navy mb-1">
                  Préavis minimum Salle de Musique (heures)
                </label>
                <input
                  id="cfg-music-advance"
                  type="number"
                  min={0}
                  max={72}
                  value={formSettings.music_min_advance_hours}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, music_min_advance_hours: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-music-open" className="block font-semibold text-ecc-navy mb-1">
                  Ouverture Salle de Musique
                </label>
                <input
                  id="cfg-music-open"
                  type="time"
                  value={formSettings.music_open_hour}
                  onChange={(e) => setFormSettings((p) => ({ ...p, music_open_hour: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-music-close" className="block font-semibold text-ecc-navy mb-1">
                  Fermeture Salle de Musique (00:00 = minuit)
                </label>
                <input
                  id="cfg-music-close"
                  type="time"
                  value={formSettings.music_close_hour}
                  onChange={(e) => setFormSettings((p) => ({ ...p, music_close_hour: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div>
                <label htmlFor="cfg-music-daily" className="block font-semibold text-ecc-navy mb-1">
                  Max réservations Musique / jour / élève
                </label>
                <input
                  id="cfg-music-daily"
                  type="number"
                  min={1}
                  max={10}
                  value={formSettings.music_daily_limit_per_user}
                  onChange={(e) =>
                    setFormSettings((p) => ({ ...p, music_daily_limit_per_user: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>
            </div>
          </div>

          {/* Contacts, Priority Identities & Banner */}
          <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
            <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5">
              3. Responsables, Priorités Sportives, Support &amp; Bandeau Campus
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cfg-music-mgr" className="block font-semibold text-ecc-navy mb-1">
                  Nom affiché du responsable Salle de Musique
                </label>
                <input
                  id="cfg-music-mgr"
                  type="text"
                  value={formSettings.music_manager_name}
                  onChange={(e) => setFormSettings((p) => ({ ...p, music_manager_name: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface"
                />
              </div>

              <div>
                <label htmlFor="cfg-music-phone" className="block font-semibold text-ecc-navy mb-1">
                  WhatsApp / Téléphone remise clés Musique (optionnel)
                </label>
                <input
                  id="cfg-music-phone"
                  type="text"
                  placeholder="+212 6 ..."
                  value={formSettings.music_whatsapp_phone}
                  onChange={(e) => setFormSettings((p) => ({ ...p, music_whatsapp_phone: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="cfg-music-note" className="block font-semibold text-ecc-navy mb-1">
                  Consigne par défaut lors d’une validation Musique
                </label>
                <input
                  id="cfg-music-note"
                  type="text"
                  value={formSettings.music_default_pickup_note}
                  onChange={(e) => setFormSettings((p) => ({ ...p, music_default_pickup_note: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface"
                />
              </div>

              <div>
                <label htmlFor="cfg-sports-emails" className="block font-semibold text-ecc-navy mb-1">
                  Comptes prioritaires Sports (1 e-mail @centrale-casablanca.ma par ligne)
                </label>
                <textarea
                  id="cfg-sports-emails"
                  rows={3}
                  value={priorityEmailsText}
                  onChange={(e) => setPriorityEmailsText(e.target.value)}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="cfg-support-email" className="block font-semibold text-ecc-navy mb-1">
                    E-mail support (Pied de page)
                  </label>
                  <input
                    id="cfg-support-email"
                    type="email"
                    value={formSettings.support_email}
                    onChange={(e) => setFormSettings((p) => ({ ...p, support_email: e.target.value }))}
                    className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="cfg-edunao" className="block font-semibold text-ecc-navy mb-1">
                      Lien Edunao (HTTPS)
                    </label>
                    <input
                      id="cfg-edunao"
                      type="url"
                      value={formSettings.edunao_url}
                      onChange={(e) => setFormSettings((p) => ({ ...p, edunao_url: e.target.value }))}
                      className="w-full px-2.5 py-2 border border-ecc-border bg-ecc-surface font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-proes" className="block font-semibold text-ecc-navy mb-1">
                      Lien ProES (HTTPS)
                    </label>
                    <input
                      id="cfg-proes"
                      type="url"
                      value={formSettings.proes_url}
                      onChange={(e) => setFormSettings((p) => ({ ...p, proes_url: e.target.value }))}
                      className="w-full px-2.5 py-2 border border-ecc-border bg-ecc-surface font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2 p-3.5 bg-ecc-canvas border border-ecc-border space-y-2.5">
                <label className="inline-flex items-center gap-2 font-semibold text-ecc-navy cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formSettings.campus_banner_enabled}
                    onChange={(e) => setFormSettings((p) => ({ ...p, campus_banner_enabled: e.target.checked }))}
                    className="accent-ecc-teal"
                  />
                  <span>Afficher un bandeau d’information global en haut du portail</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex : Maintenance électrique du bâtiment B samedi de 14h à 17h."
                  value={formSettings.campus_banner_message}
                  onChange={(e) => setFormSettings((p) => ({ ...p, campus_banner_message: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface"
                />
              </div>
            </div>
          </div>

          {/* Shuttles Editor */}
          <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
            <div className="flex items-center justify-between border-b border-ecc-border pb-2.5">
              <h2 className="font-display font-bold text-sm text-ecc-navy">
                4. Horaires des Navettes Campus (Étudiants &amp; Stagiaires)
              </h2>
              <button
                type="button"
                onClick={addStudentShuttleRow}
                className="px-3 py-1 bg-ecc-canvas hover:border-ecc-navy border border-ecc-border text-ecc-navy font-medium inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter un trajet étudiant
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left min-w-[700px]">
                <thead className="bg-ecc-canvas text-[10px] uppercase text-ecc-muted border-b border-ecc-border">
                  <tr>
                    <th className="p-2">Jours</th>
                    <th className="p-2">Places</th>
                    <th className="p-2">Départ</th>
                    <th className="p-2">Arrivée</th>
                    <th className="p-2">Heure D.</th>
                    <th className="p-2">Heure A.</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ecc-border">
                  {formSettings.shuttle_student_rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.days}
                          onChange={(e) => updateStudentShuttleRow(idx, 'days', e.target.value)}
                          className="w-full px-2 py-1 border border-ecc-border"
                        />
                      </td>
                      <td className="p-1.5 w-20">
                        <input
                          type="number"
                          value={row.seats}
                          onChange={(e) => updateStudentShuttleRow(idx, 'seats', Number(e.target.value))}
                          className="w-full px-2 py-1 border border-ecc-border font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.departure}
                          onChange={(e) => updateStudentShuttleRow(idx, 'departure', e.target.value)}
                          className="w-full px-2 py-1 border border-ecc-border"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.arrival}
                          onChange={(e) => updateStudentShuttleRow(idx, 'arrival', e.target.value)}
                          className="w-full px-2 py-1 border border-ecc-border"
                        />
                      </td>
                      <td className="p-1.5 w-24">
                        <input
                          type="text"
                          value={row.depTime}
                          onChange={(e) => updateStudentShuttleRow(idx, 'depTime', e.target.value)}
                          className="w-full px-2 py-1 border border-ecc-border font-mono"
                        />
                      </td>
                      <td className="p-1.5 w-24">
                        <input
                          type="text"
                          value={row.arrTime}
                          onChange={(e) => updateStudentShuttleRow(idx, 'arrTime', e.target.value)}
                          className="w-full px-2 py-1 border border-ecc-border font-mono"
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => removeStudentShuttleRow(idx)}
                          className="text-ecc-danger hover:opacity-75 p-1"
                          title="Supprimer la ligne"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2 space-y-2">
              <div className="font-semibold text-ecc-navy">Navette Stagiaires (arrêts séparés par des virgules) :</div>
              {formSettings.shuttle_stagiaires_rows.map((trip, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-ecc-canvas p-2.5 border border-ecc-border">
                  <input
                    type="text"
                    value={trip.departure}
                    onChange={(e) => updateStagiairesShuttleRow(idx, { departure: e.target.value })}
                    placeholder="Départ"
                    className="px-2 py-1.5 border border-ecc-border bg-ecc-surface"
                  />
                  <input
                    type="text"
                    value={trip.time}
                    onChange={(e) => updateStagiairesShuttleRow(idx, { time: e.target.value })}
                    placeholder="Heure"
                    className="px-2 py-1.5 border border-ecc-border bg-ecc-surface font-mono"
                  />
                  <input
                    type="text"
                    value={trip.stops.join(', ')}
                    onChange={(e) =>
                      updateStagiairesShuttleRow(idx, {
                        stops: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    placeholder="Arrêts séparés par virgule"
                    className="sm:col-span-2 px-2 py-1.5 border border-ecc-border bg-ecc-surface"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 bg-ecc-teal hover:bg-ecc-teal-dark text-white font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Enregistrement…' : 'Enregistrer les paramètres globaux'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ================================================================ */}
      {/* TAB 4: RESOURCES & BLOCKED SLOTS                                 */}
      {/* ================================================================ */}
      {activeTab === 'resources' && (
        <div className="space-y-6">
          {/* Resource Catalogue */}
          <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ecc-border pb-3">
              <div>
                <h2 className="font-display font-bold text-sm text-ecc-navy">
                  Catalogue des Espaces &amp; Machines ({resourcesList.length})
                </h2>
                <p className="text-ecc-muted">
                  Basculez une machine en panne ou une salle fermée en mode « Maintenance » pour bloquer immédiatement toute nouvelle réservation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewResourceModal(true)}
                className="px-3.5 py-2 bg-ecc-navy hover:bg-ecc-teal text-white font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter une ressource</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'ROOM', 'BOX', 'LAUNDRY', 'SPORT', 'MUSIC'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setResourceFilter(type)}
                  className={`px-3 py-1 border font-medium ${
                    resourceFilter === type
                      ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                      : 'bg-ecc-canvas text-ecc-navy border-ecc-border'
                  }`}
                >
                  {type === 'ALL' ? 'Tous' : RESOURCE_TYPE_LABELS[type]}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto border border-ecc-border">
              {loadingResources ? (
                <div className="p-8 text-center font-mono text-ecc-muted">Chargement…</div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead className="bg-ecc-navy text-white text-[10px] uppercase tracking-wider sticky top-0">
                    <tr>
                      <th className="px-3.5 py-2.5">Code</th>
                      <th className="px-3.5 py-2.5">Nom</th>
                      <th className="px-3.5 py-2.5">Catégorie</th>
                      <th className="px-3.5 py-2.5">Capacité</th>
                      <th className="px-3.5 py-2.5">Statut</th>
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ecc-border">
                    {filteredResources.map((r) => (
                      <tr key={r.id} className="hover:bg-ecc-canvas/60">
                        <td className="px-3.5 py-2 font-mono font-bold text-ecc-navy">{r.code}</td>
                        <td className="px-3.5 py-2 font-medium text-ecc-navy">
                          {r.name}
                          {r.location && <span className="block text-[10px] text-ecc-muted">{r.location}</span>}
                        </td>
                        <td className="px-3.5 py-2 text-ecc-muted">{RESOURCE_TYPE_LABELS[r.type] || r.type}</td>
                        <td className="px-3.5 py-2 font-mono">{r.capacity}</td>
                        <td className="px-3.5 py-2">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold border ${
                              r.status === 'AVAILABLE'
                                ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                                : 'bg-ecc-danger-tint text-ecc-danger border-ecc-danger-border'
                            }`}
                          >
                            {r.status === 'AVAILABLE' ? 'Disponible' : 'En maintenance'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => void handleToggleResourceStatus(r)}
                            className="px-3 py-1 bg-ecc-surface hover:border-ecc-navy border border-ecc-border text-ecc-navy font-medium"
                          >
                            {r.status === 'AVAILABLE' ? 'Mettre en maintenance' : 'Rétablir disponible'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Blocked Slots */}
          <div className="bg-ecc-surface p-5 border border-ecc-border space-y-4">
            <h2 className="font-display font-bold text-sm text-ecc-navy border-b border-ecc-border pb-2.5 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-ecc-teal-dark" />
              <span>Créneaux Bloqués Officiels (Examens, Cours exceptionnels, Travaux)</span>
            </h2>

            <form onSubmit={handleCreateBlockedSlot} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end bg-ecc-canvas p-3.5 border border-ecc-border">
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">Ressource</label>
                <select
                  value={blockForm.resourceId}
                  onChange={(e) => setBlockForm((p) => ({ ...p, resourceId: Number(e.target.value) }))}
                  className="w-full px-2.5 py-2 border border-ecc-border bg-ecc-surface"
                >
                  {resourcesList.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">Motif du blocage</label>
                <input
                  type="text"
                  required
                  value={blockForm.title}
                  onChange={(e) => setBlockForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-2.5 py-2 border border-ecc-border bg-ecc-surface"
                />
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={blockForm.date}
                  onChange={(e) => setBlockForm((p) => ({ ...p, date: e.target.value }))}
                  className="w-full px-2.5 py-2 border border-ecc-border bg-ecc-surface font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Début</label>
                  <input
                    type="time"
                    required
                    value={blockForm.startTime}
                    onChange={(e) => setBlockForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="w-full px-2 py-2 border border-ecc-border bg-ecc-surface font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Fin</label>
                  <input
                    type="time"
                    required
                    value={blockForm.endTime}
                    onChange={(e) => setBlockForm((p) => ({ ...p, endTime: e.target.value }))}
                    className="w-full px-2 py-2 border border-ecc-border bg-ecc-surface font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-ecc-navy hover:bg-ecc-teal text-white font-medium"
              >
                Bloquer le créneau
              </button>
            </form>

            {blockedSlots.length === 0 ? (
              <p className="text-ecc-muted py-4 text-center">Aucun créneau bloqué enregistré.</p>
            ) : (
              <div className="divide-y divide-ecc-border border border-ecc-border">
                {blockedSlots.map((slot) => (
                  <div key={slot.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-ecc-navy">{slot.resourceName}</strong>{' '}
                      <span className="text-ecc-muted">• {slot.title}</span>
                      <div className="font-mono text-[11px] text-ecc-muted mt-0.5">
                        {new Date(slot.startTime).toLocaleString('fr-FR', { timeZone: 'Africa/Casablanca', dateStyle: 'short', timeStyle: 'short' })} →{' '}
                        {new Date(slot.endTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBlockedSlot(slot.id)}
                      className="px-3 py-1 border border-ecc-danger-border text-ecc-danger hover:bg-ecc-danger-tint font-medium"
                    >
                      Débloquer
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 5: USERS & FLAT SUPERADMIN GOVERNANCE                        */}
      {/* ================================================================ */}
      {activeTab === 'users' && (
        <div className="space-y-5">
          <div className="bg-ecc-amber-tint/70 border border-ecc-amber-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-display font-bold text-ecc-navy flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-ecc-amber" />
                <span>Gouvernance Super-Administration CentraleTech</span>
              </div>
              <p className="text-[11px] text-ecc-navy-soft leading-relaxed">
                Le compte <strong className="font-mono">centraletech@centrale-casablanca.ma</strong> est le super-administrateur permanent du portail et ne peut jamais être retiré. Tous les comptes <strong className="font-mono">PLATFORM_ADMIN</strong> partagent des droits égaux sans hiérarchie : ils peuvent promouvoir d’autres comptes, retirer un autre <strong className="font-mono">PLATFORM_ADMIN</strong>, ou se retirer eux-mêmes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNewUserModal(true)}
              className="px-4 py-2 bg-ecc-navy hover:bg-ecc-teal text-white font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Créer un compte vérifié</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadUsers(userSearch, userRoleFilter);
            }}
            className="flex flex-wrap gap-2"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-ecc-muted absolute left-3 top-2.5" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Rechercher par nom ou e-mail…"
                className="w-full pl-9 pr-3 py-2 bg-ecc-surface border border-ecc-border text-ecc-navy"
              />
            </div>
            <select
              value={userRoleFilter}
              onChange={(e) => {
                setUserRoleFilter(e.target.value);
                void loadUsers(userSearch, e.target.value);
              }}
              className="px-3 py-2 bg-ecc-surface border border-ecc-border text-ecc-navy"
            >
              <option value="">Tous les rôles</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <button type="submit" className="px-4 py-2 bg-ecc-navy hover:bg-ecc-teal text-white font-medium">
              Filtrer
            </button>
          </form>

          <div className="bg-ecc-surface border border-ecc-border overflow-x-auto">
            {loadingUsers ? (
              <div className="p-10 text-center font-mono text-ecc-muted">Chargement des comptes…</div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead className="bg-ecc-navy text-white text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Utilisateur</th>
                    <th className="px-4 py-3">Statut</th>
                    <th className="px-4 py-3">Rôle attribué</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ecc-border">
                  {usersList.map((u) => (
                    <tr key={u.id} className="hover:bg-ecc-canvas/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ecc-navy flex items-center gap-2">
                          <span>
                            {u.firstName} {u.lastName}
                          </span>
                          {u.id === user.id && (
                            <span className="px-1.5 py-0.5 bg-ecc-teal-tint text-ecc-teal-dark border border-ecc-teal-border text-[10px] font-mono">
                              Vous
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-ecc-muted">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold border ${
                            u.isVerified
                              ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                              : 'bg-ecc-amber-tint text-ecc-amber border-ecc-amber-border'
                          }`}
                        >
                          {u.isVerified ? 'Vérifié' : 'Non activé'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {u.isProtectedSuperAdmin ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-ecc-navy text-[#F4C430] font-mono text-[11px] font-bold">
                            <Lock className="w-3 h-3" />
                            PLATFORM_ADMIN (Permanent)
                          </span>
                        ) : (
                          <select
                            aria-label={`Rôle de ${u.email}`}
                            value={u.role}
                            onChange={(e) =>
                              setRoleConfirmModal({
                                mode: 'ROLE',
                                targetUser: u,
                                nextRole: e.target.value as Role,
                                currentPassword: '',
                              })
                            }
                            className="px-2.5 py-1.5 border border-ecc-border bg-ecc-surface text-ecc-navy font-medium"
                          >
                            {ROLE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!u.isProtectedSuperAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              setRoleConfirmModal({
                                mode: 'DELETE',
                                targetUser: u,
                                currentPassword: '',
                              })
                            }
                            className="px-3 py-1 border border-ecc-danger-border text-ecc-danger hover:bg-ecc-danger-tint font-medium"
                          >
                            Supprimer
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODALS                                                           */}
      {/* ================================================================ */}
      {confirmGlobalReset && (
        <div className="fixed inset-0 z-50 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ecc-surface border border-ecc-border max-w-md w-full p-5 space-y-4">
            <h3 className="font-display font-bold text-sm text-ecc-navy">
              Confirmer la réinitialisation globale ({confirmGlobalReset === 'BIBLIO_SESSIONS' ? 'BiblioBox' : 'Laverie'})
            </h3>
            <p className="text-ecc-navy-soft leading-relaxed">
              Cette action remet à zéro le compteur hebdomadaire{' '}
              <strong>{confirmGlobalReset === 'BIBLIO_SESSIONS' ? 'BiblioBox' : 'Laverie'}</strong> de tous les étudiants vérifiés (l’autre module reste inchangé).
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
              <button
                type="button"
                onClick={() => setConfirmGlobalReset(null)}
                className="px-4 py-1.5 border border-ecc-border text-ecc-navy"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busyQuotaKey === 'global'}
                onClick={() => void handleConfirmGlobalReset()}
                className="px-4 py-1.5 bg-ecc-teal hover:bg-ecc-teal-dark text-white font-semibold"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {newResourceModal && (
        <div className="fixed inset-0 z-50 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ecc-surface border border-ecc-border max-w-md w-full overflow-hidden">
            <div className="bg-ecc-navy text-white px-5 py-3.5 flex justify-between items-center">
              <span className="font-display font-bold text-sm">Nouvelle ressource campus</span>
              <button type="button" onClick={() => setNewResourceModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateResource} className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">Nom *</label>
                <input
                  type="text"
                  required
                  value={newResource.name}
                  onChange={(e) => setNewResource((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Salle G201"
                  className="w-full px-3 py-2 border border-ecc-border"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Code unique *</label>
                  <input
                    type="text"
                    required
                    value={newResource.code}
                    onChange={(e) => setNewResource((p) => ({ ...p, code: e.target.value }))}
                    placeholder="G201"
                    className="w-full px-3 py-2 border border-ecc-border font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Type *</label>
                  <select
                    value={newResource.type}
                    onChange={(e) => setNewResource((p) => ({ ...p, type: e.target.value }))}
                    className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface"
                  >
                    {Object.entries(RESOURCE_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Capacité *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newResource.capacity}
                    onChange={(e) => setNewResource((p) => ({ ...p, capacity: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-ecc-border font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Localisation</label>
                  <input
                    type="text"
                    value={newResource.location}
                    onChange={(e) => setNewResource((p) => ({ ...p, location: e.target.value }))}
                    placeholder="Bâtiment G"
                    className="w-full px-3 py-2 border border-ecc-border"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">Équipements</label>
                <input
                  type="text"
                  value={newResource.equipment}
                  onChange={(e) => setNewResource((p) => ({ ...p, equipment: e.target.value }))}
                  placeholder="Vidéoprojecteur, tableau blanc"
                  className="w-full px-3 py-2 border border-ecc-border"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setNewResourceModal(false)}
                  className="px-4 py-1.5 border border-ecc-border text-ecc-navy"
                >
                  Annuler
                </button>
                <button type="submit" className="px-4 py-1.5 bg-ecc-teal text-white font-semibold">
                  Ajouter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {newUserModal && (
        <div className="fixed inset-0 z-50 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ecc-surface border border-ecc-border max-w-md w-full overflow-hidden">
            <div className="bg-ecc-navy text-white px-5 py-3.5 flex justify-between items-center">
              <span className="font-display font-bold text-sm">Créer un compte institutionnel vérifié</span>
              <button type="button" onClick={() => setNewUserModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Prénom *</label>
                  <input
                    type="text"
                    required
                    value={newUserForm.firstName}
                    onChange={(e) => setNewUserForm((p) => ({ ...p, firstName: e.target.value }))}
                    className="w-full px-3 py-2 border border-ecc-border"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1">Nom *</label>
                  <input
                    type="text"
                    required
                    value={newUserForm.lastName}
                    onChange={(e) => setNewUserForm((p) => ({ ...p, lastName: e.target.value }))}
                    className="w-full px-3 py-2 border border-ecc-border"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">E-mail @centrale-casablanca.ma *</label>
                <input
                  type="email"
                  required
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="nom.prenom@centrale-casablanca.ma"
                  className="w-full px-3 py-2 border border-ecc-border font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">Rôle *</label>
                <select
                  value={newUserForm.role}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, role: e.target.value as Role }))}
                  className="w-full px-3 py-2 border border-ecc-border bg-ecc-surface"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1">Mot de passe initial (min 12 car.) *</label>
                <input
                  type="password"
                  required
                  minLength={12}
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, password: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border"
                />
              </div>
              <div className="pt-2 border-t border-ecc-border">
                <label className="block font-semibold text-ecc-navy mb-1">
                  Votre mot de passe administrateur actuel (confirmation) *
                </label>
                <input
                  type="password"
                  required
                  value={newUserForm.currentPassword}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  className="w-full px-3 py-2 border border-ecc-border"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setNewUserModal(false)}
                  className="px-4 py-1.5 border border-ecc-border text-ecc-navy"
                >
                  Annuler
                </button>
                <button type="submit" className="px-4 py-1.5 bg-ecc-teal text-white font-semibold">
                  Créer le compte
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {roleConfirmModal && (
        <div className="fixed inset-0 z-50 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ecc-surface border border-ecc-border max-w-md w-full overflow-hidden">
            <div className="bg-ecc-navy text-white px-5 py-3.5 flex justify-between items-center">
              <span className="font-display font-bold text-sm">
                {roleConfirmModal.mode === 'ROLE' ? 'Confirmer le changement de rôle' : 'Confirmer la suppression du compte'}
              </span>
              <button type="button" onClick={() => setRoleConfirmModal(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmUserAction} className="p-5 space-y-3.5">
              {roleConfirmModal.error && (
                <div className="p-2.5 bg-ecc-danger-tint border border-ecc-danger-border text-ecc-danger font-medium">
                  {roleConfirmModal.error}
                </div>
              )}

              <p className="text-ecc-navy leading-relaxed">
                {roleConfirmModal.mode === 'ROLE' ? (
                  <>
                    Attribuer le rôle <strong className="font-mono">{roleConfirmModal.nextRole}</strong> à{' '}
                    <strong className="font-mono">{roleConfirmModal.targetUser.email}</strong> ?
                    {roleConfirmModal.targetUser.id === user.id && roleConfirmModal.nextRole !== 'PLATFORM_ADMIN' && (
                      <span className="block mt-1.5 text-ecc-amber font-semibold">
                        Attention : vous retirez vos propres droits Super-Admin et serez redirigé vers l’accueil.
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    Supprimer définitivement le compte{' '}
                    <strong className="font-mono">{roleConfirmModal.targetUser.email}</strong> ?
                  </>
                )}
              </p>

              <div>
                <label htmlFor="admin-confirm-pwd" className="block font-semibold text-ecc-navy mb-1">
                  Votre mot de passe administrateur actuel *
                </label>
                <input
                  id="admin-confirm-pwd"
                  type="password"
                  required
                  value={roleConfirmModal.currentPassword}
                  onChange={(e) =>
                    setRoleConfirmModal((prev) =>
                      prev ? { ...prev, currentPassword: e.target.value, error: undefined } : null
                    )
                  }
                  className="w-full px-3 py-2 border border-ecc-border"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setRoleConfirmModal(null)}
                  className="px-4 py-1.5 border border-ecc-border text-ecc-navy"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={`px-4 py-1.5 text-white font-semibold ${
                    roleConfirmModal.mode === 'DELETE' ? 'bg-ecc-danger' : 'bg-ecc-teal hover:bg-ecc-teal-dark'
                  }`}
                >
                  Confirmer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
