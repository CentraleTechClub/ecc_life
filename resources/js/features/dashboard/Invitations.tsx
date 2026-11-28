import React, { useEffect, useState } from 'react';
import { useAuth } from '../../lib/authContext';
import { apiRequest } from '../../lib/api';
import { CAMPUS_TIME_ZONE } from '../../lib/campusTime';

type Invitation = { reservationId: number; resourceName: string; startTime: string; endTime: string; slotCount?: number };

export function Invitations() {
  const { token, refreshProfile } = useAuth();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    if (token) apiRequest<Invitation[]>('/reservations/invitations', {}, token)
      .then(rows => { if (active) setInvitations(rows); })
      .catch(() => { if (active) setError('Les invitations sont temporairement indisponibles.'); });
    return () => { active = false; };
  }, [token]);
  const respond = async (id: number, decision: 'ACCEPT' | 'DECLINE') => {
    setBusy(id); setError('');
    try {
      await apiRequest('/reservations/respond', { method: 'POST', body: JSON.stringify({ reservationId: id, decision }) }, token);
      setInvitations(rows => rows.filter(row => row.reservationId !== id));
      await refreshProfile();
    } catch (e) { setError(e instanceof Error ? e.message : 'Réponse indisponible.'); }
    finally { setBusy(null); }
  };
  if (!token || (!invitations.length && !error)) return null;
  return (
    <section
      className="rounded-card border border-ecc-teal-border bg-ecc-teal-tint/70 p-4 sm:p-5 space-y-3"
      aria-label="Invitations aux réservations"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display font-bold text-sm text-ecc-navy tracking-editorial-sm">
          Mes invitations
        </h2>
        {invitations.length > 0 && (
          <span className="px-2.5 py-0.5 rounded-pill border border-ecc-teal-border bg-ecc-surface text-ecc-teal-dark font-mono text-[11px] font-semibold">
            {invitations.length} en attente
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-ecc-danger bg-ecc-danger-tint border border-ecc-danger-border rounded-control px-3 py-2">
          {error}
        </p>
      )}
      {invitations.map((row) => (
        <div
          key={row.reservationId}
          className="flex flex-wrap items-center justify-between gap-3 bg-ecc-surface border border-ecc-border rounded-control p-3.5"
        >
          <div>
            <strong className="text-sm font-semibold text-ecc-navy">
              {row.resourceName}
              {row.slotCount && row.slotCount > 1 ? ` (+${row.slotCount - 1} autre(s) créneau(x))` : ''}
            </strong>
            <p className="text-xs font-mono text-ecc-muted mt-0.5">
              {new Date(row.startTime).toLocaleString('fr-FR', { timeZone: CAMPUS_TIME_ZONE })}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => respond(row.reservationId, 'ACCEPT')}
              className="rounded-pill bg-ecc-teal hover:bg-ecc-teal-dark text-white text-xs font-medium px-4 py-2 disabled:opacity-50"
            >
              Confirmer
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => respond(row.reservationId, 'DECLINE')}
              className="rounded-pill border border-ecc-border bg-ecc-surface hover:border-ecc-navy text-ecc-navy text-xs font-medium px-4 py-2 disabled:opacity-50"
            >
              Refuser
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
