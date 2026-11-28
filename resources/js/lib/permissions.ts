import type { Role } from './authContext';

export const canReviewMusic = (role: Role | null | undefined, _email?: string | null): boolean => {
  return role === 'MUSIC_APPROVER' || role === 'PLATFORM_ADMIN';
};

export const canReviewRooms = (role: Role | null | undefined): boolean =>
  role === 'SCOLARITE_STAFF' || role === 'CAMPUS_STAFF' || role === 'PLATFORM_ADMIN';

export const canUploadEdt = (role: Role | null | undefined, _email?: string | null): boolean => {
  return role === 'SCOLARITE_STAFF' || role === 'PLATFORM_ADMIN';
};

export const canAccessSecurityPage = (role: Role | null | undefined, _email?: string | null): boolean => {
  return role === 'SECURITY_GUARD' || role === 'PLATFORM_ADMIN' || role === 'CAMPUS_STAFF';
};

export const canAccessAdminConsole = (role: Role | null | undefined): boolean =>
  role === 'PLATFORM_ADMIN';
