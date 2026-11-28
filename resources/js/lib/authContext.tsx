import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  fetchCurrentUser,
  loginWithPassword,
  registerWithPassword,
  logoutSession,
  requestPasswordReset,
  confirmPasswordReset,
} from './authService';

export type Role =
  | 'STUDENT'
  | 'CLUB_LEAD'
  | 'SCOLARITE_STAFF'
  | 'CAMPUS_STAFF'
  | 'BIBLIO_ADMIN'
  | 'LAUNDRY_ADMIN'
  | 'MUSIC_APPROVER'
  | 'SECURITY_GUARD'
  | 'PLATFORM_ADMIN';

export interface UserProfile {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  studentId?: string;
  roomNumber?: string;
  quotas?: {
    biblio: { used: number; limit: number; remaining: number };
    laundry: { used: number; limit: number; remaining: number };
  };
}

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => Promise<string | undefined>;
  forgotPassword: (email: string) => Promise<string>;
  resetPassword: (data: {
    email: string;
    token: string;
    password: string;
    password_confirmation: string;
  }) => Promise<string>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const generation = useRef(0);

  const hydrateSession = async (showSpinner = false) => {
    const req = ++generation.current;
    if (showSpinner) setIsLoading(true);
    try {
      const profile = await fetchCurrentUser();
      if (generation.current === req) {
        setUser(profile);
      }
    } finally {
      if (generation.current === req) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    void hydrateSession(true);
    return () => {
      generation.current += 1;
    };
  }, []);

  const login = async (email: string, password: string) => {
    const req = ++generation.current;
    const profile = await loginWithPassword(email, password);
    if (generation.current === req) {
      setUser(profile);
      setIsLoading(false);
    }
  };

  const register = async (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => {
    return await registerWithPassword(data);
  };

  const forgotPassword = async (email: string) => {
    return await requestPasswordReset(email);
  };

  const resetPassword = async (data: {
    email: string;
    token: string;
    password: string;
    password_confirmation: string;
  }) => {
    return await confirmPasswordReset(data);
  };

  const logout = async () => {
    const req = ++generation.current;
    try {
      await logoutSession();
    } finally {
      if (generation.current === req) {
        setUser(null);
        setIsLoading(false);
      }
    }
  };

  const refreshProfile = async () => {
    await hydrateSession(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token: user ? 'session' : null,
        isLoading,
        login,
        register,
        forgotPassword,
        resetPassword,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
