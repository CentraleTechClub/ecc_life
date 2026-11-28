import { campusDate, campusClock, campusDateTimeToIso, nextDate, shiftDate, roomApprovalStatus } from '../../lib/campusTime';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import { canReviewMusic } from '../../lib/permissions';
import { isBdsUser } from '../../lib/initialData';
import { apiRequest } from '../../lib/api';
import {
  Trophy,
  Users,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Music,
  Plus,
  UserPlus,
  UserMinus,
  Lock,
  Globe,
  ChevronLeft,
  ChevronRight,
  Phone,
  Radio,
  FileCheck2,
  X,
  MessageCircle,
} from 'lucide-react';

export const SportsView: React.FC = () => {
  const { user, token, refreshProfile } = useAuth();
  const { settings } = usePlatformSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const canApproveMusic = canReviewMusic(user?.role);
  const [facilities, setFacilities] = useState<any[]>([]);
  const selectedFacilityId = Number(searchParams.get('facility')) || 0;
  const setSelectedFacilityId = (id: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('facility', String(id));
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
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Common Reservation Form State
  const [title, setTitle] = useState('Entraînement / Match');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('20:00');
  const [isOpenSession, setIsOpenSession] = useState(true);
  const [selectedParticipants, setSelectedParticipants] = useState<any[]>([]);

  // Music Room specific state from Fiche de réservation
  const [contactPhone, setContactPhone] = useState('+212 6 ');
  const [activityType, setActivityType] = useState<'REPETITION' | 'COURS' | 'PERFORMANCE'>('REPETITION');
  const [selectedEquipments, setSelectedEquipments] = useState<string[]>(['Piano', 'Batterie']);
  const [submitting, setSubmitting] = useState(false);

  const MUSIC_EQUIPMENTS = ['Piano', 'Batterie', 'Basse', 'Table de mixage', 'Microphones', 'Guitare', 'Amplis'];

  useEffect(() => {
    loadFacilities();
    if (token) loadStudents();
  }, [token]);

  useEffect(() => {
    if (selectedFacilityId) {
      loadSchedule(selectedFacilityId, selectedDate);
    }
  }, [selectedFacilityId, selectedDate, token]);

  const loadFacilities = async () => {
    try {
      const data = await apiRequest('/sports/facilities');
      setFacilities(data || []);
      if (data && data.length > 0 && !selectedFacilityId) {
        setSelectedFacilityId(data[0].id);
      }
    } catch (err) {
      console.error(err);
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

  const loadSchedule = async (facilityId: number, dateStr: string) => {
    if (!token) { setSchedule(null); return; }
    setLoading(true);
    try {
      const data = await apiRequest(`/sports/facilities/${facilityId}/schedule?date=${dateStr}`, {}, token);
      setSchedule(data);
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

  const currentFacility =
    facilities.find((f) => f.id === selectedFacilityId) ||
    facilities[0] || { id: 0, name: 'Installation sportive', type: 'SPORT' };
  const isMusic = currentFacility?.type === 'MUSIC';

  const handleToggleEquipment = (eq: string) => {
    if (selectedEquipments.includes(eq)) {
      setSelectedEquipments(selectedEquipments.filter((item) => item !== eq));
    } else {
      setSelectedEquipments([...selectedEquipments, eq]);
    }
  };

  const handleAddParticipant = (student: any) => {
    if (selectedParticipants.some((p) => p.id === student.id)) return;
    setSelectedParticipants([...selectedParticipants, student]);
  };

  const handleRemoveParticipant = (studentId: number) => {
    setSelectedParticipants(selectedParticipants.filter((p) => p.id !== studentId));
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!token) {
      setFormError('Veuillez vous connecter pour réserver un créneau.');
      return;
    }

    if (!isMusic && !isBdsUser(user, settings.sports_priority_emails) && !isOpenSession && selectedParticipants.length < settings.sport_private_min_co_participants) {
      setFormError(`Une réservation fermée nécessite de désigner au moins ${settings.sport_private_min_co_participants} autre(s) participant(s) en base.`);
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      const startIso = campusDateTimeToIso(selectedDate, startTime);
      const endDateStr = endTime === '00:00' && startTime !== '00:00' ? nextDate(selectedDate) : selectedDate;
      const endIso = campusDateTimeToIso(endDateStr, endTime);
      const res = await apiRequest(
        '/sports/sessions',
        {
          method: 'POST',
          body: JSON.stringify({
            facilityId: selectedFacilityId,
            startTime: startIso,
            endTime: endIso,
            title: isMusic ? `Session Musique — ${activityType}` : title,
            isOpenSession: isMusic ? false : isOpenSession, // No open session for music room
            participantIds: selectedParticipants.map((p) => p.id),
            contactPhone: isMusic ? contactPhone : undefined,
            activityType: isMusic ? activityType : undefined,
            equipments: isMusic ? selectedEquipments : undefined,
          }),
        },
        token
      );

      setMessage({ type: 'success', text: res.message });
      setSelectedParticipants([]);
      loadSchedule(selectedFacilityId, selectedDate);
    } catch (err: any) {
      setFormError(err.message || 'Erreur lors de la réservation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSession = async (sessionId: number) => {
    if (!token) {
      setMessage({ type: 'error', text: 'Veuillez vous connecter pour rejoindre une session.' });
      return;
    }

    try {
      const res = await apiRequest(`/sports/sessions/${sessionId}/join`, { method: 'POST' }, token);
      setMessage({ type: 'success', text: res.message });
      loadSchedule(selectedFacilityId, selectedDate);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Impossible de rejoindre la session.' });
    }
  };

  const handleCancelSession = async (id: number) => {
    try {
      const res = await apiRequest(`/reservations/${id}/cancel`, { method: 'POST' }, token);
      setMessage({ type: 'success', text: res.message });
      loadSchedule(selectedFacilityId, selectedDate);
      refreshProfile();
    } catch (err: any) { setMessage({ type: 'error', text: err.message }); }
  };

  const handleLeaveSession = async (sessionId: number) => {
    try {
      const res = await apiRequest(`/sports/sessions/${sessionId}/leave`, { method: 'POST' }, token);
      setMessage({ type: 'success', text: res.message });
      loadSchedule(selectedFacilityId, selectedDate);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Impossible de se désinscrire.' });
    }
  };

  const handleApproveMusic = async (sessionId: number) => {
    try {
      const res = await apiRequest(`/sports/music-approve/${sessionId}`, { method: 'POST' }, token);
      setMessage({ type: 'success', text: res.message });
      loadSchedule(selectedFacilityId, selectedDate);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erreur lors de la validation.' });
    }
  };

  let formattedDate = selectedDate;
  try {
    const d = new Date(selectedDate + 'T00:00:00');
    if (!isNaN(d.getTime())) {
      formattedDate = d.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
  } catch {
    formattedDate = selectedDate;
  }

  const formatSessionTime = (iso: string) => {
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6">
      {/* Exact Single Title as Requested */}
      <div className="border-b border-ecc-border pb-4">
        <h1 className="font-display text-display-md text-ecc-navy tracking-editorial-sm">
          Réservation du terrain de foot, du omnisport et de la salle de musique
        </h1>
      </div>

      {/* BDS Admin Priority Indicator */}
      {isBdsUser(user, settings.sports_priority_emails) && (
        <div className="bg-ecc-amber-tint border border-ecc-amber-border rounded-card p-4 text-ecc-navy text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <Trophy className="w-4 h-4 text-ecc-amber shrink-0 mt-0.5 sm:mt-0" />
            <span className="font-medium leading-relaxed">
              <strong className="text-ecc-amber">Privilège Administrateur BDS :</strong> Vos réservations sur le Terrain de Foot et l'Omnisport sont prioritaires et remplacent automatiquement tout créneau existant (avec notification automatique de tous les participants concernés).
            </span>
          </div>
          <span className="bg-ecc-surface text-ecc-amber border border-ecc-amber-border font-semibold text-[10px] uppercase px-2.5 py-1 rounded-pill tracking-wider shrink-0 self-start sm:self-auto">
            Admin BDS Prioritaire
          </span>
        </div>
      )}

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

      {/* Facility Selection Tabs & Date Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {facilities.map((fac) => {
            const isSelected = fac.id === selectedFacilityId;
            return (
              <button
                key={fac.id}
                type="button"
                onClick={() => setSelectedFacilityId(fac.id)}
                className={`px-4 py-2 rounded-pill text-xs font-medium border ${
                  isSelected
                    ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                    : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
                }`}
              >
                {fac.name}
              </button>
            );
          })}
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* ======================================================== */}
        {/* PLANNING DU JOUR                                         */}
        {/* ======================================================== */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-ecc-surface rounded-card border border-ecc-border p-5">
            <h3 className="font-display font-bold text-ecc-navy text-sm mb-4 pb-3 border-b border-ecc-border flex items-center justify-between gap-2">
              <span>{isMusic ? 'Répétitions & Sessions Musique le' : 'Sessions programmées le'} {formattedDate}</span>
              <span className="text-[11px] font-mono font-medium text-ecc-muted px-2.5 py-0.5 rounded-pill bg-ecc-canvas border border-ecc-border">
                {(schedule?.sessions || []).length} {isMusic ? 'créneau(x)' : 'session(s)'}
              </span>
            </h3>

            {loading ? (
              <div className="py-12 text-center text-ecc-muted font-mono text-xs">Chargement du planning...</div>
            ) : (!schedule || !schedule.sessions || schedule.sessions.length === 0) ? (
              <div className="py-12 text-center text-ecc-muted text-xs bg-ecc-canvas rounded-control border border-dashed border-ecc-border">
                {isMusic
                  ? 'Aucune répétition réservée pour la salle de musique à cette date. La salle est entièrement libre.'
                  : "Aucune session réservée pour cette date. L'installation est entièrement libre."}
              </div>
            ) : (
              <div className="space-y-3">
                {(schedule.sessions || []).map((sess: any) => {
                  const participants = sess.participants || [];
                  const isParticipant = participants.some((p: any) => p.id === user?.id);
                  const isOrganizer = sess.organizerId === user?.id;

                  return (
                    <div
                      key={sess.id}
                      className="border border-ecc-border hover:border-ecc-border-strong rounded-card p-4 bg-ecc-surface space-y-3 text-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-ecc-border pb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display font-bold text-ecc-navy text-sm">{sess.title}</span>
                          {isMusic ? (
                            <span className="bg-ecc-canvas text-ecc-navy text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border border-ecc-border flex items-center gap-1">
                              <Music className="w-3 h-3 text-ecc-teal-dark" /> Session Musique ({sess.activityType || 'Répétition'})
                            </span>
                          ) : sess.isOpenSession ? (
                            <span className="bg-ecc-teal-tint text-ecc-teal-dark text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border border-ecc-teal-border flex items-center gap-1">
                              <Globe className="w-3 h-3" /> Match Ouvert
                            </span>
                          ) : (
                            <span className="bg-ecc-canvas text-ecc-navy-soft text-[10px] font-semibold px-2.5 py-0.5 rounded-pill border border-ecc-border flex items-center gap-1">
                              <Lock className="w-3 h-3" /> Session Privée
                            </span>
                          )}
                        </div>

                        <div className="font-mono text-ecc-navy font-semibold bg-ecc-canvas px-2.5 py-1 rounded-pill border border-ecc-border self-start sm:self-auto">
                          {formatSessionTime(sess.startTime)} - {formatSessionTime(sess.endTime)}
                        </div>
                      </div>

                      {/* Music status & whatsapp key message */}
                      {isMusic && (
                        <div className="bg-ecc-amber-tint/70 p-3 rounded-control border border-ecc-amber-border text-[11px] text-ecc-navy space-y-2">
                          <div className="flex justify-between items-center gap-2 flex-wrap">
                            <span className="text-ecc-navy-soft">Statut d'approbation {settings.music_manager_name} :</span>
                            <span
                              className={`font-semibold px-2.5 py-0.5 rounded-pill border text-[10px] ${
                                sess.status === 'CONFIRMED'
                                  ? 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                                  : 'bg-ecc-surface text-ecc-amber border-ecc-amber-border'
                              }`}
                            >
                              {sess.status === 'CONFIRMED' ? 'Validée' : 'En attente de confirmation'}
                            </span>
                          </div>
                          {sess.status === 'CONFIRMED' && (
                            <div className="text-ecc-navy font-medium bg-ecc-teal-tint p-2.5 rounded-control border border-ecc-teal-border flex items-center gap-2">
                              <MessageCircle className="w-4 h-4 text-ecc-teal-dark shrink-0" />
                              {settings.music_whatsapp_phone ? (
                                <span>Pour récupérer les clés auprès du responsable, envoyez un message WhatsApp au <strong className="font-mono">{settings.music_whatsapp_phone}</strong>.</span>
                              ) : (
                                <span>{sess.keyPickupInstructions || settings.music_default_pickup_note || `Pour récupérer les clés, contactez ${settings.music_manager_name}.`}</span>
                              )}
                            </div>
                          )}
                          {canApproveMusic && sess.status === 'PENDING_CAMPUS' && (
                            <button
                              type="button"
                              onClick={() => handleApproveMusic(sess.id)}
                              className="bg-ecc-teal hover:bg-ecc-teal-dark text-white px-3.5 py-1.5 rounded-pill text-xs font-medium"
                            >
                              Approuver cette réservation de musique
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {isOrganizer && (
                          <button
                            type="button"
                            onClick={() => handleCancelSession(sess.id)}
                            className="text-ecc-danger bg-ecc-danger-tint hover:opacity-90 border border-ecc-danger-border rounded-pill px-3 py-1 font-medium"
                          >
                            Annuler ma réservation
                          </button>
                        )}
                        {!sess.isOpenSession && isParticipant && !isOrganizer && (
                          <button
                            type="button"
                            onClick={() => handleLeaveSession(sess.id)}
                            className="text-ecc-danger bg-ecc-danger-tint hover:opacity-90 border border-ecc-danger-border rounded-pill px-3 py-1 font-medium"
                          >
                            Retirer ma participation
                          </button>
                        )}
                      </div>

                      {/* Open Match Participants joining */}
                      {sess.isOpenSession && (
                        <div className="flex items-center justify-between pt-2 border-t border-ecc-border">
                          <span className="text-ecc-navy-soft">
                            <strong className="font-mono text-ecc-navy">{sess.currentParticipantsCount}</strong> participants inscrits
                          </span>

                          <div>
                            {isParticipant && !isOrganizer ? (
                              <button
                                type="button"
                                onClick={() => handleLeaveSession(sess.id)}
                                className="bg-ecc-danger-tint text-ecc-danger font-medium px-3.5 py-1.5 rounded-pill border border-ecc-danger-border flex items-center gap-1.5"
                              >
                                <UserMinus className="w-3.5 h-3.5" /> Se désinscrire
                              </button>
                            ) : !isParticipant ? (
                              <button
                                type="button"
                                onClick={() => handleJoinSession(sess.id)}
                                className="bg-ecc-teal hover:bg-ecc-teal-dark text-white font-medium px-3.5 py-1.5 rounded-pill flex items-center gap-1.5"
                              >
                                <UserPlus className="w-3.5 h-3.5" /> Rejoindre le match
                              </button>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ======================================================== */}
        {/* FORMULAIRE DE RÉSERVATION DÉDIÉ                          */}
        {/* ======================================================== */}
        <div className="bg-ecc-surface rounded-card border border-ecc-border p-5 space-y-4">
          <h3 className="font-display font-bold text-ecc-navy text-sm pb-3 border-b border-ecc-border flex items-center gap-2">
            <Plus className="w-4 h-4 text-ecc-teal-dark" />
            {isMusic ? 'Réserver la Salle de Musique' : `Réserver sur ${currentFacility?.name}`}
          </h3>

          <form onSubmit={handleCreateSession} className="space-y-3.5 text-xs">
            {formError && (
              <div className="p-3 bg-ecc-danger-tint border border-ecc-danger-border text-ecc-danger rounded-control font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
            {isMusic ? (
              <>
                <div className="bg-ecc-canvas p-3 rounded-control border border-ecc-border text-ecc-navy-soft text-[11px] leading-relaxed">
                  <strong className="text-ecc-navy">Fiche de Réservation Salle de Musique :</strong>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5">
                    <li>Disponible de {settings.music_open_hour} à {settings.music_close_hour === '00:00' ? '00:00 (minuit)' : settings.music_close_hour}</li>
                    <li>Réservation minimum {settings.music_min_advance_hours}h à l’avance</li>
                    <li>Maximum {settings.music_daily_limit_per_user} réservation(s) par jour</li>
                    <li>Validation par {settings.music_manager_name}</li>
                  </ul>
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Contact téléphonique du demandeur *
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+212 6..."
                    className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-mono bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Type d'activité *
                  </label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as any)}
                    className="w-full border border-ecc-border rounded-control p-2.5 text-xs font-medium bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  >
                    <option value="REPETITION">Répétition</option>
                    <option value="COURS">Cours</option>
                    <option value="PERFORMANCE">Performance</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Équipements nécessaires
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MUSIC_EQUIPMENTS.map((eq) => (
                      <label
                        key={eq}
                        className={`flex items-center gap-1.5 p-2 rounded-control border cursor-pointer ${
                          selectedEquipments.includes(eq)
                            ? 'bg-ecc-teal-tint border-ecc-teal-border text-ecc-teal-dark font-semibold'
                            : 'bg-ecc-surface border-ecc-border text-ecc-navy-soft hover:border-ecc-border-strong'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedEquipments.includes(eq)}
                          onChange={() => handleToggleEquipment(eq)}
                          className="rounded accent-ecc-teal"
                        />
                        <span className="text-[11px]">{eq}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Intitulé / Motif de la session *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Match promo 2A, Tournoi amical..."
                    className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Modalité de session *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsOpenSession(true)}
                      className={`p-2.5 rounded-control border text-left flex flex-col gap-0.5 ${
                        isOpenSession
                          ? 'bg-ecc-teal-tint border-ecc-teal-border text-ecc-navy font-semibold'
                          : 'bg-ecc-surface border-ecc-border text-ecc-navy-soft hover:border-ecc-border-strong'
                      }`}
                    >
                      <span className="text-xs">Match Ouvert</span>
                      <span className="text-[10px] text-ecc-muted font-normal">
                        Visible par tous, inscription directe sans email
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsOpenSession(false)}
                      className={`p-2.5 rounded-control border text-left flex flex-col gap-0.5 ${
                        !isOpenSession
                          ? 'bg-ecc-navy border-ecc-navy text-white font-semibold'
                          : 'bg-ecc-surface border-ecc-border text-ecc-navy-soft hover:border-ecc-border-strong'
                      }`}
                    >
                      <span className="text-xs">Session Fermée</span>
                      <span className={`text-[10px] ${!isOpenSession ? 'text-white/75' : 'text-ecc-muted'} font-normal`}>
                        Privée, min {settings.sport_private_min_co_participants} participants requis par lien e-mail
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Time range */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Début *</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full border border-ecc-border rounded-control p-2 text-xs font-mono font-semibold bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Fin *</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full border border-ecc-border rounded-control p-2 text-xs font-mono font-semibold bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  required
                />
              </div>
            </div>

            {/* Participants list */}
            {(!isOpenSession || isMusic) && (
              <div className="space-y-2 pt-3 border-t border-ecc-border">
                <label className="block font-semibold text-ecc-navy">
                  {isMusic
                    ? 'Liste des participants enregistrés *'
                    : `Participants désignés (min ${settings.sport_private_min_co_participants} camarades autres que vous) *`}
                </label>

                <div className="flex flex-wrap gap-1.5">
                  <span className="bg-ecc-navy text-white px-2.5 py-0.5 rounded-pill text-[10px] font-medium">
                    {user?.firstName} {user?.lastName} (Demandeur)
                  </span>
                  {selectedParticipants.map((p) => (
                    <span
                      key={p.id}
                      className="bg-ecc-canvas text-ecc-navy px-2.5 py-0.5 rounded-pill text-[10px] font-medium border border-ecc-border flex items-center gap-1"
                    >
                      {p.firstName} {p.lastName}
                      <button
                        type="button"
                        onClick={() => handleRemoveParticipant(p.id)}
                        className="text-ecc-muted hover:text-ecc-danger"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>

                <select
                  onChange={(e) => {
                    const sid = Number(e.target.value);
                    if (!sid) return;
                    const student = allStudents.find((s) => s.id === sid);
                    if (student) handleAddParticipant(student);
                    e.target.value = '';
                  }}
                  className="w-full border border-ecc-border rounded-control p-2 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                >
                  <option value="">+ Ajouter un élève enregistré en base...</option>
                  {(allStudents || [])
                    .filter((s) => s.role === 'STUDENT' && s.id !== user?.id && !(selectedParticipants || []).some((p) => p.id === s.id))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.firstName} {s.lastName} ({s.email})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-ecc-navy hover:bg-ecc-teal text-white font-medium py-2.5 px-4 rounded-pill flex items-center justify-center gap-1.5 mt-2 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? 'Validation...' : isMusic ? `Soumettre la fiche à ${settings.music_manager_name}` : 'Confirmer la session'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
