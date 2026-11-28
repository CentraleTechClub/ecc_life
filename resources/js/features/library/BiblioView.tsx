import { campusDate, campusClock, campusDateTimeToIso, nextDate, shiftDate, roomApprovalStatus } from '../../lib/campusTime';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import { apiRequest } from '../../lib/api';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import {
  BookOpen,
  Users,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  Search,
  Info,
  Layers,
  ShieldAlert,
} from 'lucide-react';

export const BiblioView: React.FC = () => {
  const { user, token, refreshProfile } = useAuth();
  const { settings } = usePlatformSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedDate = searchParams.get('date') || campusDate();
  const setSelectedDate = (date: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('date', date);
      return next;
    }, { replace: true });
  };
  const [allBoxesSchedule, setAllBoxesSchedule] = useState<any[]>([]);
  const [boxesList, setBoxesList] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Separate Reservation Form Modal State
  const [showReserveModal, setShowReserveModal] = useState(false);
  const [reserveFromGrid, setReserveFromGrid] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [selectedBoxId, setSelectedBoxId] = useState<number>(0);
  const [resDate, setResDate] = useState<string>(campusDate());
  const [startTimeStr, setStartTimeStr] = useState<string>('14:00');
  const [endTimeStr, setEndTimeStr] = useState<string>('16:00');
  const [purpose, setPurpose] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Bulk Reservation for Biblio Admins
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkDate, setBulkDate] = useState<string>(campusDate());
  const [bulkBoxCount, setBulkBoxCount] = useState<number>(4);
  const [bulkPeriod, setBulkPeriod] = useState<'ALL_DAY' | 'MORNING' | 'AFTERNOON' | 'EVENING'>('ALL_DAY');
  const [bulkPurpose, setBulkPurpose] = useState('Jurys & Événements institutionnels ECC');
  const [submittingBulk, setSubmittingBulk] = useState(false);
  const [quotaTargetId, setQuotaTargetId] = useState('');
  const [resettingQuota, setResettingQuota] = useState(false);

  const isBiblioAdmin = ['BIBLIO_ADMIN', 'PLATFORM_ADMIN'].includes(user?.role || '');

  const resetQuota = async () => {
    if (!token || !quotaTargetId.trim()) return;
    setResettingQuota(true);
    try {
      const result = await apiRequest(`/biblio/quota-reset/${Number(quotaTargetId)}`, { method: 'POST' }, token);
      setMessage({ type: 'success', text: result.message });
      setQuotaTargetId('');
    } catch (err: any) { setMessage({ type: 'error', text: err.message || 'Réinitialisation refusée.' }); }
    finally { setResettingQuota(false); }
  };

  // Reservation Details View Modal
  const [viewingReservation, setViewingReservation] = useState<any | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingCancelReservationId, setPendingCancelReservationId] = useState<number | null>(null);

  useBackableOverlay('biblio-reserve', showReserveModal, () => setShowReserveModal(false));
  useBackableOverlay('biblio-bulk', showBulkModal, () => setShowBulkModal(false));
  useBackableOverlay('biblio-details', Boolean(viewingReservation), () => setViewingReservation(null));

  useEffect(() => {
    const onRefresh = () => { void loadAllBoxesSchedule(); };
    window.addEventListener('campus:refresh-data', onRefresh);
    return () => window.removeEventListener('campus:refresh-data', onRefresh);
  }, [selectedDate, token]);

  // 19 hour blocks for visualization: 07h to 02h next day
  const hourBlocks = [
    { hour: 7, label: '07h00' },
    { hour: 8, label: '08h00' },
    { hour: 9, label: '09h00' },
    { hour: 10, label: '10h00' },
    { hour: 11, label: '11h00' },
    { hour: 12, label: '12h00' },
    { hour: 13, label: '13h00' },
    { hour: 14, label: '14h00' },
    { hour: 15, label: '15h00' },
    { hour: 16, label: '16h00' },
    { hour: 17, label: '17h00' },
    { hour: 18, label: '18h00' },
    { hour: 19, label: '19h00' },
    { hour: 20, label: '20h00' },
    { hour: 21, label: '21h00' },
    { hour: 22, label: '22h00' },
    { hour: 23, label: '23h00' },
    { hour: 0, label: '00h00' },
    { hour: 1, label: '01h00' },
  ];

  type MergedBiblioSession = {
    id: string;
    keys: string[];
    serviceDate: string;
    boxId: number;
    boxCode: string;
    startIso: string;
    endIso: string;
    startLabel: string;
    endLabel: string;
    hours: number;
  };

  const mergedSessions = React.useMemo<MergedBiblioSession[]>(() => {
    if (selectedKeys.length === 0) return [];
    const grouped = new Map<string, { serviceDate: string; boxId: number; indices: number[] }>();

    for (const key of selectedKeys) {
      const [serviceDate, boxIdStr, idxStr] = key.split('|');
      const boxId = Number(boxIdStr);
      const orderIdx = Number(idxStr);
      if (!serviceDate || !boxId || Number.isNaN(orderIdx) || orderIdx < 0 || orderIdx >= hourBlocks.length) continue;
      const gKey = `${serviceDate}|${boxId}`;
      const existing = grouped.get(gKey);
      if (existing) {
        if (!existing.indices.includes(orderIdx)) existing.indices.push(orderIdx);
      } else {
        grouped.set(gKey, { serviceDate, boxId, indices: [orderIdx] });
      }
    }

    const maxContiguous = isBiblioAdmin ? hourBlocks.length : settings.biblio_max_session_hours;
    const sessions: MergedBiblioSession[] = [];

    for (const { serviceDate, boxId, indices } of grouped.values()) {
      indices.sort((a, b) => a - b);
      const boxMeta =
        allBoxesSchedule.find((entry) => entry.box?.id === boxId)?.box ||
        boxesList.find((b) => b.id === boxId);
      const boxCode = boxMeta?.code || boxMeta?.name || `Box #${boxId}`;

      let runStart = indices[0];
      let runEnd = indices[0];
      let runKeys = [`${serviceDate}|${boxId}|${indices[0]}`];

      const pushRun = (firstIdx: number, lastIdx: number, keys: string[]) => {
        const startHour = hourBlocks[firstIdx].hour;
        const lastHour = hourBlocks[lastIdx].hour;
        const endHour = (lastHour + 1) % 24;
        const startDateActual = startHour < 7 ? nextDate(serviceDate) : serviceDate;
        const lastDateActual = lastHour < 7 ? nextDate(serviceDate) : serviceDate;
        const endDateActual = lastHour === 23 ? nextDate(lastDateActual) : lastDateActual;

        sessions.push({
          id: `${serviceDate}-${boxId}-${firstIdx}-${lastIdx}`,
          keys,
          serviceDate,
          boxId,
          boxCode,
          startIso: campusDateTimeToIso(startDateActual, String(startHour).padStart(2, '0') + ':00'),
          endIso: campusDateTimeToIso(endDateActual, String(endHour).padStart(2, '0') + ':00'),
          startLabel: `${String(startHour).padStart(2, '0')}h00`,
          endLabel: `${String(endHour).padStart(2, '0')}h00`,
          hours: lastIdx - firstIdx + 1,
        });
      };

      for (let i = 1; i < indices.length; i++) {
        const idx = indices[i];
        if (idx === runEnd + 1 && runKeys.length < maxContiguous) {
          runEnd = idx;
          runKeys.push(`${serviceDate}|${boxId}|${idx}`);
        } else {
          pushRun(runStart, runEnd, runKeys);
          runStart = idx;
          runEnd = idx;
          runKeys = [`${serviceDate}|${boxId}|${idx}`];
        }
      }
      pushRun(runStart, runEnd, runKeys);
    }

    return sessions.sort((a, b) => a.startIso.localeCompare(b.startIso) || a.boxCode.localeCompare(b.boxCode));
  }, [selectedKeys, allBoxesSchedule, boxesList, isBiblioAdmin, settings.biblio_max_session_hours]);

  const toggleCellKey = (cellKey: string) => {
    setMessage(null);
    setFormError(null);
    setSelectedKeys((prev) =>
      prev.includes(cellKey) ? prev.filter((k) => k !== cellKey) : [...prev, cellKey]
    );
  };

  const removeSessionKeys = (keys: string[]) => {
    setSelectedKeys((prev) => {
      const next = prev.filter((k) => !keys.includes(k));
      if (next.length === 0 && reserveFromGrid) {
        setShowReserveModal(false);
        setReserveFromGrid(false);
      }
      return next;
    });
  };

  useEffect(() => {
    loadAllBoxesSchedule();
    loadBoxes();
    if (token) loadStudents();
  }, [selectedDate, token]);

  const loadBoxes = async () => {
    try {
      const data = await apiRequest('/biblio/boxes');
      setBoxesList(data || []);
      if (data && data.length > 0 && !selectedBoxId) {
        setSelectedBoxId(data[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadStudents = async () => {
    try {
      const list = await apiRequest('/auth/students/list', {}, token);
      setAllStudents(list || []);
    } catch (e) {
      console.error(e);
    }
  };

  const loadAllBoxesSchedule = async () => {
    if (!token) { setAllBoxesSchedule([]); return; }
    setLoading(true);
    try {
      const data = await apiRequest(`/biblio/all-boxes-schedule?date=${selectedDate}`, {}, token);
      setAllBoxesSchedule(data.boxes || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePrevDay = () => {
    setSelectedDate(shiftDate(selectedDate, -1));
  };

  const handleNextDay = () => {
    setSelectedDate(shiftDate(selectedDate, 1));
  };

  const handleAddMember = (student: any) => {
    setFormError(null);
    if (selectedMembers.some((m) => m.id === student.id)) return;
    if (selectedMembers.length >= 5) {
      setFormError('Un box peut accueillir au maximum 6 personnes (vous + 5 camarades).');
      return;
    }
    setSelectedMembers([...selectedMembers, student]);
    setSearchQuery('');
  };

  const handleRemoveMember = (studentId: number) => {
    setFormError(null);
    setSelectedMembers(selectedMembers.filter((m) => m.id !== studentId));
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!token) {
      setFormError('Veuillez vous connecter pour réserver un box.');
      return;
    }

    if (!isBiblioAdmin && selectedMembers.length < settings.biblio_min_co_participants) {
      setFormError(`Veuillez désigner au moins ${settings.biblio_min_co_participants} autre(s) camarade(s) (${1 + settings.biblio_min_co_participants} à 6 élèves par box).`);
      return;
    }

    // Build ISO start and end
    const [startH, startM] = startTimeStr.split(':').map(Number);
    const [endH, endM] = endTimeStr.split(':').map(Number);

    setSubmitting(true);
    setMessage(null);

    try {
      const isBatchFromGrid = reserveFromGrid && mergedSessions.length > 0;
      const bodyPayload = isBatchFromGrid
        ? {
            slots: mergedSessions.map((s) => ({
              boxId: s.boxId,
              startTime: s.startIso,
              endTime: s.endIso,
            })),
            purpose,
            participantIds: selectedMembers.map((m) => m.id),
          }
        : {
            boxId: selectedBoxId,
            startTime: campusDateTimeToIso(resDate, startTimeStr),
            endTime: campusDateTimeToIso(endH < 7 && startH >= 7 ? nextDate(resDate) : resDate, endTimeStr),
            purpose,
            participantIds: selectedMembers.map((m) => m.id),
          };

      const res = await apiRequest(
        '/biblio/reserve',
        {
          method: 'POST',
          body: JSON.stringify(bodyPayload),
        },
        token
      );

      setMessage({ type: 'success', text: res.message });
      setShowReserveModal(false);
      setReserveFromGrid(false);
      setSelectedKeys([]);
      setSelectedMembers([]);
      setPurpose('');
      loadAllBoxesSchedule();
      refreshProfile();
    } catch (err: any) {
      setFormError(err.message || 'Erreur lors de la réservation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelReservation = (reservationId: number) => {
    setPendingCancelReservationId(reservationId);
  };

  const executeCancelReservation = async () => {
    if (!pendingCancelReservationId || !token) return;

    try {
      const withdraw = viewingReservation?.userId !== user?.id && !isBiblioAdmin;
      const res = await apiRequest(withdraw ? '/reservations/respond' : `/biblio/reservations/${pendingCancelReservationId}`, withdraw
        ? { method: 'POST', body: JSON.stringify({ reservationId: pendingCancelReservationId, decision: 'DECLINE' }) }
        : { method: 'DELETE' }, token);
      setMessage({ type: 'success', text: res.message });
      setPendingCancelReservationId(null);
      setViewingReservation(null);
      loadAllBoxesSchedule();
      refreshProfile();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de l’annulation.' });
      setPendingCancelReservationId(null);
    }
  };

  const handleBulkReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    setSubmittingBulk(true);
    setMessage(null);
    try {
      const res = await apiRequest(
        '/biblio/bulk-reserve',
        {
          method: 'POST',
          body: JSON.stringify({
            date: bulkDate,
            boxCount: bulkBoxCount,
            period: bulkPeriod,
            purpose: bulkPurpose,
          }),
        },
        token
      );

      setMessage({ type: 'success', text: res.message });
      setShowBulkModal(false);
      loadAllBoxesSchedule();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de la réservation groupée.' });
    } finally {
      setSubmittingBulk(false);
    }
  };

  const formattedDate = new Date(selectedDate + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {isBiblioAdmin && (
        <div className="bg-ecc-surface border border-ecc-border rounded-card p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[260px] max-w-md">
            <label className="block text-xs font-semibold text-ecc-navy mb-1.5" htmlFor="biblio-quota-user">
              Réinitialiser le quota Biblio d'un élève
            </label>
            <select
              id="biblio-quota-user"
              value={quotaTargetId}
              onChange={(e) => setQuotaTargetId(e.target.value)}
              className="w-full border border-ecc-border rounded-control px-3 py-2 text-xs bg-ecc-surface text-ecc-navy font-medium focus:outline-none focus:border-ecc-teal"
            >
              <option value="">Sélectionner un étudiant...</option>
              {allStudents
                .filter((s) => s.role === 'STUDENT')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName} ({s.email})
                  </option>
                ))}
            </select>
          </div>
          <button
            type="button"
            onClick={resetQuota}
            disabled={resettingQuota || !quotaTargetId}
            className="bg-ecc-navy hover:bg-ecc-teal disabled:opacity-50 text-white rounded-pill px-4 py-2 text-xs font-medium"
          >
            {resettingQuota ? 'Réinitialisation…' : 'Réinitialiser le quota'}
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-ecc-border gap-4">
        <div>
          <h1 className="font-display text-display-md text-ecc-navy tracking-editorial-sm flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-ecc-teal-dark" />
            BiblioBox
          </h1>
          <p className="text-xs text-ecc-muted mt-1">
            Boxes d’étude en groupe A101 à A108 • Horaires : <strong className="text-ecc-navy font-mono">07h00–02h00</strong> • Quota : <strong className="text-ecc-navy">{settings.biblio_weekly_limit_sessions} réservations/semaine, {settings.biblio_max_session_hours}h max par réservation</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isBiblioAdmin && (
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="bg-ecc-amber-tint hover:bg-ecc-amber hover:text-white text-ecc-amber border border-ecc-amber-border px-4 py-2 rounded-pill text-xs font-semibold flex items-center gap-1.5"
              title="Réservation administrative groupée avec gestion prioritaire des conflits"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Réservation Groupée (Admin)</span>
            </button>
          )}

          {mergedSessions.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedKeys([])}
                className="bg-ecc-surface hover:border-ecc-navy text-ecc-navy border border-ecc-border px-3.5 py-2 rounded-pill text-xs font-medium"
              >
                Effacer ({mergedSessions.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!token) {
                    setMessage({ type: 'error', text: 'Veuillez vous connecter pour réserver un box.' });
                    return;
                  }
                  setFormError(null);
                  setReserveFromGrid(true);
                  setShowReserveModal(true);
                }}
                className="bg-ecc-teal hover:bg-ecc-teal-dark text-white px-4 py-2 rounded-pill text-xs font-semibold flex items-center gap-1.5 hover:-translate-y-0.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Valider mes créneaux ({mergedSessions.length})</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!token) {
                  setMessage({ type: 'error', text: 'Veuillez vous connecter pour réserver un box.' });
                  return;
                }
                setFormError(null);
                setReserveFromGrid(false);
                setShowReserveModal(true);
              }}
              className="bg-ecc-teal hover:bg-ecc-teal-dark text-white px-4 py-2 rounded-pill text-xs font-medium flex items-center gap-1.5 hover:-translate-y-0.5"
            >
              <Plus className="w-4 h-4" />
              <span>Réserver un Box</span>
            </button>
          )}
        </div>
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-card font-medium flex items-center gap-2 text-xs border ${
            message.type === 'success'
              ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
              : 'bg-ecc-danger-tint text-ecc-danger border-ecc-danger-border'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          {message.text}
        </div>
      )}

      {/* Date Navigation & Calendar Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-ecc-surface p-3.5 rounded-card border border-ecc-border">
        <div className="text-xs text-ecc-navy-soft flex items-center gap-2">
          <Info className="w-4 h-4 text-ecc-teal-dark shrink-0" />
          <span>Cochez directement un ou plusieurs créneaux libres dans la grille, puis cliquez sur « Valider mes créneaux ».</span>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto bg-ecc-canvas px-3 py-1 rounded-pill border border-ecc-border">
          <Calendar className="w-4 h-4 text-ecc-teal-dark" />
          <span className="text-xs font-semibold text-ecc-navy capitalize min-w-[150px] text-center">
            {formattedDate}
          </span>
          <div className="flex items-center gap-1 border-l border-ecc-border pl-2">
            <button
              type="button"
              onClick={handlePrevDay}
              className="p-1 rounded-pill hover:bg-ecc-surface text-ecc-navy-soft hover:text-ecc-navy border border-ecc-border"
              title="Jour précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextDay}
              className="p-1 rounded-pill hover:bg-ecc-surface text-ecc-navy-soft hover:text-ecc-navy border border-ecc-border"
              title="Jour suivant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Selected Slots Summary Bar */}
      {mergedSessions.length > 0 && (
        <div className="bg-ecc-teal-tint border border-ecc-teal-border rounded-card p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-display font-bold text-ecc-navy uppercase tracking-wider text-[11px]">
              Sélection ({mergedSessions.length}) :
            </span>
            {mergedSessions.map((session) => (
              <span
                key={session.id}
                className="inline-flex items-center gap-1.5 bg-ecc-surface border border-ecc-teal-border text-ecc-navy px-2.5 py-1 rounded-pill text-[11px] font-medium"
              >
                <strong className="font-mono text-ecc-teal-dark">{session.boxCode}</strong>
                <span className="font-mono">
                  {session.startLabel}–{session.endLabel}
                </span>
                <span className="text-ecc-muted font-mono">({session.hours}h)</span>
                <button
                  type="button"
                  onClick={() => removeSessionKeys(session.keys)}
                  aria-label={`Retirer ${session.boxCode} ${session.startLabel}`}
                  className="text-ecc-muted hover:text-ecc-danger ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedKeys([])}
              className="px-3 py-1.5 border border-ecc-border bg-ecc-surface hover:border-ecc-navy text-ecc-navy rounded-pill text-xs font-medium"
            >
              Tout effacer
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setReserveFromGrid(true);
                setShowReserveModal(true);
              }}
              className="bg-ecc-teal hover:bg-ecc-teal-dark text-white px-4 py-1.5 rounded-pill text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Valider mes créneaux ({mergedSessions.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 8-COLUMN CALENDAR VIEW (DIRECT CHECKBOX SELECTION)       */}
      {/* ======================================================== */}
      <div className="bg-ecc-surface rounded-card border border-ecc-border overflow-x-auto">
        {!token ? (
          <div className="py-12 px-4 text-center text-ecc-navy-soft text-xs">
            Connectez-vous avec votre compte <strong className="text-ecc-navy">@centrale-casablanca.ma</strong> pour consulter la disponibilité des boxes A101 à A108 et cocher vos créneaux.
          </div>
        ) : loading ? (
          <div className="py-12 text-center text-ecc-muted font-mono text-xs">Chargement du planning des boxes...</div>
        ) : allBoxesSchedule.length === 0 ? (
          <div className="py-10 text-center text-ecc-muted text-xs">Aucun box configuré.</div>
        ) : (
          <table className="w-full table-fixed border-collapse text-left min-w-[850px]">
            <thead>
              <tr className="bg-ecc-navy text-white text-[11px] uppercase tracking-wider">
                <th className="p-3 border-r border-white/10 w-20 text-center">Heure</th>
                {allBoxesSchedule.map(({ box }) => (
                  <th key={box.id} className="p-3 border-r border-white/10 text-center last:border-r-0">
                    <span className="font-display font-bold block text-sm">{box.code || box.name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hourBlocks.map(({ hour, label }, orderIdx) => {
                const cellDate = hour < 7 ? nextDate(selectedDate) : selectedDate;
                const cellStart = campusDateTimeToIso(cellDate, String(hour).padStart(2, '0') + ':00');
                const cellEnd = new Date(new Date(cellStart).getTime() + 3600000).toISOString();
                const isPastCell = new Date(cellStart).getTime() <= Date.now();

                return (
                  <tr key={hour} className="border-b border-ecc-border hover:bg-ecc-canvas/60 last:border-b-0">
                    {/* Time Label */}
                    <td className="p-2.5 border-r border-ecc-border font-mono font-semibold text-center bg-ecc-canvas text-ecc-navy text-[11px]">
                      {label}
                    </td>

                    {/* Columns for each of the 8 boxes */}
                    {allBoxesSchedule.map(({ box, reservations }) => {
                      const currentRes = reservations?.find((r: any) => {
                        return r.startTime < cellEnd && r.endTime > cellStart;
                      });

                      const isMyRes = currentRes && currentRes.participants?.some((p: any) => p.id === user?.id);
                      const cellKey = `${selectedDate}|${box.id}|${orderIdx}`;
                      const isSelected = !currentRes && selectedKeys.includes(cellKey);

                      return (
                        <td
                          key={`${box.id}-${hour}`}
                          className="p-1.5 border-r border-ecc-border text-center align-middle last:border-r-0"
                        >
                          {currentRes ? (
                            <button
                              type="button"
                              onClick={() => setViewingReservation({ ...currentRes, boxName: box.name })}
                              className={`h-10 w-full px-2 py-1 rounded-control border flex flex-col items-center justify-center text-center overflow-hidden ${
                                isMyRes
                                  ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border hover:border-ecc-teal'
                                  : 'bg-ecc-canvas text-ecc-navy border-ecc-border hover:border-ecc-border-strong'
                              }`}
                            >
                              <span className="text-[11px] font-semibold leading-tight">Réservé</span>
                              <span
                                className={`truncate max-w-full text-[9px] leading-tight ${
                                  isMyRes ? 'text-ecc-teal-dark/80' : 'text-ecc-muted'
                                }`}
                              >
                                {currentRes.creatorName}
                              </span>
                            </button>
                          ) : isPastCell ? (
                            <div className="h-10 w-full flex items-center justify-center text-ecc-muted/50 text-[10px] font-mono select-none">
                              —
                            </div>
                          ) : box.status !== 'AVAILABLE' ? (
                            <div className="h-10 w-full flex items-center justify-center text-ecc-danger bg-ecc-danger-tint/70 border border-ecc-danger-border rounded-control text-[10px] font-semibold select-none">
                              Maintenance
                            </div>
                          ) : (
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isSelected}
                              aria-label={`Sélectionner ${box.code || box.name} ${label}`}
                              onClick={() => toggleCellKey(cellKey)}
                              className={`h-10 w-full px-2 rounded-control text-[11px] border flex items-center justify-center gap-1.5 cursor-pointer ${
                                isSelected
                                  ? 'bg-ecc-teal text-white border-ecc-teal font-semibold'
                                  : 'bg-ecc-surface hover:bg-ecc-teal-tint/50 text-ecc-navy-soft hover:text-ecc-navy border-dashed border-ecc-border hover:border-ecc-teal'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-3.5 h-3.5 rounded-control border flex items-center justify-center text-[9px] leading-none shrink-0 ${
                                  isSelected
                                    ? 'bg-white text-ecc-teal-dark border-white font-bold'
                                    : 'border-ecc-border bg-ecc-canvas'
                                }`}
                              >
                                {isSelected ? '✓' : ''}
                              </span>
                              <span>{isSelected ? 'Sélectionné' : 'Libre'}</span>
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ======================================================== */}
      {/* MODALE DE RÉSERVATION DÉDIÉE (AVEC MINUTE ET PARTICIPANTS)*/}
      {/* ======================================================== */}
      {showReserveModal && (
        <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-lg w-full border border-ecc-border overflow-hidden">
            <div className="bg-ecc-navy text-white px-6 py-4 flex items-center justify-between border-b border-ecc-navy-soft">
              <span className="font-display font-bold text-sm flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-ecc-teal" />
                Nouvelle Réservation de Box
              </span>
              <button type="button" onClick={() => setShowReserveModal(false)} className="text-white/70 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateReservation} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="p-3 bg-ecc-danger-tint border border-ecc-danger-border text-ecc-danger rounded-control font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="bg-ecc-canvas p-3 rounded-control border border-ecc-border text-ecc-navy-soft leading-relaxed text-[11px]">
                <strong className="text-ecc-navy">Règles de réservation :</strong> Les boxes sont ouverts de <strong>07h00 à 02h00</strong>. Durée max : <strong>{settings.biblio_max_session_hours}h</strong> par réservation (quota : <strong>{settings.biblio_weekly_limit_sessions} réservations/semaine</strong> par étudiant). Inscrivez entre <strong>{1 + settings.biblio_min_co_participants} et 6 étudiants</strong> (vous + au moins {settings.biblio_min_co_participants} camarade(s)). Tous reçoivent un e-mail (un seul par personne pour tout un lot) et <strong>une seule confirmation</strong> suffit pour valider la réservation.
              </div>

              {reserveFromGrid && mergedSessions.length > 0 ? (
                <div className="bg-ecc-teal-tint/60 border border-ecc-teal-border rounded-control p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ecc-navy">
                      Créneaux sélectionnés ({mergedSessions.length})
                    </span>
                    <span className="text-[11px] font-mono text-ecc-teal-dark">
                      {mergedSessions.reduce((sum, s) => sum + s.hours, 0)}h cochées
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {mergedSessions.map((session) => (
                      <span
                        key={session.id}
                        className="inline-flex items-center gap-1.5 bg-ecc-surface border border-ecc-teal-border text-ecc-navy px-2.5 py-1 rounded-pill text-[11px] font-medium"
                      >
                        <strong className="font-mono text-ecc-teal-dark">{session.boxCode}</strong>
                        <span className="font-mono">
                          {session.startLabel}–{session.endLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSessionKeys(session.keys)}
                          className="text-ecc-muted hover:text-ecc-danger"
                          aria-label={`Retirer ${session.boxCode} ${session.startLabel}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {/* Box Selection */}
                  <div>
                    <label className="block font-semibold text-ecc-navy mb-1.5">Box *</label>
                    <select
                      value={selectedBoxId}
                      onChange={(e) => setSelectedBoxId(Number(e.target.value))}
                      className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-medium bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                      required
                    >
                      {boxesList.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code || b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Date */}
                  <div>
                    <label className="block font-semibold text-ecc-navy mb-1.5">Date de la session *</label>
                    <input
                      type="date"
                      value={resDate}
                      onChange={(e) => setResDate(e.target.value)}
                      className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-medium bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                      required
                    />
                  </div>

                  {/* Times with minute precision */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-ecc-navy mb-1.5">
                        Heure de début (à la minute) *
                      </label>
                      <input
                        type="time"
                        value={startTimeStr}
                        onChange={(e) => setStartTimeStr(e.target.value)}
                        className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-mono font-semibold bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-ecc-navy mb-1.5">
                        Heure de fin (à la minute) *
                      </label>
                      <input
                        type="time"
                        value={endTimeStr}
                        onChange={(e) => setEndTimeStr(e.target.value)}
                        className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-mono font-semibold bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Purpose */}
              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">
                  Objectif / Motif de travail * (min 10 caractères)
                </label>
                <textarea
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="Ex : Révision partiels Automatique, préparation projet CentraleTech..."
                  rows={2}
                  className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  required
                  minLength={10}
                />
              </div>

              {/* Group members selector */}
              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5 flex items-center justify-between">
                  <span>Membres du groupe (sélectionnés en base) *</span>
                  <span className="text-[11px] font-mono text-ecc-muted font-normal">
                    {1 + selectedMembers.length} / 6 personnes
                  </span>
                </label>

                <div className="flex flex-wrap gap-1.5 mb-2">
                  <div className="bg-ecc-teal text-white px-2.5 py-1 rounded-pill text-[11px] font-medium">
                    {user?.firstName} {user?.lastName} (Vous - Initiateur)
                  </div>
                  {selectedMembers.map((m) => (
                    <div
                      key={m.id}
                      className="bg-ecc-canvas text-ecc-navy px-2.5 py-1 rounded-pill text-[11px] font-medium flex items-center gap-1.5 border border-ecc-border"
                    >
                      <span>{m.firstName} {m.lastName}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.id)}
                        className="text-ecc-muted hover:text-ecc-danger"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-ecc-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrer un camarade par nom ou e-mail..."
                    className="w-full pl-9 pr-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy placeholder:text-ecc-muted/70 text-xs focus:outline-none focus:border-ecc-teal"
                  />
                </div>

                <select
                  aria-label="Ajouter un membre du groupe"
                  onChange={(e) => {
                    const sid = Number(e.target.value);
                    if (!sid) return;
                    const student = allStudents.find((s) => s.id === sid);
                    if (student) handleAddMember(student);
                    e.target.value = '';
                  }}
                  className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-medium bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                >
                  <option value="">+ Ajouter un élève enregistré en base...</option>
                  {allStudents
                    .filter((s) => {
                      if (s.role !== 'STUDENT' || s.id === user?.id || selectedMembers.some((m) => m.id === s.id)) {
                        return false;
                      }
                      const q = searchQuery.trim().toLowerCase();
                      if (!q) return true;
                      return `${s.firstName} ${s.lastName} ${s.email}`.toLowerCase().includes(q);
                    })
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.firstName} {s.lastName} ({s.email})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setShowReserveModal(false)}
                  className="px-4 py-2 border border-ecc-border rounded-pill text-ecc-navy hover:border-ecc-navy font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-ecc-teal hover:bg-ecc-teal-dark text-white font-medium rounded-pill disabled:opacity-50"
                >
                  {submitting ? 'Réservation...' : 'Confirmer et envoyer les e-mails'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE DE RÉSERVATION ADMINISTRATIVE GROUPÉE (BULK)     */}
      {/* ======================================================== */}
      {showBulkModal && (
        <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-lg w-full border border-ecc-border overflow-hidden">
            <div className="bg-ecc-navy text-white px-6 py-4 flex items-center justify-between border-b border-ecc-navy-soft">
              <span className="font-display font-bold text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-ecc-teal" />
                Réservation Groupée Administrative (Prioritaire)
              </span>
              <button type="button" onClick={() => setShowBulkModal(false)} className="text-white/70 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBulkReserve} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              <div className="bg-ecc-amber-tint p-3 rounded-control border border-ecc-amber-border text-ecc-navy leading-relaxed text-[11px] flex gap-2.5 items-start">
                <ShieldAlert className="w-5 h-5 text-ecc-amber shrink-0 mt-0.5" />
                <div>
                  <strong className="text-ecc-amber">Priorité institutionnelle absolue :</strong> En cas de conflit avec une réservation étudiante déjà effectuée sur l'un de ces créneaux, celle-ci sera <strong>automatiquement annulée</strong> et un courriel d'information sera transmis aux étudiants concernés.
                </div>
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Date de la réservation groupée *</label>
                <input
                  type="date"
                  value={bulkDate}
                  onChange={(e) => setBulkDate(e.target.value)}
                  className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-medium bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Nombre de boxes à réserver *</label>
                <select
                  value={bulkBoxCount}
                  onChange={(e) => setBulkBoxCount(Number(e.target.value))}
                  className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-medium bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  required
                >
                  <option value={1}>1 Box (A101)</option>
                  <option value={2}>2 Boxes (A101, A102)</option>
                  <option value={3}>3 Boxes (A101 à A103)</option>
                  <option value={4}>4 Boxes (A101 à A104 - Demi-capacité)</option>
                  <option value={5}>5 Boxes (A101 à A105)</option>
                  <option value={6}>6 Boxes (A101 à A106)</option>
                  <option value={7}>7 Boxes (A101 à A107)</option>
                  <option value={8}>8 Boxes (A101 à A108 - Totalité des boxes)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-2">Période horaire *</label>
                <div className="space-y-2">
                  {[
                    { value: 'ALL_DAY' as const, title: 'Toute la journée', desc: 'De 07h00 à 02h00 (lendemain)' },
                    { value: 'MORNING' as const, title: 'Matin uniquement', desc: 'De 08h00 à 12h00' },
                    { value: 'AFTERNOON' as const, title: 'Après-midi uniquement', desc: 'De 14h00 à 18h00' },
                    { value: 'EVENING' as const, title: 'Soirée uniquement', desc: 'De 18h00 à 22h00' },
                  ].map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-start gap-2.5 p-3 rounded-control border cursor-pointer ${
                        bulkPeriod === opt.value
                          ? 'bg-ecc-teal-tint border-ecc-teal-border text-ecc-navy font-semibold'
                          : 'bg-ecc-surface border-ecc-border text-ecc-navy-soft hover:border-ecc-border-strong'
                      }`}
                    >
                      <input
                        type="radio"
                        name="bulkPeriod"
                        value={opt.value}
                        checked={bulkPeriod === opt.value}
                        onChange={() => setBulkPeriod(opt.value)}
                        className="mt-0.5 accent-ecc-teal"
                      />
                      <div>
                        <span className="block text-xs">{opt.title}</span>
                        <span className="text-[11px] font-normal text-ecc-muted block">{opt.desc}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">
                  Motif administratif / Intitulé de la réquisition *
                </label>
                <input
                  type="text"
                  value={bulkPurpose}
                  onChange={(e) => setBulkPurpose(e.target.value)}
                  placeholder="Ex : Jurys PFE, Entretiens oraux, Sessions d'orientation..."
                  className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-medium bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 border border-ecc-border rounded-pill text-ecc-navy hover:border-ecc-navy font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submittingBulk}
                  className="px-5 py-2 bg-ecc-navy hover:bg-ecc-teal text-white font-medium rounded-pill flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{submittingBulk ? 'Enregistrement...' : 'Valider la réservation groupée'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE D'AFFICHAGE DU DÉTAIL D'UNE RÉSERVATION           */}
      {/* ======================================================== */}
      {viewingReservation && (
        <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-md w-full border border-ecc-border overflow-hidden text-xs">
            <div className="bg-ecc-navy text-white px-5 py-3.5 flex items-center justify-between border-b border-ecc-navy-soft">
              <span className="font-display font-bold flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-ecc-teal" />
                Détail de la Réservation — {viewingReservation.boxName}
              </span>
              <button type="button" onClick={() => setViewingReservation(null)} className="text-white/70 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-ecc-navy">
              <div className="bg-ecc-canvas p-3 rounded-control border border-ecc-border space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-ecc-muted">Horaires :</span>
                  <span className="font-semibold font-mono">
                    {new Date(viewingReservation.startTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })} - {new Date(viewingReservation.endTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ecc-muted">Demandeur :</span>
                  <span className="font-semibold">{viewingReservation.creatorName}</span>
                </div>
                <div>
                  <span className="text-ecc-muted block">Objectif :</span>
                  <span className="font-medium text-ecc-navy">{viewingReservation.purpose}</span>
                </div>
              </div>

              <div>
                <span className="font-semibold text-ecc-navy block mb-1.5">Membres du groupe :</span>
                <div className="space-y-1.5">
                  {viewingReservation.participants?.map((p: any) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between p-2 rounded-control bg-ecc-canvas border border-ecc-border text-[11px]"
                    >
                      <span className="font-medium">{p.name}</span>
                      <span
                        className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border ${
                          p.status === 'CONFIRMED'
                            ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                            : 'bg-ecc-amber-tint text-ecc-amber border-ecc-amber-border'
                        }`}
                      >
                        {p.status === 'CONFIRMED' ? 'Confirmé' : 'En attente'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setViewingReservation(null)}
                  className="px-4 py-1.5 rounded-pill border border-ecc-border hover:border-ecc-navy font-medium text-ecc-navy"
                >
                  Fermer
                </button>
                {(isBiblioAdmin || viewingReservation.participants?.some((p: any) => p.id === user?.id)) && (
                  <button
                    type="button"
                    onClick={() => handleCancelReservation(viewingReservation.id)}
                    className="px-4 py-1.5 rounded-pill bg-ecc-danger hover:opacity-90 text-white font-medium flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Annuler cette réservation</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE DE CONFIRMATION D'ANNULATION EN SITE (IN-APP)     */}
      {/* ======================================================== */}
      {pendingCancelReservationId && (
        <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-sm w-full border border-ecc-border overflow-hidden text-xs">
            <div className="bg-ecc-danger text-white px-5 py-3.5 flex items-center justify-between">
              <span className="font-display font-bold flex items-center gap-1.5">
                <Trash2 className="w-4 h-4" />
                Confirmer l'annulation du Box
              </span>
              <button type="button" onClick={() => setPendingCancelReservationId(null)} className="text-white/80 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-ecc-navy">
              <p className="leading-relaxed">
                Êtes-vous sûr de vouloir <strong>annuler</strong> cette réservation de box ? Les quotas de tous les membres seront immédiatement restitués.
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setPendingCancelReservationId(null)}
                  className="px-4 py-1.5 rounded-pill border border-ecc-border hover:border-ecc-navy font-medium text-ecc-navy"
                >
                  Retour
                </button>
                <button
                  type="button"
                  onClick={executeCancelReservation}
                  className="px-4 py-1.5 rounded-pill bg-ecc-danger hover:opacity-90 text-white font-medium"
                >
                  Confirmer l'annulation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
