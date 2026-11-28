import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from './api';

export interface StudentShuttleRow {
  days: string;
  service: string;
  seats: number;
  departure: string;
  arrival: string;
  depTime: string;
  arrTime: string;
}

export interface StagiairesShuttleRow {
  days: string;
  service: string;
  seats: number;
  departure: string;
  stops: string[];
  time: string;
}

export interface PlatformSettings {
  biblio_weekly_limit_sessions: number;
  biblio_max_session_hours: number;
  biblio_min_co_participants: number;
  laundry_weekly_limit_hours: number;
  laundry_max_session_hours: number;
  sport_private_min_co_participants: number;
  room_scolarite_start: string;
  room_scolarite_end: string;
  music_open_hour: string;
  music_close_hour: string;
  music_min_advance_hours: number;
  music_daily_limit_per_user: number;
  music_manager_name: string;
  music_whatsapp_phone: string;
  music_default_pickup_note: string;
  sports_priority_emails: string[];
  support_email: string;
  edunao_url: string;
  proes_url: string;
  campus_banner_enabled: boolean;
  campus_banner_message: string;
  shuttle_student_rows: StudentShuttleRow[];
  shuttle_stagiaires_rows: StagiairesShuttleRow[];
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  biblio_weekly_limit_sessions: 5,
  biblio_max_session_hours: 3,
  biblio_min_co_participants: 2,
  laundry_weekly_limit_hours: 8,
  laundry_max_session_hours: 2,
  sport_private_min_co_participants: 3,
  room_scolarite_start: '08:30',
  room_scolarite_end: '18:00',
  music_open_hour: '11:00',
  music_close_hour: '00:00',
  music_min_advance_hours: 2,
  music_daily_limit_per_user: 2,
  music_manager_name: 'Jovite Jean-Paul Gbatta',
  music_whatsapp_phone: '',
  music_default_pickup_note:
    'Clé disponible auprès du responsable Salle de Musique. Veillez au respect du matériel acoustique.',
  sports_priority_emails: [
    'bds.ecc@centrale-casablanca.ma',
    'mostafa.rahmouni@centrale-casablanca.ma',
  ],
  support_email: 'centraletech@centrale-casablanca.ma',
  edunao_url: 'https://centrale-casablanca.edunao.com/login/index.php',
  proes_url: 'https://proes.fecc.ma',
  campus_banner_enabled: false,
  campus_banner_message: '',
  shuttle_student_rows: [
    { days: 'Lundi–Vendredi', service: 'Navette Étudiant', seats: 17, departure: 'Campus Bouskoura', arrival: 'Technopark', depTime: '12h25', arrTime: '12h45' },
    { days: 'Lundi–Vendredi', service: 'Navette Étudiant', seats: 17, departure: 'Technopark', arrival: 'Campus Bouskoura', depTime: '13h40', arrTime: '14h00' },
    { days: 'Lundi–Vendredi', service: 'Navette Étudiant', seats: 17, departure: 'Campus Bouskoura', arrival: 'Technopark', depTime: '17h00', arrTime: '17h15' },
    { days: 'Lundi–Vendredi', service: 'Navette Étudiant', seats: 17, departure: 'Campus Bouskoura', arrival: 'Technopark', depTime: '18h10', arrTime: '18h30' },
    { days: 'Lundi–Vendredi', service: 'Navette Étudiant', seats: 17, departure: 'Technopark', arrival: 'Campus Bouskoura', depTime: '19h30', arrTime: '19h45' },
    { days: 'Lundi–Vendredi', service: 'Navette Étudiant', seats: 17, departure: 'Technopark', arrival: 'Campus Bouskoura', depTime: '20h00', arrTime: '20h15' },
    { days: 'Samedi', service: 'Navette Étudiant', seats: 17, departure: 'Campus Bouskoura', arrival: 'Technopark', depTime: '12h30', arrTime: '12h45' },
    { days: 'Samedi', service: 'Navette Étudiant', seats: 17, departure: 'Technopark', arrival: 'Campus Bouskoura', depTime: '19h00', arrTime: '19h15' },
    { days: 'Dimanche', service: 'Navette Étudiant', seats: 17, departure: 'Campus Bouskoura', arrival: 'Technopark', depTime: '9h30', arrTime: '9h45' },
    { days: 'Dimanche', service: 'Navette Étudiant', seats: 17, departure: 'Technopark', arrival: 'Campus Bouskoura', depTime: '15h30', arrTime: '15h45' },
  ],
  shuttle_stagiaires_rows: [
    {
      days: 'Lundi–Vendredi',
      service: 'Navette Stagiaires Exceptionnelle',
      seats: 17,
      departure: 'Campus Bouskoura',
      stops: ['Technopark', 'Boulevard Abdelmoumen', "Espace Porte d'Anfa", 'Marina'],
      time: '7h30',
    },
    {
      days: 'Lundi–Vendredi',
      service: 'Navette Stagiaires Exceptionnelle',
      seats: 17,
      departure: 'Marina',
      stops: ["Espace Porte d'Anfa", 'Boulevard Abdelmoumen', 'Technopark', 'Campus Bouskoura'],
      time: '18h25',
    },
  ],
};

interface SettingsContextValue {
  settings: PlatformSettings;
  refreshSettings: () => Promise<void>;
  applySettings: (next: Partial<PlatformSettings>) => void;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_PLATFORM_SETTINGS,
  refreshSettings: async () => {},
  applySettings: () => {},
});

export const PlatformSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await apiRequest<Partial<PlatformSettings>>('/settings/public');
      if (data && typeof data === 'object') {
        setSettings((prev) => ({ ...prev, ...data }));
      }
    } catch {
      // Keep safe defaults if offline
    }
  }, []);

  const applySettings = useCallback((next: Partial<PlatformSettings>) => {
    setSettings((prev) => ({ ...prev, ...next }));
  }, []);

  useEffect(() => {
    void refreshSettings();
    const handler = () => {
      void refreshSettings();
    };
    window.addEventListener('campus:refresh-settings', handler);
    window.addEventListener('campus:refresh-data', handler);
    return () => {
      window.removeEventListener('campus:refresh-settings', handler);
      window.removeEventListener('campus:refresh-data', handler);
    };
  }, [refreshSettings]);

  return (
    <SettingsContext.Provider value={{ settings, refreshSettings, applySettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const usePlatformSettings = () => useContext(SettingsContext);
