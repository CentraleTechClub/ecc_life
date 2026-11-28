import React, { useState, useEffect } from 'react';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import { canReviewRooms } from '../../lib/permissions';
import { apiRequest } from '../../lib/api';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  Building2,
  User,
  AlertCircle,
  MessageSquare,
  Check,
  Send,
} from 'lucide-react';

export const ApprovalsView: React.FC = () => {
  const { user, token } = useAuth();
  const authorized = canReviewRooms(user?.role) && Boolean(token);

  if (!authorized) {
    return <div className="p-6 rounded border border-slate-300 bg-white text-slate-700">Accès réservé au personnel autorisé.</div>;
  }

  return <RoomApprovalsContent key={`${user?.id}:${user?.role}:${token}`} />;
};

const RoomApprovalsContent: React.FC = () => {
  const { user, token } = useAuth();
  const { settings } = usePlatformSettings();

  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [filterRole, setFilterRole] = useState<'ALL' | 'SCOLARITE' | 'CAMPUS'>('ALL');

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

  useBackableOverlay('room-review', actionModal.isOpen, () =>
    setActionModal((prev) => ({ ...prev, isOpen: false }))
  );

  useEffect(() => {
    loadPendingRequests();
  }, [user]);

  const loadPendingRequests = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await apiRequest('/rooms/admin/pending', {}, token);
      setPendingRequests(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDirectApprove = async (id: number) => {
    try {
      const res = await apiRequest(
        `/rooms/admin/review/${id}`,
        {
          method: 'POST',
          body: JSON.stringify({ action: 'APPROVE' }),
        },
        token
      );
      setMessage({ type: 'success', text: res.message });
      loadPendingRequests();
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
      note: '',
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
        error: 'Le motif de refus est obligatoire pour indiquer à l’élève quoi modifier.',
      }));
      return;
    }

    try {
      const action = type === 'APPROVE_WITH_MSG' ? 'APPROVE' : 'REJECT';
      const res = await apiRequest(
        `/rooms/admin/review/${requestId}`,
        {
          method: 'POST',
          body: JSON.stringify({ action, note: note.trim() }),
        },
        token
      );
      setMessage({ type: 'success', text: res.message });
      setActionModal({ isOpen: false, type: 'APPROVE_WITH_MSG', requestId: null, note: '' });
      loadPendingRequests();
    } catch (err: any) {
      setActionModal((prev) => ({ ...prev, error: err.message || 'Erreur lors du traitement.' }));
    }
  };

  const filteredRequests = pendingRequests.filter((req) => {
    if (filterRole === 'SCOLARITE') return req.status === 'PENDING_SCOLARITE';
    if (filterRole === 'CAMPUS') return req.status === 'PENDING_CAMPUS';
    return true;
  });

  return (
    <div className="space-y-6 text-xs">
      {/* Header */}
      <div className="border-b border-ecc-border pb-4">
        <h1 className="font-display text-display-md text-ecc-navy tracking-editorial-sm flex items-center gap-2.5">
          <CheckCircle2 className="w-6 h-6 text-ecc-teal-dark" />
          Validation des Demandes de Salles (Scolarité &amp; Campus Manager)
        </h1>
        <p className="text-ecc-muted mt-1 leading-relaxed">
          Cartes des réservations en attente d'arbitrage (Salles de cours et amphithéâtres uniquement). Les demandes acceptées sont automatiquement transmises aux gardiens par e-mail. Les réservations de la Salle de Musique sont arbitrées exclusivement par {settings.music_manager_name}.
        </p>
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

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-eyebrow uppercase text-ecc-muted mr-1">Filtrer :</span>
        <button
          type="button"
          onClick={() => setFilterRole('ALL')}
          className={`px-3.5 py-1.5 rounded-pill font-medium border ${
            filterRole === 'ALL'
              ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
              : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
          }`}
        >
          Toutes ({pendingRequests.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterRole('SCOLARITE')}
          className={`px-3.5 py-1.5 rounded-pill font-medium border ${
            filterRole === 'SCOLARITE'
              ? 'bg-ecc-amber-tint text-ecc-amber border-ecc-amber-border font-semibold'
              : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
          }`}
        >
          Scolarité (Semaine {settings.room_scolarite_start}-{settings.room_scolarite_end}) ({pendingRequests.filter((r) => r.status === 'PENDING_SCOLARITE').length})
        </button>
        <button
          type="button"
          onClick={() => setFilterRole('CAMPUS')}
          className={`px-3.5 py-1.5 rounded-pill font-medium border ${
            filterRole === 'CAMPUS'
              ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border font-semibold'
              : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
          }`}
        >
          Campus Manager (Soir &amp; W-E) ({pendingRequests.filter((r) => r.status === 'PENDING_CAMPUS').length})
        </button>
      </div>

      {/* Cards List */}
      <div className="space-y-4">
        {loading ? (
          <div className="py-10 text-center font-mono text-ecc-muted">Chargement des demandes...</div>
        ) : filteredRequests.length === 0 ? (
          <div className="py-12 text-center text-ecc-muted bg-ecc-surface rounded-card border border-dashed border-ecc-border">
            Aucune demande de réservation en attente.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredRequests.map((req) => (
              <div
                key={req.id}
                className="bg-ecc-surface rounded-card border border-ecc-border hover:border-ecc-border-strong p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  {/* Top: Room name + Guichet */}
                  <div className="flex justify-between items-start gap-2 border-b border-ecc-border pb-3">
                    <div>
                      <h3 className="font-display font-bold text-sm text-ecc-navy">{req.resource?.name || req.roomName || 'Salle'}</h3>
                      <span className="text-[11px] text-ecc-muted">{req.resource?.location || ''}</span>
                    </div>

                    <span
                      className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border shrink-0 ${
                        req.status === 'PENDING_SCOLARITE'
                          ? 'bg-ecc-amber-tint text-ecc-amber border-ecc-amber-border'
                          : 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                      }`}
                    >
                      {req.status === 'PENDING_SCOLARITE' ? 'Scolarité (Semaine)' : 'Campus Manager (Soir)'}
                    </span>
                  </div>

                  {/* Purpose & Group */}
                  <div className="bg-ecc-canvas p-3 rounded-control border border-ecc-border space-y-1">
                    <div className="font-semibold text-ecc-navy">{req.purpose}</div>
                    <div className="text-[11px] text-ecc-navy-soft flex justify-between gap-2">
                      <span>Organisation : <strong className="text-ecc-navy">{req.organization || 'Personnel'}</strong></span>
                      <span>Participants : <strong className="font-mono text-ecc-navy">{req.participantCount}</strong></span>
                    </div>
                  </div>

                  {/* Requester & Timing */}
                  <div className="grid grid-cols-2 gap-2.5 text-[11px] text-ecc-navy-soft bg-ecc-canvas p-3 rounded-control border border-ecc-border">
                    <div>
                      <span className="text-ecc-muted block">Demandeur :</span>
                      <strong className="text-ecc-navy">{req.requester?.name || req.userName || 'Étudiant'}</strong>
                      <div className="text-[10px] text-ecc-muted truncate">{req.requester?.email || req.userEmail || ''}</div>
                      {req.contactPhone && (
                        <div className="text-[10px] font-mono text-ecc-teal-dark mt-0.5">{req.contactPhone}</div>
                      )}
                    </div>
                    <div>
                      <span className="text-ecc-muted block">Créneau demandé :</span>
                      <strong className="text-ecc-navy">
                        {new Date(req.startTime).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
                      </strong>
                      <div className="text-[10px] font-mono text-ecc-navy-soft">
                        {new Date(req.startTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })} -{' '}
                        {new Date(req.endTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>

                  {req.equipmentRequested && (
                    <div className="text-[11px] bg-ecc-canvas text-ecc-navy p-2.5 rounded-control border border-ecc-border">
                      <strong>Matériel requis :</strong> {req.equipmentRequested}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="pt-3 border-t border-ecc-border flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleDirectApprove(req.id)}
                    className="flex-1 bg-ecc-teal hover:bg-ecc-teal-dark text-white font-medium py-2 px-3 rounded-pill text-xs flex items-center justify-center gap-1"
                    title="Valider la réservation en 1 clic (e-mail élève + ordre d'accès sécurité)"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accepter
                  </button>

                  <button
                    type="button"
                    onClick={() => openActionModal(req, 'APPROVE_WITH_MSG')}
                    className="flex-1 bg-ecc-navy hover:bg-ecc-navy-soft text-white font-medium py-2 px-3 rounded-pill text-xs flex items-center justify-center gap-1"
                    title="Valider en ajoutant une consigne"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Accepter + consigne
                  </button>

                  <button
                    type="button"
                    onClick={() => openActionModal(req, 'REJECT_WITH_MSG')}
                    className="flex-1 bg-ecc-surface hover:bg-ecc-danger-tint text-ecc-danger font-medium py-2 px-3 rounded-pill text-xs border border-ecc-danger-border flex items-center justify-center gap-1"
                    title="Rejeter avec motif obligatoire pour indiquer à l'élève quoi modifier"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Rejeter (motif)
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Modal */}
      {actionModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-md w-full border border-ecc-border overflow-hidden">
            <div className="bg-ecc-navy text-white px-5 py-4 flex justify-between items-start border-b border-ecc-navy-soft">
              <div>
                <h3 className="font-display font-bold text-sm">
                  {actionModal.type === 'APPROVE_WITH_MSG'
                    ? 'Accepter avec consigne / instructions'
                    : 'Rejeter la demande (Motif obligatoire)'}
                </h3>
                <p className="text-[11px] text-white/75 mt-0.5">
                  Salle : <strong>{actionModal.requestDetails?.resource?.name || actionModal.requestDetails?.roomName}</strong> • Demandeur :{' '}
                  <strong>{actionModal.requestDetails?.requester?.name || actionModal.requestDetails?.userName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionModal({ isOpen: false, type: 'APPROVE_WITH_MSG', requestId: null, note: '' })}
                className="text-white/70 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitActionModal} className="p-5 space-y-4">
              {actionModal.error && (
                <div className="p-2.5 bg-ecc-danger-tint border border-ecc-danger-border text-ecc-danger rounded-control font-medium text-[11px]">
                  {actionModal.error}
                </div>
              )}

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">
                  {actionModal.type === 'APPROVE_WITH_MSG'
                    ? 'Consignes (remise de clé, extinction des feux) :'
                    : 'Motif du rejet (obligatoire afin que l’élève sache quoi corriger) * :'}
                </label>
                <textarea
                  required={actionModal.type === 'REJECT_WITH_MSG'}
                  rows={4}
                  value={actionModal.note}
                  onChange={(e) => setActionModal((prev) => ({ ...prev, note: e.target.value, error: undefined }))}
                  placeholder={
                    actionModal.type === 'APPROVE_WITH_MSG'
                      ? 'ex: Clé à récupérer au PC sécurité avant 18h.'
                      : 'ex: Créneau en conflit avec le cours magistral de 14h à 16h selon l’EDT. Merci de reprogrammer après 18h.'
                  }
                  className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setActionModal({ isOpen: false, type: 'APPROVE_WITH_MSG', requestId: null, note: '' })}
                  className="px-4 py-1.5 rounded-pill border border-ecc-border text-ecc-navy hover:border-ecc-navy font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={`px-5 py-1.5 rounded-pill text-white font-medium flex items-center gap-1.5 ${
                    actionModal.type === 'APPROVE_WITH_MSG'
                      ? 'bg-ecc-teal hover:bg-ecc-teal-dark'
                      : 'bg-ecc-danger hover:opacity-90'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  {actionModal.type === 'APPROVE_WITH_MSG' ? 'Valider avec consigne' : 'Confirmer le rejet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
