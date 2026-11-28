export const CAMPUS_TIME_ZONE = 'Africa/Casablanca';

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: CAMPUS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function campusParts(value: string | Date = new Date()) {
  const date = new Date(typeof value === 'string' ? value : value.getTime());
  if (!Number.isFinite(date.getTime())) throw new Error('Date invalide.');
  const parts = Object.fromEntries(formatter.formatToParts(date).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export const campusDate = (value: string | Date = new Date()) => campusParts(value).date;
export const campusClock = (value: string | Date) => campusParts(value).time;

export function shiftDate(date: string, deltaDays: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + deltaDays);
  return value.toISOString().slice(0, 10);
}

export function nextDate(date: string): string {
  return shiftDate(date, 1);
}

// Resolve a campus wall-clock time independently of the browser's time zone.
// Reject skipped/repeated times at clock changes rather than silently shifting a booking.
export function campusDateTimeToIso(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('Date ou heure invalide.');
  }
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 10) !== date) {
    throw new Error('Date invalide.');
  }
  const matches = [];
  for (let offset = -120; offset <= 120; offset += 15) {
    const candidate = new Date(wall - offset * 60000);
    const parts = campusParts(candidate);
    if (parts.date === date && parts.time === time) matches.push(candidate.toISOString());
  }
  if (matches.length !== 1) throw new Error('Horaire ambigu ou indisponible lors du changement d’heure.');
  return matches[0];
}

export function roomApprovalStatus(
  start: string,
  scolariteStart = '08:30',
  scolariteEnd = '18:00'
): 'PENDING_SCOLARITE' | 'PENDING_CAMPUS' {
  const parts = campusParts(start);
  const weekday = new Date(`${parts.date}T12:00:00Z`).getUTCDay();
  return weekday >= 1 && weekday <= 5 && parts.time >= scolariteStart && parts.time <= scolariteEnd
    ? 'PENDING_SCOLARITE'
    : 'PENDING_CAMPUS';
}
