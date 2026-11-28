export interface User {
  id: number;
  email: string;
  authUserId?: string;
  firstName: string;
  lastName: string;
  role:
    | 'STUDENT'
    | 'CLUB_LEAD'
    | 'SCOLARITE_STAFF'
    | 'CAMPUS_STAFF'
    | 'BIBLIO_ADMIN'
    | 'LAUNDRY_ADMIN'
    | 'MUSIC_APPROVER'
    | 'SECURITY_GUARD'
    | 'PLATFORM_ADMIN';
  studentId?: string;
  roomNumber?: string;
  isVerified: boolean;
  isProtectedSuperAdmin?: boolean;
  termsAcceptedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceCategory {
  id: number;
  code: string;
  name: string;
  type: 'ROOM' | 'BOX' | 'LAUNDRY' | 'SPORT' | 'MUSIC';
}

export interface Resource {
  id: number;
  name: string;
  code: string;
  type: 'ROOM' | 'BOX' | 'LAUNDRY' | 'SPORT' | 'MUSIC';
  capacity: number;
  location?: string;
  equipment?: string;
  status: 'AVAILABLE' | 'MAINTENANCE' | 'BLOCKED';
  categoryId: number;
}

export interface Reservation {
  id: number;
  userId: number;
  resourceId: number;
  startTime: string;
  endTime: string;
  purpose?: string;
  organization?: string;
  participantCount: number;
  participantIds?: number[];
  equipmentRequested?: string;
  adminMessage?: string;
  isPrivate?: boolean;
  requiredConfirmations?: number;
  activityType?: string;
  contactPhone?: string;
  requesterName?: string;
  requesterEmail?: string;
  equipments?: string[];
  keyPickupInstructions?: string;
  status:
    | 'DRAFT'
    | 'PENDING_SCOLARITE'
    | 'PENDING_CAMPUS'
    | 'PENDING_MEMBERS'
    | 'MEMBER_CONFIRMED'
    | 'CONFIRMED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'NO_SHOW'
    | 'COMPLETED';
  rejectionReason?: string;
  reviewedById?: number;
  reviewedAt?: string;
  revision: number;
  reviewHistory?: Array<{
    action: string;
    reviewedById: number;
    reviewedAt: string;
    message?: string;
    status: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface Announcement {
  id: number;
  title: string;
  clubName: string;
  clubEmail?: string;
  description: string;
  eventDate?: string;
  location?: string;
  imageUrl?: string;
  registrationLink?: string;
  createdById: number;
  expiresAt?: string;
  fontStyle?: string;
  attachments?: Array<{
    id: string;
    name: string;
    size: number;
    type: string;
    url?: string;
  }>;
  position?: {
    x: number;
    y: number;
    width?: string;
    rotation?: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface BlockedSlot {
  id: number;
  resourceId: number;
  title: string;
  startTime: string;
  endTime: string;
  createdById: number;
  createdAt: string;
}

export interface AppNotification {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: 'WARNING' | 'INFO' | 'ALERT';
  read: boolean;
  createdAt: string;
  reservationId?: number;
  resourceName?: string;
}

export type PromoKey = '1A' | '2A' | '3A' | 'B1' | 'B2' | 'B3' | 'B4' | string;

export interface PromoConfig {
  key: string;
  label: string;
  fullName: string;
  cycle: 'INGENIEUR' | 'BACHELOR';
}

export const PROMO_LIST: PromoConfig[] = [
  { key: '1A', label: '1A (S5)', fullName: '1ère Année Ingénieur (S5)', cycle: 'INGENIEUR' },
  { key: '2A', label: '2A (S7)', fullName: '2ème Année Ingénieur (S7)', cycle: 'INGENIEUR' },
  { key: '3A', label: '3A (S9)', fullName: '3ème Année Ingénieur (S9)', cycle: 'INGENIEUR' },
  { key: 'B1', label: 'Bachelor 1A', fullName: 'Bachelor 1ère Année (B1)', cycle: 'BACHELOR' },
  { key: 'B2', label: 'Bachelor 2A', fullName: 'Bachelor 2ème Année (B2)', cycle: 'BACHELOR' },
  { key: 'B3', label: 'Bachelor 3A', fullName: 'Bachelor 3ème Année (B3)', cycle: 'BACHELOR' },
  { key: 'B4', label: 'Bachelor 4A', fullName: 'Bachelor 4ème Année (B4)', cycle: 'BACHELOR' },
];

export interface EdtPdfEntry {
  promo: string;
  promoLabel: string;
  weekLabel: string;
  weekMonday: string;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
  uploadedBy: string;
  pdfDataUrl: string;
}

const DEFAULT_SPORTS_PRIORITY_EMAILS = [
  'bds.ecc@centrale-casablanca.ma',
  'mostafa.rahmouni@centrale-casablanca.ma',
];

export const isSportsPriorityAdmin = (
  user: { email?: string; role?: string } | null | undefined,
  priorityEmails: string[] = DEFAULT_SPORTS_PRIORITY_EMAILS
): boolean => {
  if (!user) return false;
  if (user.role === 'PLATFORM_ADMIN') return true;
  const email = (user.email || '').toLowerCase().trim();
  return priorityEmails.map((e) => e.toLowerCase().trim()).includes(email);
};

export const isBdsUser = (
  user: { email?: string; role?: string } | null | undefined,
  priorityEmails: string[] = DEFAULT_SPORTS_PRIORITY_EMAILS
): boolean => {
  return isSportsPriorityAdmin(user, priorityEmails);
};

export const isScolariteAdmin = (user: { email?: string; role?: string } | null | undefined): boolean => {
  if (!user) return false;
  return user.role === 'SCOLARITE_STAFF' || user.role === 'PLATFORM_ADMIN';
};

export interface TargetWeekInfo {
  monday: Date;
  friday: Date;
  mondayStr: string;
  fridayStr: string;
  weekLabel: string;
  isNextWeek: boolean;
  dayOfWeek: number;
}

export function getCurrentTargetWeek(refDate: Date = new Date()): TargetWeekInfo {
  const d = new Date(refDate);
  const day = d.getDay();
  let offsetToMonday = 0;
  let isNextWeek = false;

  if (day === 0) {
    offsetToMonday = 1;
    isNextWeek = true;
  } else if (day === 6) {
    offsetToMonday = 2;
    isNextWeek = true;
  } else {
    offsetToMonday = 1 - day;
    isNextWeek = false;
  }

  const monday = new Date(d);
  monday.setDate(d.getDate() + offsetToMonday);
  monday.setHours(0, 0, 0, 0);

  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  friday.setHours(23, 59, 59, 999);

  const formatDay = (date: Date) =>
    date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  const mondayStr = monday.toISOString().split('T')[0];
  const fridayStr = friday.toISOString().split('T')[0];
  const weekLabel = `Semaine du ${formatDay(monday)} au ${formatDay(friday)}`;

  return {
    monday,
    friday,
    mondayStr,
    fridayStr,
    weekLabel,
    isNextWeek,
    dayOfWeek: day,
  };
}

export function normalizeEmail(e?: string | null): string {
  if (!e) return '';
  return e.trim().toLowerCase().replace('@centralecasablanca.ma', '@centrale-casablanca.ma');
}
