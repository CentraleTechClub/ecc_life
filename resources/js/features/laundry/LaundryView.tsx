import { campusDate, campusClock, campusDateTimeToIso, nextDate, shiftDate, roomApprovalStatus } from '../../lib/campusTime';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import { apiRequest } from '../../lib/api';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import {
  Shirt,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  HelpCircle,
} from 'lucide-react';

export const LaundryView: React.FC = () => {
  const { user, token, refreshProfile } = useAuth();
  const { settings } = usePlatformSettings();
  const isLaundryAdmin = ['LAUNDRY_ADMIN', 'PLATFORM_ADMIN'].includes(user?.role || '');
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSite = (searchParams.get('site') || '').toUpperCase();
  const selectedSite: 'OMNISPORTS' | 'PENTHOUSE' = rawSite === 'PENTHOUSE' || rawSite === 'PE' ? 'PENTHOUSE' : 'OMNISPORTS';
  const setSelectedSite = (site: 'OMNISPORTS' | 'PENTHOUSE') => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('site', site);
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
  const [groupSchedule, setGroupSchedule] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // In-app Confirmation Modal State
  const [pendingBooking, setPendingBooking] = useState<{ machine: any; slot: any } | null>(null);
  const [pendingCancelId, setPendingCancelId] = useState<number | null>(null);
  useBackableOverlay('laundry-confirm', Boolean(pendingBooking), () => setPendingBooking(null));
  useBackableOverlay('laundry-cancel', pendingCancelId !== null, () => setPendingCancelId(null));

  useEffect(() => {
    const onRefresh = () => { void loadGroupSchedule(); };
    window.addEventListener('campus:refresh-data', onRefresh);
    return () => window.removeEventListener('campus:refresh-data', onRefresh);
  }, [selectedSite, selectedDate, token]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [quotaTargetId, setQuotaTargetId] = useState('');
  const [resettingQuota, setResettingQuota] = useState(false);

  useEffect(() => {
    if (token && isLaundryAdmin) {
      apiRequest('/auth/students/list', {}, token)
        .then((list) => setAllStudents(list || []))
        .catch(() => {});
    }
  }, [token, isLaundryAdmin]);

  useEffect(() => {
    loadGroupSchedule();
  }, [selectedSite, selectedDate, token]);

  const loadGroupSchedule = async () => {
    if (!token) { setGroupSchedule([]); return; }
    setLoading(true);
    try {
      const data = await apiRequest(`/laundry/group-schedule?group=${selectedSite}&date=${selectedDate}`, {}, token);
      setGroupSchedule(data.machines || []);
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

  const resetQuota = async () => {
    if (!token || !quotaTargetId.trim()) return;
    setResettingQuota(true);
    try {
      const result = await apiRequest(`/laundry/quota-reset/${Number(quotaTargetId)}`, { method: 'POST' }, token);
      setMessage({ type: 'success', text: result.message });
      setQuotaTargetId('');
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Réinitialisation refusée.' });
    } finally { setResettingQuota(false); }
  };

  const confirmBooking = async () => {
    if (!pendingBooking || !token) return;
    const { machine, slot } = pendingBooking;

    setSubmitting(true);
    setMessage(null);

    try {
      const res = await apiRequest(
        '/laundry/reserve',
        {
          method: 'POST',
          body: JSON.stringify({
            machineId: machine.id,
            startTime: slot.startTime,
            endTime: slot.endTime,
          }),
        },
        token
      );

      setMessage({ type: 'success', text: res.message });
      setPendingBooking(null);
      loadGroupSchedule();
      refreshProfile();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de la réservation.' });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancel = async () => {
    if (!pendingCancelId || !token) return;

    try {
      const res = await apiRequest(`/laundry/reservations/${pendingCancelId}`, { method: 'DELETE' }, token);
      setMessage({ type: 'success', text: res.message });
      setPendingCancelId(null);
      loadGroupSchedule();
      refreshProfile();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de l’annulation.' });
    }
  };

  // 17 hourly time slots from 07h to 23h
  const hoursList = Array.from({ length: 17 }, (_, i) => {
    const h = i + 7;
    const label = `${String(h).padStart(2, '0')}:00 - ${String(h + 1).padStart(2, '0')}:00`;
    return { startHour: h, label };
  });

  const formattedDate = new Date(selectedDate + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {isLaundryAdmin && (
        <div className="bg-ecc-surface border border-ecc-border rounded-card p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[260px] max-w-md">
            <label className="block text-xs font-semibold text-ecc-navy mb-1.5" htmlFor="laundry-quota-user">
              Réinitialiser le quota Laverie d'un élève
            </label>
            <select
              id="laundry-quota-user"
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-ecc-border gap-3">
        <div>
          <h1 className="font-display text-display-md text-ecc-navy tracking-editorial-sm flex items-center gap-2.5">
            <Shirt className="w-6 h-6 text-ecc-teal-dark" />
            Laundry
          </h1>
          <p className="text-xs text-ecc-muted mt-1">
            Forfait : <strong className="text-ecc-navy">{settings.laundry_weekly_limit_hours} heures par semaine</strong> par résident.
          </p>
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

      {/* Site Selection Tabs + Date Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Sites OM vs PE */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedSite('OMNISPORTS')}
            className={`px-4 py-2 rounded-pill text-xs font-medium border ${
              selectedSite === 'OMNISPORTS'
                ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
            }`}
          >
            Omnisports — OM (6 machines)
          </button>
          <button
            type="button"
            onClick={() => setSelectedSite('PENTHOUSE')}
            className={`px-4 py-2 rounded-pill text-xs font-medium border ${
              selectedSite === 'PENTHOUSE'
                ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
            }`}
          >
            Penthouse — PE (7 machines)
          </button>
        </div>

        {/* Date Navigation */}
        <div className="flex items-center gap-2 bg-ecc-surface px-3.5 py-1.5 rounded-pill border border-ecc-border self-start sm:self-auto">
          <Calendar className="w-4 h-4 text-ecc-teal-dark" />
          <span className="text-xs font-semibold text-ecc-navy capitalize min-w-[150px] text-center">
            {formattedDate}
          </span>
          <div className="flex items-center gap-1 border-l border-ecc-border pl-2">
            <button
              type="button"
              onClick={handlePrevDay}
              className="p-1 rounded-pill hover:bg-ecc-canvas text-ecc-navy-soft hover:text-ecc-navy border border-ecc-border"
              title="Jour précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextDay}
              className="p-1 rounded-pill hover:bg-ecc-canvas text-ecc-navy-soft hover:text-ecc-navy border border-ecc-border"
              title="Jour suivant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* CALENDRIER EN COLONNES DES MACHINES DU SITE             */}
      {/* ======================================================== */}
      <div className="bg-ecc-surface rounded-card border border-ecc-border overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-ecc-muted font-mono text-xs">Chargement du calendrier des machines...</div>
        ) : groupSchedule.length === 0 ? (
          <div className="py-10 text-center text-ecc-muted text-xs">Aucune machine trouvée pour ce site.</div>
        ) : (
          <table className="w-full border-collapse text-left min-w-[750px]">
            <thead>
              <tr className="bg-ecc-navy text-white text-[11px] uppercase tracking-wider">
                <th className="p-3 border-r border-white/10 w-28 text-center">Créneau</th>
                {groupSchedule.map(({ machine }) => (
                  <th key={machine.id} className="p-3 border-r border-white/10 text-center last:border-r-0">
                    <span className="font-display font-bold block text-sm">{machine.code}</span>
                    <span className="text-[10px] text-white/70 font-normal normal-case">
                      {machine.code.startsWith('SL') ? 'Sèche-linge' : 'Lave-linge'}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hoursList.map(({ startHour, label }) => {
                return (
                  <tr key={startHour} className="border-b border-ecc-border hover:bg-ecc-canvas/60 last:border-b-0">
                    {/* Time Slot Column */}
                    <td className="p-2.5 border-r border-ecc-border font-mono font-semibold text-center bg-ecc-canvas text-ecc-navy text-[11px]">
                      {label}
                    </td>

                    {/* Columns for each machine */}
                    {groupSchedule.map(({ machine, slots }) => {
                      const slot = slots?.[startHour - 7];
                      const isBooked = !slot?.isAvailable && !slot?.isPast && slot?.booking;
                      const isPast = slot?.isPast;
                      const isMyBooking = slot?.booking?.userId === user?.id;

                      return (
                        <td key={`${machine.id}-${startHour}`} className="p-1.5 border-r border-ecc-border text-center align-middle last:border-r-0">
                          {isPast ? (
                            <span className="text-ecc-muted/60 text-[10px] font-mono">Passé</span>
                          ) : isBooked ? (
                            isMyBooking ? (
                              <div className="bg-ecc-danger-tint border border-ecc-danger-border text-ecc-danger p-1.5 rounded-control space-y-1">
                                <span className="block text-[9px] font-semibold uppercase tracking-wider">Réservé par vous</span>
                                <button
                                  type="button"
                                  onClick={() => setPendingCancelId(slot.booking.id)}
                                  className="w-full bg-ecc-danger hover:opacity-90 text-white font-semibold text-[10px] py-1 px-2 rounded-pill uppercase tracking-wide"
                                >
                                  CANCEL
                                </button>
                              </div>
                            ) : (
                              <div className="bg-ecc-canvas text-ecc-muted py-1.5 px-2 rounded-pill text-[11px] font-medium border border-ecc-border inline-block">
                                Réservé
                              </div>
                            )
                          ) : machine.status !== 'AVAILABLE' ? (
                            <span className="inline-block bg-ecc-danger-tint text-ecc-danger border border-ecc-danger-border py-1 px-2 rounded-pill text-[10px] font-semibold">
                              Maintenance
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (!token) {
                                  setMessage({ type: 'error', text: 'Veuillez vous connecter pour réserver.' });
                                  return;
                                }
                                setPendingBooking({ machine, slot });
                              }}
                              className="w-full bg-ecc-teal-tint hover:bg-ecc-teal hover:text-white text-ecc-teal-dark font-semibold border border-ecc-teal-border hover:border-ecc-teal rounded-pill py-1 px-2.5 text-[11px]"
                            >
                              + Libre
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
      {/* IN-APP CONFIRMATION MODAL FOR RESERVING                  */}
      {/* ======================================================== */}
      {pendingBooking && (
        <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-sm w-full border border-ecc-border overflow-hidden">
            <div className="bg-ecc-navy text-white px-5 py-3.5 flex items-center justify-between border-b border-ecc-navy-soft">
              <span className="font-display font-bold text-xs flex items-center gap-1.5">
                <Shirt className="w-4 h-4 text-ecc-teal" />
                Confirmation de Réservation
              </span>
              <button type="button" onClick={() => setPendingBooking(null)} className="text-white/70 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-ecc-navy">
              <p className="leading-relaxed">
                Confirmer la réservation du créneau <strong className="font-mono">{pendingBooking.slot.hour}</strong> sur la machine{' '}
                <strong>{pendingBooking.machine.name}</strong> ({selectedSite === 'OMNISPORTS' ? 'Omnisports' : 'Penthouse'}) ?
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setPendingBooking(null)}
                  className="px-4 py-1.5 rounded-pill border border-ecc-border hover:border-ecc-navy font-medium text-ecc-navy"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={confirmBooking}
                  className="px-4 py-1.5 rounded-pill bg-ecc-teal hover:bg-ecc-teal-dark text-white font-medium disabled:opacity-50"
                >
                  {submitting ? 'Validation...' : 'OK'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* IN-APP CONFIRMATION MODAL FOR CANCELLING                 */}
      {/* ======================================================== */}
      {pendingCancelId && (
        <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-ecc-surface rounded-card max-w-sm w-full border border-ecc-border overflow-hidden">
            <div className="bg-ecc-danger text-white px-5 py-3.5 flex items-center justify-between">
              <span className="font-display font-bold text-xs flex items-center gap-1.5">
                <Trash2 className="w-4 h-4" />
                Annulation de Réservation
              </span>
              <button type="button" onClick={() => setPendingCancelId(null)} className="text-white/80 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-ecc-navy">
              <p className="leading-relaxed">
                Êtes-vous sûr de vouloir <strong>annuler</strong> cette réservation ? Votre crédit d'heures sera immédiatement restitué.
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-ecc-border">
                <button
                  type="button"
                  onClick={() => setPendingCancelId(null)}
                  className="px-4 py-1.5 rounded-pill border border-ecc-border hover:border-ecc-navy font-medium text-ecc-navy"
                >
                  Retour
                </button>
                <button
                  type="button"
                  onClick={confirmCancel}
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
