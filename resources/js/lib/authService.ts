import { apiRequest } from './api';
import type { UserProfile } from './authContext';

export async function fetchCurrentUser(): Promise<UserProfile | null> {
  try {
    return await apiRequest<UserProfile>('/auth/me');
  } catch {
    return null;
  }
}

export async function loginWithPassword(email: string, password: string): Promise<UserProfile> {
  const res = await apiRequest<{ user: UserProfile }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  return res.user;
}

export async function registerWithPassword(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}): Promise<string> {
  const res = await apiRequest<{ message: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.message;
}

export async function requestPasswordReset(email: string): Promise<string> {
  const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  return res.message;
}

export async function confirmPasswordReset(input: {
  email: string;
  token: string;
  password: string;
  password_confirmation: string;
}): Promise<string> {
  const res = await apiRequest<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.message;
}

export async function logoutSession(): Promise<void> {
  await apiRequest('/auth/logout', { method: 'POST' });
}
