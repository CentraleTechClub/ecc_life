import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import { canReviewMusic } from '../../lib/permissions';
import { apiRequest } from '../../lib/api';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import {
  Music,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  User,
  Phone,
  AlertCircle,
  MessageSquare,
  Check,
  Send,
  Sliders,
  History,
  FileText,
  Volume2,
} from 'lucide-react';

class MusicErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: any }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('MusicApprovals caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-white border border-red-300 rounded shadow-xs max-w-2xl mx-auto space-y-3">
          <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>Erreur d'affichage — Espace Salle de Musique</span>
          </div>
          <p className="text-xs text-slate-600">
            Une erreur s'est produite lors de l'affichage de vos demandes. Vos données restent sécurisées.
          </p>
          <pre className="p-3 bg-slate-50 border rounded text-[11px] text-red-900 overflow-x-auto">
            {this.state.error?.message || String(this.state.error)}
          </pre>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-3 py-1.5 bg-slate-800 text-white text-xs font-bold rounded hover:bg-slate-900"
          >
            Réessayer
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const MusicApprovalsView: React.FC<{ initialTab?: 'PENDING' | 'HISTORY' }> = ({ initialTab = 'PENDING' }) => {
  const { user, token } = useAuth();
  const { settings } = usePlatformSettings();
  const authorized = canReviewMusic(user?.role, user?.email) && Boolean(token);

  if (!authorized) {
    return (
      <div className="p-6 rounded border border-slate-300 bg-white text-slate-700 text-xs">
        <h3 className="font-bold text-sm text-slate-900 mb-1">Accès restreint — Salle de Musique</h3>
        <p>Cet espace est réservé à {settings.music_manager_name} (Responsable Salle de Musique BDA) et aux administrateurs.</p>
        <p className="text-slate-500 mt-2">Connecté en tant que : <span className="font-mono text-slate-800">{user?.email || 'Non connecté'}</span> ({user?.role || 'Aucun rôle'})</p>
      </div>
    );
  }

  return (
    <MusicErrorBoundary>
      <MusicApprovalsContent key={`${user?.id}:${user?.role}:${token}`} initialTab={initialTab} />
    </MusicErrorBoundary>
  );
};

const MusicApprovalsContent: React.FC<{ initialTab: 'PENDING' | 'HISTORY' }> = ({ initialTab }) => {
  const { user, token } = useAuth();
  const { settings } = usePlatformSettings();
  const navigate = useNavigate();
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const activeTab = initialTab;
  const setActiveTab = (tab: 'PENDING' | 'HISTORY') => {
    const target = tab === 'HISTORY' ? '/music-approvals/history' : '/music-approvals';
    if (tab !== activeTab) navigate(target);
  };
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal State for Accept with note OR Reject with mandatory reason
  const [actionModal, setActionModal] = useState<{
    isOpen: boolean;
    type: 'APPROVE_WITH_MSG' | 'REJECT_WITH_MSG';
    requestId: number | null;
    requestDetails?: any;
    note: string;
    error?: string;
  }>({
    isOpen: false,
    type: 'APPROVE_WITH_MSG',
    requestId: null,
    note: '',
  });

  useBackableOverlay('music-review', actionModal.isOpen, () =>
    setActionModal((prev) => ({ ...prev, isOpen: false }))
  );

  useEffect(() => {
    loadData();
  }, [user]);

  const loadData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [pending, history] = await Promise.all([
        apiRequest('/sports/music-pending', {}, token),
        apiRequest('/sports/music-history', {}, token),
      ]);
      setPendingRequests(pending || []);
      setHistoryList(history || []);
    } catch (err) {
      console.error('Failed to load music requests', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDirectApprove = async (id: number) => {
    try {
      const res = await apiRequest(
        `/sports/music-approve/${id}`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
        token
      );
      setMessage({ type: 'success', text: res.message || 'Réservation validée avec succès !' });
      loadData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de la validation.' });
    }
  };

  const openActionModal = (req: any, type: 'APPROVE_WITH_MSG' | 'REJECT_WITH_MSG') => {
    setActionModal({
      isOpen: true,
      type,
      requestId: req.id,
      requestDetails: req,
      note: type === 'APPROVE_WITH_MSG' ? (settings.music_default_pickup_note || `Clé disponible auprès de ${settings.music_manager_name}. Veillez au respect du matériel acoustique.`) : '',
      error: undefined,
    });
  };

  const handleSubmitActionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const { type, requestId, note } = actionModal;
    if (!requestId) return;

    if (type === 'REJECT_WITH_MSG' && (!note || !note.trim())) {
      setActionModal((prev) => ({
        ...prev,
        error: 'Le motif de refus est obligatoire pour informer l’élève.',
      }));
      return;
    }

    try {
      let res;
      if (type === 'APPROVE_WITH_MSG') {
        res = await apiRequest(
          `/sports/music-approve/${requestId}`,
          {
            method: 'POST',
            body: JSON.stringify({ note: note.trim() }),
          },
          token
        );
      } else {
        res = await apiRequest(
          `/sports/music-reject/${requestId}`,
          {
            method: 'POST',
            body: JSON.stringify({ reason: note.trim() }),
          },
          token
        );
      }

      setMessage({ type: 'success', text: res.message || 'Opération enregistrée avec succès.' });
      setActionModal({ isOpen: false, type: 'APPROVE_WITH_MSG', requestId: null, note: '' });
      loadData();
    } catch (err: any) {
      setActionModal((prev) => ({
        ...prev,
        error: err.message || 'Une erreur est survenue lors du traitement.',
      }));
    }
  };

  const formatDateTime = (isoString: string) => {
    const d = new Date(isoString);
    return {
      date: d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }),
      time: d.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' }),
    };
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto text-xs">
      {/* Header Panel */}
      <div className="bg-ecc-surface p-5 rounded-card border border-ecc-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-display-md text-ecc-navy tracking-editorial-sm flex items-center gap-2.5">
            <Music className="w-6 h-6 text-ecc-teal-dark" />
            Validation des Demandes — Salle de Musique
          </h1>
          <p className="text-ecc-muted mt-1 leading-relaxed">
            Espace d'arbitrage réservé à <span className="font-semibold text-ecc-navy">{settings.music_manager_name}</span> (Responsable Salle de Musique BDA).
            {settings.music_whatsapp_phone && (
              <>
                {' '}Remise des clés coordonnée via WhatsApp au <span className="font-mono font-semibold text-ecc-navy">{settings.music_whatsapp_phone}</span>.
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-ecc-canvas p-1 rounded-pill border border-ecc-border shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('PENDING')}
            className={`px-3.5 py-1.5 rounded-pill font-medium flex items-center gap-1.5 ${
              activeTab === 'PENDING'
                ? 'bg-ecc-navy text-white font-semibold'
                : 'text-ecc-muted hover:text-ecc-navy'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            En attente ({pendingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`px-3.5 py-1.5 rounded-pill font-medium flex items-center gap-1.5 ${
              activeTab === 'HISTORY'
                ? 'bg-ecc-navy text-white font-semibold'
                : 'text-ecc-muted hover:text-ecc-navy'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Historique ({historyList.length})
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-card font-medium flex items-center gap-2 border ${
            message.type === 'success'
              ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
              : 'bg-ecc-danger-tint text-ecc-danger border-ecc-danger-border'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          {message.text}
        </div>
      )}

      {/* Main Content */}
      {activeTab === 'PENDING' ? (
        <div>
          {loading ? (
            <div className="p-8 text-center font-mono text-ecc-muted bg-ecc-surface rounded-card border border-ecc-border">
              Chargement des demandes en attente...
            </div>
          ) : pendingRequests.length === 0 ? (
            <div className="bg-ecc-surface p-10 rounded-card border border-dashed border-ecc-border text-center text-ecc-muted">
              <Music className="w-8 h-8 text-ecc-border-strong mx-auto mb-2" />
              <p className="font-semibold text-ecc-navy">Aucune demande de Salle de Musique en attente.</p>
              <p className="text-ecc-muted mt-1">Toutes les demandes ont été traitées.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingRequests.map((req) => {
                const start = formatDateTime(req.startTime);
                const end = formatDateTime(req.endTime);

                return (
                  <div
                    key={req.id}
                    className="bg-ecc-surface rounded-card border border-ecc-border hover:border-ecc-border-strong flex flex-col justify-between overflow-hidden"
                  >
                    {/* Card Header */}
                    <div className="bg-ecc-canvas px-4 py-3 border-b border-ecc-border flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="bg-ecc-navy text-white font-semibold px-2.5 py-0.5 rounded-pill text-[10px] tracking-wide shrink-0">
                          SALLE DE MUSIQUE
                        </span>
                        <span className="font-display font-bold text-ecc-navy text-xs truncate">
                          {req.title || req.purpose || 'Session Musique'}
                        </span>
                      </div>
                      <span className="text-[10px] bg-ecc-amber-tint text-ecc-amber font-semibold px-2.5 py-0.5 rounded-pill border border-ecc-amber-border shrink-0">
                        En attente validation
                      </span>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 space-y-3">
                      <div className="grid grid-cols-2 gap-3 bg-ecc-canvas p-3 rounded-control border border-ecc-border">
                        <div>
                          <div className="text-[10px] text-ecc-muted font-semibold uppercase flex items-center gap-1">
                            <User className="w-3 h-3" /> Responsable du groupe
                          </div>
                          <div className="font-semibold text-ecc-navy mt-0.5">
                            {req.creator?.name || req.userName || req.creatorName || 'Élève Ingénieur'}
                          </div>
                          <div className="text-[11px] text-ecc-muted truncate">
                            {req.creator?.email || req.userEmail || req.creatorEmail || ''}
                          </div>
                          {(req.creator?.roomNumber || req.roomNumber) && (
                            <div className="text-[10px] text-ecc-muted mt-0.5">
                              Chambre : {req.creator?.roomNumber || req.roomNumber}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="text-[10px] text-ecc-muted font-semibold uppercase flex items-center gap-1">
                            <Phone className="w-3 h-3 text-ecc-teal-dark" /> WhatsApp / Mobile
                          </div>
                          <div className="font-mono font-semibold text-ecc-teal-dark mt-0.5">
                            {req.contactPhone || 'Non renseigné'}
                          </div>
                          <div className="text-[10px] text-ecc-muted mt-0.5">
                            Type : <span className="font-semibold text-ecc-navy">{req.activityType || 'Session Musique'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-ecc-navy bg-ecc-teal-tint/60 p-2.5 rounded-control border border-ecc-teal-border">
                        <Calendar className="w-3.5 h-3.5 text-ecc-teal-dark shrink-0" />
                        <span className="font-semibold capitalize">{start.date}</span>
                        <span className="text-ecc-muted">|</span>
                        <Clock className="w-3.5 h-3.5 text-ecc-teal-dark shrink-0" />
                        <span className="font-mono font-semibold text-ecc-navy">
                          {start.time} → {end.time}
                        </span>
                      </div>

                      {req.equipments && req.equipments.length > 0 && (
                        <div>
                          <div className="text-[10px] font-semibold text-ecc-muted uppercase flex items-center gap-1 mb-1.5">
                            <Volume2 className="w-3 h-3" /> Matériel &amp; Instruments requis :
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {req.equipments.map((eq: string, idx: number) => (
                              <span
                                key={idx}
                                className="bg-ecc-canvas text-ecc-navy px-2.5 py-0.5 rounded-pill border border-ecc-border text-[10px] font-medium"
                              >
                                {eq}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {req.participants && req.participants.length > 0 && (
                        <div>
                          <div className="text-[10px] font-semibold text-ecc-muted uppercase mb-1">
                            Membres de la session ({req.participants.length}) :
                          </div>
                          <div className="text-[11px] text-ecc-navy-soft space-y-0.5 max-h-16 overflow-y-auto">
                            {req.participants.map((p: any) => (
                              <div key={p.id} className="flex items-center justify-between text-[10px]">
                                <span>• {p.name}</span>
                                <span className="text-ecc-muted">{p.email}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Card Actions */}
                    <div className="bg-ecc-canvas px-4 py-3 border-t border-ecc-border flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openActionModal(req, 'REJECT_WITH_MSG')}
                        className="px-3 py-1.5 text-ecc-danger bg-ecc-surface hover:bg-ecc-danger-tint border border-ecc-danger-border rounded-pill font-medium flex items-center gap-1 text-[11px]"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Refuser (avec motif)
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openActionModal(req, 'APPROVE_WITH_MSG')}
                          className="px-3 py-1.5 bg-ecc-surface hover:border-ecc-navy text-ecc-navy border border-ecc-border rounded-pill font-medium flex items-center gap-1 text-[11px]"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-ecc-teal-dark" />
                          Consignes
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDirectApprove(req.id)}
                          className="px-3.5 py-1.5 bg-ecc-teal hover:bg-ecc-teal-dark text-white rounded-pill font-medium flex items-center gap-1 text-[11px]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Valider
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* History Section */
        <div className="bg-ecc-surface rounded-card border border-ecc-border overflow-hidden">
          <div className="px-4 py-3 bg-ecc-canvas border-b border-ecc-border flex justify-between items-center">
            <span className="font-display font-bold text-ecc-navy">Dernières décisions pour la Salle de Musique</span>
            <span className="text-[11px] font-mono text-ecc-muted">{historyList.length} créneaux archivés</span>
          </div>

          {historyList.length === 0 ? (
            <div className="p-10 text-center text-ecc-muted">Aucun historique disponible pour le moment.</div>
          ) : (
            <div className="divide-y divide-ecc-border">
              {historyList.map((item) => {
                const start = formatDateTime(item.startTime);
                const end = formatDateTime(item.endTime);
                const isApproved = item.status === 'CONFIRMED';

                return (
                  <div key={item.id} className="p-4 hover:bg-ecc-canvas/60 flex items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-pill font-semibold text-[10px] border ${
                            isApproved
                              ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                              : 'bg-ecc-danger-tint text-ecc-danger border-ecc-danger-border'
                          }`}
                        >
                          {isApproved ? 'Validé' : 'Refusé'}
                        </span>
                        <span className="font-semibold text-ecc-navy">{item.creatorName}</span>
                        <span className="text-ecc-muted text-[10px]">• {item.creatorEmail}</span>
                        {item.contactPhone && (
                          <span className="text-ecc-teal-dark font-mono text-[10px] font-semibold">({item.contactPhone})</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-ecc-navy-soft text-[11px]">
                        <span>{start.date}</span>
                        <span>•</span>
                        <span className="font-mono">
                          {start.time} à {end.time}
                        </span>
                        <span>•</span>
                        <span className="text-ecc-muted">Activité : {item.activityType}</span>
                      </div>

                      {item.rejectionReason && (
                        <div className="text-[11px] text-ecc-danger bg-ecc-danger-tint px-2.5 py-1.5 rounded-control border border-ecc-danger-border">
                          <span className="font-semibold">Motif de refus :</span> {item.rejectionReason}
                        </div>
                      )}

                      {item.adminMessage && (
                        <div className="text-[11px] text-ecc-navy bg-ecc-teal-tint/60 px-2.5 py-1.5 rounded-control border border-ecc-teal-border">
                          <span className="font-semibold">Consignes remises :</span> {item.adminMessage}
                        </div>
                      )}
                    </div>

                    <div className="text-right font-mono text-[10px] text-ecc-muted shrink-0">
                      {item.reviewedAt ? new Date(item.reviewedAt).toLocaleDateString('fr-FR') : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Decision Modal */}
      {actionModal.isOpen && (
        <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-ecc-surface rounded-card border border-ecc-border max-w-lg w-full overflow-hidden text-xs">
            <div className="bg-ecc-navy text-white px-5 py-4 border-b border-ecc-navy-soft flex justify-between items-center">
              <h2 className="font-display font-bold text-sm flex items-center gap-2">
                {actionModal.type === 'APPROVE_WITH_MSG' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-ecc-teal" />
                    Valider la Réservation avec Consignes
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-ecc-amber" />
                    Refuser la Réservation (Motif obligatoire)
                  </>
                )}
              </h2>
              <button
                type="button"
                onClick={() => setActionModal({ isOpen: false, type: 'APPROVE_WITH_MSG', requestId: null, note: '' })}
                className="text-white/70 hover:text-white font-bold text-base leading-none"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmitActionModal} className="p-5 space-y-4">
              {actionModal.error && (
                <div className="p-3 bg-ecc-danger-tint border border-ecc-danger-border text-ecc-danger rounded-control font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {actionModal.error}
                </div>
              )}

              <div className="bg-ecc-canvas p-3 rounded-control border border-ecc-border space-y-1">
                <div className="font-semibold text-ecc-navy">
                  {actionModal.requestDetails?.creator?.name ||
                    actionModal.requestDetails?.userName ||
                    actionModal.requestDetails?.creatorName ||
                    'Élève'}{' '}
                  — {actionModal.requestDetails?.title || 'Session Musique'}
                </div>
                <div className="text-ecc-muted">
                  Contact élève :{' '}
                  <span className="font-mono font-semibold text-ecc-navy">
                    {actionModal.requestDetails?.contactPhone || 'Non renseigné'}
                  </span>{' '}
                  (
                  {actionModal.requestDetails?.creator?.email ||
                    actionModal.requestDetails?.userEmail ||
                    actionModal.requestDetails?.creatorEmail ||
                    ''}
                  )
                </div>
                {actionModal.type === 'APPROVE_WITH_MSG' && settings.music_whatsapp_phone && (
                  <div className="text-[11px] text-ecc-teal-dark bg-ecc-teal-tint p-2.5 rounded-control border border-ecc-teal-border mt-2">
                    Le numéro WhatsApp officiel de remise des clés (<span className="font-mono font-semibold">{settings.music_whatsapp_phone}</span>) sera automatiquement inclus dans l'e-mail de confirmation transmis à l'élève.
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">
                  {actionModal.type === 'APPROVE_WITH_MSG'
                    ? 'Consignes complémentaires pour la répétition (optionnel) :'
                    : 'Motif du refus (OBLIGATOIRE — l’élève sera notifié) :'}
                </label>
                <textarea
                  rows={3}
                  value={actionModal.note}
                  onChange={(e) =>
                    setActionModal((prev) => ({
                      ...prev,
                      note: e.target.value,
                      error: undefined,
                    }))
                  }
                  placeholder={
                    actionModal.type === 'APPROVE_WITH_MSG'
                      ? 'Ex: Clé disponible auprès de Jovite. Veillez au respect des volumes sonores et à l’extinction des amplis.'
                      : 'Ex: Créneau en conflit avec la maintenance acoustique ou répétition générale BDA.'
                  }
                  className="w-full border border-ecc-border rounded-control p-2.5 bg-ecc-surface text-ecc-navy focus:border-ecc-teal focus:outline-none"
                  required={actionModal.type === 'REJECT_WITH_MSG'}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setActionModal({ isOpen: false, type: 'APPROVE_WITH_MSG', requestId: null, note: '' })}
                  className="px-4 py-1.5 border border-ecc-border rounded-pill font-medium text-ecc-navy hover:border-ecc-navy"
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  className={`px-5 py-1.5 rounded-pill font-medium text-white flex items-center gap-1.5 ${
                    actionModal.type === 'APPROVE_WITH_MSG'
                      ? 'bg-ecc-teal hover:bg-ecc-teal-dark'
                      : 'bg-ecc-danger hover:opacity-90'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  {actionModal.type === 'APPROVE_WITH_MSG' ? 'Confirmer la validation' : 'Envoyer le refus'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
