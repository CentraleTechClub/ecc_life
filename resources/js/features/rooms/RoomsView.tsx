import { campusDate, campusClock, campusDateTimeToIso, nextDate, roomApprovalStatus } from '../../lib/campusTime';
import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import { apiRequest } from '../../lib/api';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import {
  Building2,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Send,
  RotateCcw,
  FileText,
  Shield,
  Layers,
} from 'lucide-react';

export const RoomsView: React.FC<{ initialTab?: 'BROWSE' | 'MY_REQUESTS' }> = ({ initialTab = 'BROWSE' }) => {
  const { user, token } = useAuth();
  const { settings } = usePlatformSettings();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = initialTab;
  const setActiveTab = (tab: 'BROWSE' | 'MY_REQUESTS') => {
    const target = tab === 'MY_REQUESTS' ? '/rooms/my-requests' : '/rooms';
    if (tab !== activeTab) navigate(target);
  };

  const [rooms, setRooms] = useState<any[]>([]);
  const selectedRoomId = Number(searchParams.get('room')) || 1;
  const setSelectedRoomId = (roomId: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('room', String(roomId));
      return next;
    }, { replace: true });
  };
  const selectedDate = searchParams.get('date') || campusDate();
  const setSelectedDate = (date: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('date', date);
      return next;
    }, { replace: true });
  };
  const [schedule, setSchedule] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // New Request Form
  const [purpose, setPurpose] = useState('');
  const [organization, setOrganization] = useState('');
  const [participantCount, setParticipantCount] = useState(15);
  const [equipment, setEquipment] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('20:00');
  const [submitting, setSubmitting] = useState(false);

  // My Requests State
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // Edit Modal State
  const [editModal, setEditModal] = useState<{
    isOpen: boolean;
    requestId: number | null;
    resourceId: number;
    roomName: string;
    date: string;
    startTime: string;
    endTime: string;
    purpose: string;
    organization: string;
    participantCount: number;
    equipment: string;
    contactPhone: string;
    priorRejectionReason?: string;
  }>({
    isOpen: false,
    requestId: null,
    resourceId: 1,
    roomName: '',
    date: campusDate(),
    startTime: '18:00',
    endTime: '20:00',
    purpose: '',
    organization: '',
    participantCount: 15,
    equipment: '',
    contactPhone: '',
  });
  const [submittingEdit, setSubmittingEdit] = useState(false);

  useBackableOverlay('room-edit', editModal.isOpen, () =>
    setEditModal((prev) => ({ ...prev, isOpen: false }))
  );

  useEffect(() => {
    const onRefresh = () => {
      if (selectedRoomId) void loadSchedule(selectedRoomId, selectedDate);
      if (token) void loadMyRequests();
    };
    window.addEventListener('campus:refresh-data', onRefresh);
    return () => window.removeEventListener('campus:refresh-data', onRefresh);
  }, [selectedRoomId, selectedDate, token]);

  useEffect(() => {
    loadRooms();
    if (token) {
      loadMyRequests();
    }
  }, [token]);

  useEffect(() => {
    if (selectedRoomId) {
      loadSchedule(selectedRoomId, selectedDate);
    }
  }, [selectedRoomId, selectedDate, token]);

  const loadRooms = async () => {
    try {
      const data = await apiRequest('/rooms');
      setRooms(data);
      if (data.length > 0 && !selectedRoomId) {
        setSelectedRoomId(data[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadSchedule = async (roomId: number, dateStr: string) => {
    if (!token) { setSchedule(null); return; }
    setLoading(true);
    try {
      const data = await apiRequest(`/rooms/${roomId}/schedule?date=${dateStr}`, {}, token);
      setSchedule(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadMyRequests = async () => {
    if (!token) return;
    setLoadingRequests(true);
    try {
      const data = await apiRequest('/rooms/my-requests', {}, token);
      setMyRequests(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingRequests(false);
    }
  };

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId);

  const calculateRouting = (dateStr: string, timeStr: string) => {
    const isWorkingHours =
      roomApprovalStatus(
        campusDateTimeToIso(dateStr, timeStr),
        settings.room_scolarite_start,
        settings.room_scolarite_end
      ) === 'PENDING_SCOLARITE';
    return isWorkingHours
      ? `Scolarité (Semaine ${settings.room_scolarite_start} - ${settings.room_scolarite_end})`
      : 'Campus Manager (Soirée, Nuit & Week-end)';
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setMessage({ type: 'error', text: 'Veuillez vous connecter pour soumettre votre demande.' });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      const endDateStr = endTime === '00:00' && startTime !== '00:00' ? nextDate(selectedDate) : selectedDate;
      const res = await apiRequest(
        '/rooms/requests',
        {
          method: 'POST',
          body: JSON.stringify({
            resourceId: selectedRoomId,
            startTime: campusDateTimeToIso(selectedDate, startTime),
            endTime: campusDateTimeToIso(endDateStr, endTime),
            purpose,
            organization,
            participantCount: Number(participantCount),
            equipmentRequested: equipment,
            contactPhone,
          }),
        },
        token
      );

      setMessage({ type: 'success', text: res.message });
      setPurpose('');
      loadSchedule(selectedRoomId, selectedDate);
      loadMyRequests();
      setActiveTab('MY_REQUESTS');
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de la soumission.' });
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (req: any) => {
    const sDate = new Date(req.startTime);
    const eDate = new Date(req.endTime);
    setEditModal({
      isOpen: true,
      requestId: req.id,
      resourceId: req.resourceId,
      roomName: req.roomName || 'Salle',
      date: campusDate(sDate),
      startTime: campusClock(sDate),
      endTime: campusClock(eDate),
      purpose: req.purpose || '',
      organization: req.organization || '',
      participantCount: req.participantCount || 10,
      equipment: req.equipmentRequested || '',
      contactPhone: req.contactPhone || '',
      priorRejectionReason: req.rejectionReason,
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal.requestId || !token) return;

    setSubmittingEdit(true);
    try {
      const editEndDate =
        editModal.endTime === '00:00' && editModal.startTime !== '00:00'
          ? nextDate(editModal.date)
          : editModal.date;
      const res = await apiRequest(
        `/rooms/requests/${editModal.requestId}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            resourceId: editModal.resourceId,
            startTime: campusDateTimeToIso(editModal.date, editModal.startTime),
            endTime: campusDateTimeToIso(editEndDate, editModal.endTime),
            purpose: editModal.purpose,
            organization: editModal.organization,
            participantCount: Number(editModal.participantCount),
            equipmentRequested: editModal.equipment,
            contactPhone: editModal.contactPhone,
          }),
        },
        token
      );

      setMessage({ type: 'success', text: res.message });
      setEditModal((prev) => ({ ...prev, isOpen: false }));
      loadMyRequests();
      if (selectedRoomId) loadSchedule(selectedRoomId, selectedDate);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de la mise à jour.' });
    } finally {
      setSubmittingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* View Switcher Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-ecc-border pb-4">
        <div>
          <h1 className="font-display text-display-md text-ecc-navy tracking-editorial-sm flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-ecc-teal-dark" />
            Amphithéâtres &amp; Salles d'Étude
          </h1>
          <p className="text-xs text-ecc-muted mt-1">
            Réservations soumises à la Scolarité (semaine {settings.room_scolarite_start}–{settings.room_scolarite_end}) ou au Campus Manager (soirée &amp; week-end).
          </p>
        </div>

        <div className="flex items-center gap-1 bg-ecc-surface p-1 rounded-pill border border-ecc-border text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('BROWSE')}
            className={`px-3.5 py-1.5 rounded-pill ${
              activeTab === 'BROWSE' ? 'bg-ecc-navy text-white font-semibold' : 'text-ecc-muted hover:text-ecc-navy'
            }`}
          >
            Consulter &amp; Réserver
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('MY_REQUESTS');
              loadMyRequests();
            }}
            className={`px-3.5 py-1.5 rounded-pill ${
              activeTab === 'MY_REQUESTS' ? 'bg-ecc-navy text-white font-semibold' : 'text-ecc-muted hover:text-ecc-navy'
            }`}
          >
            Mes Demandes ({myRequests.length})
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-card text-xs font-medium flex items-center gap-2 border ${
            message.type === 'success'
              ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
              : 'bg-ecc-danger-tint text-ecc-danger border-ecc-danger-border'
          }`}
        >
          {message.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          {message.text}
        </div>
      )}

      {/* TAB 1: BROWSE & BOOK */}
      {activeTab === 'BROWSE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Room Grid & Schedule */}
          <div className="lg:col-span-8 space-y-5">
            {/* Date Picker Bar */}
            <div className="bg-ecc-surface p-4 rounded-card border border-ecc-border flex flex-wrap justify-between items-center gap-3 text-xs">
              <span className="font-semibold text-ecc-navy">Sélectionner la date :</span>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-ecc-teal-dark" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="border border-ecc-border rounded-control px-3 py-1.5 text-ecc-navy bg-ecc-surface font-mono font-medium focus:outline-none focus:border-ecc-teal"
                />
              </div>
            </div>

            {/* Room Selector Grid */}
            <div className="bg-ecc-surface p-4 sm:p-5 rounded-card border border-ecc-border space-y-3">
              <div className="text-eyebrow uppercase text-ecc-muted">
                Choisir une salle ou un amphithéâtre :
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto p-2.5 bg-ecc-canvas border border-ecc-border rounded-control">
                {rooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoomId(r.id)}
                    className={`px-3 py-1.5 rounded-pill text-xs font-medium border ${
                      selectedRoomId === r.id
                        ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                        : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
                    }`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Schedule Table */}
            <div className="bg-ecc-surface p-5 rounded-card border border-ecc-border space-y-3.5">
              <h3 className="font-display font-bold text-sm text-ecc-navy flex items-center gap-2">
                <Clock className="w-4 h-4 text-ecc-teal-dark" />
                Planning d'occupation : {selectedRoom?.name} <span className="font-mono text-xs text-ecc-muted font-normal">({selectedDate})</span>
              </h3>

              {loading ? (
                <div className="text-xs font-mono text-ecc-muted py-6 text-center">Chargement du planning...</div>
              ) : (schedule?.reservations?.length || 0) === 0 && (schedule?.blockedSlots?.length || 0) === 0 ? (
                <div className="text-xs text-ecc-muted py-8 text-center bg-ecc-canvas rounded-control border border-dashed border-ecc-border">
                  Aucune réservation enregistrée sur ce créneau. La salle est disponible pour une demande !
                </div>
              ) : (
                <div className="space-y-2.5">
                  {schedule?.blockedSlots?.map((b: any) => (
                    <div
                      key={`b-${b.id}`}
                      className="p-3.5 rounded-control border text-xs flex justify-between items-center gap-3 bg-ecc-danger-tint/60 border-ecc-danger-border text-ecc-navy"
                    >
                      <div>
                        <span className="font-semibold block text-ecc-danger">{b.title}</span>
                        <span className="text-[11px] text-ecc-navy-soft">Fermeture ou blocage officiel</span>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <span className="font-mono font-semibold block text-ecc-navy">
                          {new Date(b.startTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })} -{' '}
                          {new Date(b.endTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="inline-block text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border bg-ecc-surface text-ecc-danger border-ecc-danger-border">
                          Bloqué (Campus)
                        </span>
                      </div>
                    </div>
                  ))}
                  {schedule?.reservations?.map((r: any) => (
                    <div
                      key={`r-${r.id}`}
                      className={`p-3.5 rounded-control border text-xs flex justify-between items-center gap-3 ${
                        r.status === 'CONFIRMED'
                          ? 'bg-ecc-teal-tint/60 border-ecc-teal-border text-ecc-navy'
                          : 'bg-ecc-amber-tint/70 border-ecc-amber-border text-ecc-navy'
                      }`}
                    >
                      <div>
                        <span className="font-semibold block text-ecc-navy">{r.purpose}</span>
                        <span className="text-[11px] text-ecc-navy-soft">
                          {r.organization || 'Groupe'}{r.requesterName ? ` • ${r.requesterName}` : ''}
                        </span>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <span className="font-mono font-semibold block text-ecc-navy">
                          {new Date(r.startTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })} -{' '}
                          {new Date(r.endTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span
                          className={`inline-block text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border ${
                            r.status === 'CONFIRMED'
                              ? 'bg-ecc-surface text-ecc-teal-dark border-ecc-teal-border'
                              : 'bg-ecc-surface text-ecc-amber border-ecc-amber-border'
                          }`}
                        >
                          {r.status === 'CONFIRMED' ? 'Accordé' : 'En examen'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Request Form */}
          <div className="lg:col-span-4 bg-ecc-surface p-5 rounded-card border border-ecc-border space-y-4">
            <h3 className="font-display font-bold text-sm text-ecc-navy pb-3 border-b border-ecc-border flex items-center gap-2">
              <Send className="w-4 h-4 text-ecc-teal-dark" />
              Demande pour : {selectedRoom?.name}
            </h3>

            {selectedRoom?.status && selectedRoom.status !== 'AVAILABLE' && (
              <div className="p-3 bg-ecc-danger-tint border border-ecc-danger-border rounded-control text-ecc-danger text-xs font-medium">
                Cet espace est actuellement en maintenance et ne peut pas être réservé.
              </div>
            )}

            <form onSubmit={handleRequestSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Motif de la demande *</label>
                <input
                  type="text"
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="ex: Répétition conférence, travail de TD..."
                  className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                />
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Organisation / Promo</label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="ex: Promo 2A / BDE"
                  className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">Début *</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy font-mono focus:outline-none focus:border-ecc-teal"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">Fin *</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy font-mono focus:outline-none focus:border-ecc-teal"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Nombre estimé de personnes</label>
                <input
                  type="number"
                  min="1"
                  value={participantCount}
                  onChange={(e) => setParticipantCount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy font-mono focus:outline-none focus:border-ecc-teal"
                />
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Matériel souhaité</label>
                <input
                  type="text"
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  placeholder="ex: Micros sans fil, projecteur"
                  className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                />
              </div>
              <div>
                <label htmlFor="room-contact" className="block font-semibold text-ecc-navy mb-1.5">Téléphone du responsable sur place</label>
                <input
                  id="room-contact"
                  type="tel"
                  required
                  maxLength={30}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+212 …"
                  className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy font-mono focus:outline-none focus:border-ecc-teal"
                />
              </div>

              {/* Live Routing Indicator */}
              <div className="p-3 bg-ecc-canvas rounded-control border border-ecc-border text-[11px] text-ecc-muted space-y-0.5">
                <span className="font-semibold block text-ecc-navy">Aiguillage administratif :</span>
                <span className="font-semibold text-ecc-teal-dark">{calculateRouting(selectedDate, startTime)}</span>
              </div>

              <button
                type="submit"
                disabled={submitting || (selectedRoom?.status != null && selectedRoom.status !== 'AVAILABLE')}
                className="w-full bg-ecc-navy hover:bg-ecc-teal text-white font-medium py-2.5 rounded-pill text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Envoi...' : 'Transmettre la demande'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: MY REQUESTS & TRACKING */}
      {activeTab === 'MY_REQUESTS' && (
        <div className="space-y-4">
          <div className="bg-ecc-surface p-4 rounded-card border border-ecc-border">
            <h2 className="font-display text-sm font-bold text-ecc-navy">Suivi de vos demandes de salle</h2>
            <p className="text-xs text-ecc-muted mt-0.5">
              Retrouvez les décisions du gestionnaire, les motifs de refus pour révision, ou vos accès validés.
            </p>
          </div>

          {loadingRequests ? (
            <div className="py-8 text-center text-xs font-mono text-ecc-muted">Chargement...</div>
          ) : myRequests.length === 0 ? (
            <div className="py-10 text-center text-xs text-ecc-muted bg-ecc-surface rounded-card border border-dashed border-ecc-border">
              Aucune demande enregistrée. Utilisez l'onglet « Consulter &amp; Réserver » pour formuler un créneau.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-ecc-surface p-5 rounded-card border border-ecc-border space-y-3.5 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="font-display font-bold text-sm text-ecc-navy block">{req.roomName}</span>
                        <span className="text-ecc-muted text-[11px]">{req.purpose}</span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border shrink-0 ${
                          req.status === 'CONFIRMED'
                            ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                            : req.status === 'REJECTED'
                            ? 'bg-ecc-danger-tint text-ecc-danger border-ecc-danger-border'
                            : 'bg-ecc-amber-tint text-ecc-amber border-ecc-amber-border'
                        }`}
                      >
                        {req.status === 'CONFIRMED'
                          ? 'Validée'
                          : req.status === 'REJECTED'
                          ? 'À modifier'
                          : 'En attente'}
                      </span>
                    </div>

                    <div className="bg-ecc-canvas p-3 rounded-control border border-ecc-border text-ecc-navy-soft text-[11px] space-y-1">
                      <div>
                        Date :{' '}
                        <strong className="text-ecc-navy">
                          {new Date(req.startTime).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
                        </strong>
                      </div>
                      <div>
                        Créneau :{' '}
                        <strong className="font-mono text-ecc-navy">
                          {new Date(req.startTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })} -{' '}
                          {new Date(req.endTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })}
                        </strong>
                      </div>
                    </div>

                    {req.status === 'CONFIRMED' && (
                      <div className="p-3 bg-ecc-teal-tint/60 border border-ecc-teal-border rounded-control text-ecc-navy space-y-1">
                        <div className="font-semibold text-ecc-teal-dark">Réservation acceptée</div>
                        {req.adminMessage && (
                          <div className="text-[11px] italic bg-ecc-surface p-2 rounded-control border border-ecc-teal-border">
                            Consignes : "{req.adminMessage}"
                          </div>
                        )}
                        <div className="text-[10px] text-ecc-navy-soft">
                          Accès communiqué aux gardiens pour la remise de clé.
                        </div>
                      </div>
                    )}

                    {req.status === 'REJECTED' && (
                      <div className="p-3 bg-ecc-danger-tint border border-ecc-danger-border rounded-control text-ecc-navy space-y-1.5">
                        <div className="font-semibold text-ecc-danger">Demande rejetée par l'administration</div>
                        <div className="text-[11px] bg-ecc-surface p-2 rounded-control border border-ecc-danger-border">
                          <strong className="text-ecc-danger block">Motif du refus :</strong>
                          <span className="italic">"{req.rejectionReason || 'Conflit de planning'}"</span>
                        </div>
                        <p className="text-[10px] text-ecc-danger">
                          Veuillez cliquer ci-dessous pour modifier votre créneau et renvoyer la demande.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-ecc-border flex justify-end gap-2">
                    {!['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(req.status) && (
                      <button
                        type="button"
                        className="text-ecc-danger hover:bg-ecc-danger-tint border border-ecc-danger-border rounded-pill px-3.5 py-1.5 font-medium"
                        onClick={async () => {
                          try {
                            await apiRequest(`/reservations/${req.id}/cancel`, { method: 'POST' }, token);
                            loadMyRequests();
                          } catch (err: any) {
                            setMessage({ type: 'error', text: err.message });
                          }
                        }}
                      >
                        Annuler ma demande
                      </button>
                    )}
                    {req.status === 'REJECTED' && (
                      <button
                        type="button"
                        onClick={() => openEditModal(req)}
                        className="bg-ecc-navy hover:bg-ecc-teal text-white font-medium px-3.5 py-1.5 rounded-pill text-xs flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Modifier et renvoyer
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Modal */}
      {editModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-md w-full border border-ecc-border text-xs overflow-hidden">
            <div className="bg-ecc-navy text-white px-5 py-3.5 flex justify-between items-center border-b border-ecc-navy-soft">
              <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-ecc-teal" />
                Modifier et renvoyer la demande
              </h3>
              <button
                type="button"
                onClick={() => setEditModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-white/70 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-5">
              {editModal.priorRejectionReason && (
                <div className="p-2.5 bg-ecc-danger-tint border border-ecc-danger-border rounded-control text-ecc-danger text-[11px] mb-4">
                  <strong>Rappel du motif :</strong> "{editModal.priorRejectionReason}"
                </div>
              )}

              <form onSubmit={handleEditSubmit} className="space-y-3.5">
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">Salle souhaitée</label>
                  <select
                    value={editModal.resourceId}
                    onChange={(e) => setEditModal((prev) => ({ ...prev, resourceId: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">Date</label>
                  <input
                    type="date"
                    required
                    value={editModal.date}
                    onChange={(e) => setEditModal((prev) => ({ ...prev, date: e.target.value }))}
                    className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-ecc-navy mb-1.5">Heure de début</label>
                    <input
                      type="time"
                      required
                      value={editModal.startTime}
                      onChange={(e) => setEditModal((prev) => ({ ...prev, startTime: e.target.value }))}
                      className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy font-mono focus:outline-none focus:border-ecc-teal"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-ecc-navy mb-1.5">Heure de fin</label>
                    <input
                      type="time"
                      required
                      value={editModal.endTime}
                      onChange={(e) => setEditModal((prev) => ({ ...prev, endTime: e.target.value }))}
                      className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy font-mono focus:outline-none focus:border-ecc-teal"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">Motif</label>
                  <input
                    type="text"
                    required
                    value={editModal.purpose}
                    onChange={(e) => setEditModal((prev) => ({ ...prev, purpose: e.target.value }))}
                    className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  />
                </div>

                <div>
                  <label htmlFor="room-edit-contact" className="block font-semibold text-ecc-navy mb-1.5">Téléphone du responsable sur place</label>
                  <input
                    id="room-edit-contact"
                    type="tel"
                    required
                    maxLength={30}
                    value={editModal.contactPhone}
                    onChange={(e) => setEditModal((previous) => ({ ...previous, contactPhone: e.target.value }))}
                    className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy font-mono focus:outline-none focus:border-ecc-teal"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                  <button
                    type="button"
                    onClick={() => setEditModal((prev) => ({ ...prev, isOpen: false }))}
                    className="px-4 py-1.5 rounded-pill border border-ecc-border text-ecc-navy hover:border-ecc-navy font-medium"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={submittingEdit}
                    className="bg-ecc-teal hover:bg-ecc-teal-dark text-white font-medium px-5 py-1.5 rounded-pill disabled:opacity-50"
                  >
                    {submittingEdit ? 'Envoi...' : 'Renvoyer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
