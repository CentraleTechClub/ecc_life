import React from 'react';
import { Mail, ArrowUpRight } from 'lucide-react';
import { usePlatformSettings } from '../lib/settingsContext';

export const Footer: React.FC = () => {
  const { settings } = usePlatformSettings();
  const supportEmail = settings.support_email || 'centraletech@centrale-casablanca.ma';

  return (
    <footer className="bg-[#0B3B46] text-white/80 text-xs border-t border-white/20 mt-16 py-6 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-white/90">
          <span className="inline-flex items-center justify-center px-2 py-1 border border-white/40 bg-[#072A32] text-white font-display font-bold text-[10px] tracking-widest">
            ECC
          </span>
          <span>
            Développé par le club <strong className="font-semibold text-white">CentraleTech</strong> 2026-2027
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 text-white/75">
          <span>Un dysfonctionnement ? Contact support :</span>
          <a
            href={`mailto:${supportEmail}`}
            className="text-[#F4C430] hover:text-white inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{supportEmail}</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      </div>
    </footer>
  );
};
