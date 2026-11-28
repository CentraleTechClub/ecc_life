import { campusDate, campusClock, campusDateTimeToIso, nextDate, roomApprovalStatus } from '../../lib/campusTime';
import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import {
  ShieldAlert,
  Calendar,
  Clock,
  User,
  Building2,
  Printer,
  CheckCircle,
  Phone,
  Moon,
  Key,
  Layers,
  Search,
  RefreshCw,
  Trophy,
  Music,
} from 'lucide-react';

export const GuardsView: React.FC = () => {
  const { token } = useAuth();
  const { settings } = usePlatformSettings();
  const getTodayStr = () => campusDate();
  const getTomorrowStr = () => {
    return nextDate(campusDate());
  };

  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'ROOM' | 'SPORT' | 'MUSIC'>('ALL');
  const [eveningOnly, setEveningOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [accessList, setAccessList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadGuardList();
  }, [selectedDate, selectedCategory, eveningOnly, token]);

  const loadGuardList = async () => {
    if (!token) { setAccessList([]); return; }
    setLoading(true);
    try {
      const params = new URLSearchParams({
        date: selectedDate,
        category: selectedCategory,
        eveningOnly: eveningOnly ? 'true' : 'false',
      });
      const data = await apiRequest(`/rooms/guards/daily-list?${params.toString()}`, {}, token);
      setAccessList(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load guard list', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Filtered by local search query (responsible name, room name, purpose)
  const filteredList = accessList.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (item.roomName && item.roomName.toLowerCase().includes(q)) ||
      (item.responsiblePerson && item.responsiblePerson.toLowerCase().includes(q)) ||
      (item.responsiblePhone && item.responsiblePhone.toLowerCase().includes(q)) ||
      (item.purpose && item.purpose.toLowerCase().includes(q)) ||
      (item.roomLocation && item.roomLocation.toLowerCase().includes(q))
    );
  });

  const eveningCount = accessList.filter((item) => item.isEvening).length;
  const keyCount = accessList.filter((item) => item.keyRequired).length;

  return (
    <div className="space-y-5 max-w-7xl mx-auto text-ecc-navy">
      {/* Printable Header (Visible on screen and optimized for paper print) */}
      <div className="bg-ecc-navy text-white p-5 sm:p-6 rounded-card border border-ecc-navy flex flex-col md:flex-row md:items-center justify-between gap-4 print:bg-white print:text-black print:border-black">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-ecc-teal rounded-control text-white shrink-0 print:hidden">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-editorial-sm">
                Poste de Sécurité — Registre Quotidien des Accès Campus
              </h1>
              <p className="text-xs text-white/75 mt-0.5 print:text-black">
                Feuille de route officielle pour l'ouverture des locaux, rondes de surveillance et remise des clés physiques.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons (Hidden during print) */}
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => loadGuardList()}
            className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-pill border border-white/15"
            title="Rafraîchir les autorisations"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="bg-ecc-teal hover:bg-ecc-teal-dark text-white font-medium text-xs px-4 py-2 rounded-pill flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimer la feuille de route</span>
          </button>
        </div>
      </div>

      {/* Date & Category Control Bar (Hidden during print) */}
      <div className="bg-ecc-surface p-4 rounded-card border border-ecc-border space-y-3.5 print:hidden">
        {/* Quick Date Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-eyebrow uppercase text-ecc-muted mr-1">Date :</span>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(getTodayStr());
                setEveningOnly(false);
              }}
              className={`px-3.5 py-1.5 rounded-pill text-xs font-medium border ${
                selectedDate === getTodayStr() && !eveningOnly
                  ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                  : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
              }`}
            >
              Aujourd'hui
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedDate(getTodayStr());
                setEveningOnly(true);
              }}
              className={`px-3.5 py-1.5 rounded-pill text-xs font-medium border flex items-center gap-1.5 ${
                selectedDate === getTodayStr() && eveningOnly
                  ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                  : 'bg-ecc-surface text-ecc-navy border-ecc-border hover:border-ecc-border-strong'
              }`}
            >
              <Moon className="w-3.5 h-3.5 text-ecc-teal" />
              Ce soir / Nuit (Rondes)
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedDate(getTomorrowStr());
                setEveningOnly(false);
              }}
              className={`px-3.5 py-1.5 rounded-pill text-xs font-medium border ${
                selectedDate === getTomorrowStr()
                  ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                  : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
              }`}
            >
              Demain
            </button>

            {/* Custom Date Input */}
            <div className="flex items-center gap-1.5 bg-ecc-canvas px-3 py-1 rounded-pill border border-ecc-border ml-1">
              <Calendar className="w-3.5 h-3.5 text-ecc-teal-dark" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-mono font-semibold text-ecc-navy focus:outline-none"
              />
            </div>
          </div>

          {/* Quick Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-ecc-muted absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Rechercher salle, élève, tél..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-ecc-canvas border border-ecc-border rounded-pill text-xs focus:bg-ecc-surface focus:outline-none focus:border-ecc-teal"
            />
          </div>
        </div>

        {/* Space Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-ecc-border">
          <span className="text-eyebrow uppercase text-ecc-muted mr-1">Filtre Espace :</span>
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1 rounded-pill text-xs font-medium border flex items-center gap-1.5 ${
              selectedCategory === 'ALL'
                ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Tout le campus ({accessList.length})
          </button>

          <button
            type="button"
            onClick={() => setSelectedCategory('ROOM')}
            className={`px-3 py-1 rounded-pill text-xs font-medium border flex items-center gap-1.5 ${
              selectedCategory === 'ROOM'
                ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-ecc-teal-dark" />
            Amphis &amp; Salles
          </button>

          <button
            type="button"
            onClick={() => setSelectedCategory('SPORT')}
            className={`px-3 py-1 rounded-pill text-xs font-medium border flex items-center gap-1.5 ${
              selectedCategory === 'SPORT'
                ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 text-ecc-teal-dark" />
            Installations Sportives
          </button>

          <button
            type="button"
            onClick={() => setSelectedCategory('MUSIC')}
            className={`px-3 py-1 rounded-pill text-xs font-medium border flex items-center gap-1.5 ${
              selectedCategory === 'MUSIC'
                ? 'bg-ecc-navy text-white border-ecc-navy font-semibold'
                : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
            }`}
          >
            <Music className="w-3.5 h-3.5 text-ecc-teal-dark" />
            Salle de Musique
          </button>
        </div>
      </div>

      {/* Summary KPI Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="bg-ecc-surface p-4 rounded-card border border-ecc-border flex items-center justify-between">
          <div>
            <div className="text-eyebrow uppercase text-ecc-muted">Autorisations du Jour</div>
            <div className="font-display text-2xl font-bold text-ecc-navy mt-1 font-mono">{accessList.length}</div>
          </div>
          <div className="p-2.5 bg-ecc-teal-tint text-ecc-teal-dark border border-ecc-teal-border rounded-control">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-ecc-surface p-4 rounded-card border border-ecc-border flex items-center justify-between">
          <div>
            <div className="text-eyebrow uppercase text-ecc-muted">Soirée &amp; Nuit (dès 18h)</div>
            <div className="font-display text-2xl font-bold text-ecc-navy mt-1 font-mono">{eveningCount}</div>
          </div>
          <div className="p-2.5 bg-ecc-canvas text-ecc-navy border border-ecc-border rounded-control">
            <Moon className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-ecc-surface p-4 rounded-card border border-ecc-border flex items-center justify-between">
          <div>
            <div className="text-eyebrow uppercase text-ecc-muted">Clés Physiques à Remettre</div>
            <div className="font-display text-2xl font-bold text-ecc-amber mt-1 font-mono">{keyCount}</div>
          </div>
          <div className="p-2.5 bg-ecc-amber-tint text-ecc-amber border border-ecc-amber-border rounded-control">
            <Key className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Printable Sheet Date Header */}
      <div className="px-4 py-2.5 bg-ecc-surface border border-ecc-border rounded-card text-xs font-medium text-ecc-navy flex flex-wrap items-center justify-between gap-2">
        <span>
          Registre d'occupation pour le :{' '}
          <strong className="text-ecc-navy uppercase font-display font-bold">
            {new Date(selectedDate).toLocaleDateString('fr-FR', {
              weekday: 'long',
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })}
          </strong>
        </span>
        <span className="text-ecc-muted font-mono text-[11px]">
          Poste de Sécurité ECC — {filteredList.length} session(s) affichée(s)
        </span>
      </div>

      {/* Main Table Content */}
      <div className="bg-ecc-surface rounded-card border border-ecc-border overflow-hidden">
        {loading ? (
          <div className="py-12 text-center font-mono text-xs text-ecc-muted">
            Chargement des autorisations d'accès en cours...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-12 text-center text-xs text-ecc-muted bg-ecc-canvas/40 space-y-1">
            <ShieldAlert className="w-8 h-8 text-ecc-border-strong mx-auto mb-1" />
            <p className="font-semibold text-ecc-navy">Aucune autorisation enregistrée sur ce créneau.</p>
            <p className="text-ecc-muted">Aucune clé à remettre et aucun événement particulier signalé.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-ecc-navy text-white uppercase text-[10px] tracking-wider border-b border-ecc-navy">
                <tr>
                  <th className="px-4 py-3">Créneau Horaire</th>
                  <th className="px-4 py-3">Espace Campus</th>
                  <th className="px-4 py-3">Responsable Sur Place</th>
                  <th className="px-4 py-3">Téléphone Élève</th>
                  <th className="px-4 py-3">Motif / Événement</th>
                  <th className="px-4 py-3">Consigne Clé / Accès</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ecc-border">
                {filteredList.map((item) => {
                  const start = new Date(item.startTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' });
                  const end = new Date(item.endTime).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' });

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-ecc-canvas/60 ${
                        item.isEvening ? 'bg-ecc-canvas/40' : ''
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold text-ecc-navy whitespace-nowrap align-top">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-ecc-teal-dark" />
                          <span className="text-xs font-mono font-bold text-ecc-navy">
                            {start} → {end}
                          </span>
                        </div>
                        {item.isEvening && (
                          <span className="inline-block mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-pill bg-ecc-canvas text-ecc-navy border border-ecc-border">
                            Session Soirée / Nuit
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <div className="font-semibold text-ecc-navy text-xs flex items-center gap-1.5">
                          {item.resourceType === 'ROOM' ? (
                            <Building2 className="w-3.5 h-3.5 text-ecc-navy shrink-0" />
                          ) : item.resourceType === 'SPORT' ? (
                            <Trophy className="w-3.5 h-3.5 text-ecc-teal-dark shrink-0" />
                          ) : (
                            <Music className="w-3.5 h-3.5 text-ecc-teal-dark shrink-0" />
                          )}
                          <span>{item.roomName}</span>
                        </div>
                        <div className="text-[10px] text-ecc-muted mt-0.5">{item.roomLocation}</div>
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <div className="font-semibold text-ecc-navy">{item.responsiblePerson}</div>
                        <div className="text-[10px] text-ecc-muted">{item.responsibleEmail}</div>
                        {item.roomNumber && (
                          <div className="text-[10px] text-ecc-muted">Chambre : {item.roomNumber}</div>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {item.responsiblePhone && item.responsiblePhone !== 'Non renseigné' ? (
                          <a
                            href={`tel:${item.responsiblePhone}`}
                            className="inline-flex items-center gap-1 text-ecc-teal-dark font-mono font-semibold hover:underline bg-ecc-teal-tint px-2.5 py-0.5 rounded-pill border border-ecc-teal-border"
                          >
                            <Phone className="w-3 h-3 text-ecc-teal-dark" />
                            <span>{item.responsiblePhone}</span>
                          </a>
                        ) : (
                          <span className="text-ecc-muted italic">Non renseigné</span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top max-w-xs">
                        <div className="font-medium text-ecc-navy leading-snug">{item.purpose}</div>
                        {item.participantCount > 1 && (
                          <div className="text-[10px] text-ecc-muted mt-0.5">
                            Effectif : <span className="font-mono font-semibold text-ecc-navy">{item.participantCount} personnes</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        {item.keyRequired ? (
                          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill bg-ecc-amber-tint text-ecc-amber border border-ecc-amber-border font-semibold text-[10px]">
                            <Key className="w-3 h-3" />
                            <span>Clé physique loge</span>
                          </div>
                        ) : item.resourceType === 'MUSIC' ? (
                          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill bg-ecc-canvas text-ecc-navy border border-ecc-border font-semibold text-[10px]">
                            <Music className="w-3 h-3 text-ecc-teal-dark" />
                            <span>Clé gérée par {settings.music_manager_name}</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill bg-ecc-teal-tint text-ecc-teal-dark border border-ecc-teal-border font-semibold text-[10px]">
                            <CheckCircle className="w-3 h-3" />
                            <span>Accès libre / Terrain</span>
                          </div>
                        )}
                        <div className="text-[10px] text-ecc-muted mt-1">{item.instructions}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Security Directives Box */}
      <div className="bg-ecc-amber-tint/70 p-4 rounded-card border border-ecc-amber-border text-xs text-ecc-navy space-y-1.5">
        <div className="font-display font-bold flex items-center gap-1.5 text-ecc-amber">
          <Key className="w-4 h-4 shrink-0" />
          Consignes permanentes pour la loge de sécurité :
        </div>
        <p className="text-[11px] leading-relaxed text-ecc-navy-soft">
          1. Ne remettre les clés d'amphis et de salles de cours qu'à l'élève responsable nommément désigné ci-dessus après présentation de sa carte étudiante Centrale Casablanca.<br />
          2. En soirée, les portes des bâtiments principaux doivent être reverrouillées à la fin des créneaux validés. En cas de doute ou de prolongation non déclarée, composer le numéro de l'élève responsable indiqué sur cette feuille.
        </p>
      </div>
    </div>
  );
};
