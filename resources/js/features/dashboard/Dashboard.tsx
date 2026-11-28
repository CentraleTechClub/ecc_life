import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { usePlatformSettings } from '../../lib/settingsContext';
import { apiRequest } from '../../lib/api';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import {
  normalizeEmail,
  getCurrentTargetWeek,
  EdtPdfEntry,
  AppNotification,
  isScolariteAdmin,
  PROMO_LIST,
} from '../../lib/initialData';
import { uploadToStorage } from '../../lib/storage';
import {
  Pin,
  Calendar,
  Clock,
  Bus,
  FileSpreadsheet,
  PlusCircle,
  X,
  ExternalLink,
  ChevronRight,
  Send,
  Sparkles,
  Download,
  FileText,
  FileCode,
  Image as ImageIcon,
  Move,
  Layers,
  CheckCircle2,
  CheckCheck,
  AlertCircle,
  Eye,
  Filter,
  Upload,
  FileUp,
  Bell,
  ShieldAlert,
  Check,
  RotateCcw,
  Trash2,
  ArrowUpRight,
  ArrowRight,
  Building2,
  BookOpen,
  Shirt,
  Trophy,
  Landmark,
  Dumbbell,
  Settings,
  GraduationCap,
} from 'lucide-react';

interface DashboardProps {
  setCurrentTab: (tab: string) => void;
  openAuthModal: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ setCurrentTab, openAuthModal }) => {
  const { user, token } = useAuth();
  const { settings } = usePlatformSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  const selectedClubFilter = searchParams.get('club') || 'ALL';
  const setSelectedClubFilter = (club: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (club === 'ALL') next.delete('club');
      else next.set('club', club);
      return next;
    }, { replace: true });
  };
  const [lastVisitTime, setLastVisitTime] = useState<number>(() => {
    const saved = localStorage.getItem('ecc_last_dashboard_visit');
    return saved ? Number(saved) : Date.now() - 86400000 * 2; // Default 2 days ago for demo
  });

  // Track read announcements so newly seen events get unhighlighted immediately without logout
  const [readAnnouncementIds, setReadAnnouncementIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('ecc_read_announcements');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Modal State for Pinning a Club Announcement
  const [showPinModal, setShowPinModal] = useState(false);
  useBackableOverlay('pin-announcement', showPinModal, () => setShowPinModal(false));
  const [pinModalError, setPinModalError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newClubName, setNewClubName] = useState('Centrale Tech');
  const [newDescription, setNewDescription] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newFontStyle, setNewFontStyle] = useState<'normal' | 'bold' | 'large' | 'small'>('normal');
  const [newSize, setNewSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [newDurationDays, setNewDurationDays] = useState(7);
  const [newRegistrationLink, setNewRegistrationLink] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; size: number; mimeType: string; url: string; path?: string }[]>([]);
  const [submittingPin, setSubmittingPin] = useState(false);

  // Document Preview Modal State (PDF, images, documents)
  const [previewDoc, setPreviewDoc] = useState<{
    name: string;
    url: string;
    size: number;
    mimeType?: string;
  } | null>(null);
  useBackableOverlay('doc-preview', Boolean(previewDoc), () => setPreviewDoc(null));

  // Navette Active Tab State (defaults to active shuttle according to date)
  const isStagiairesSeason = () => {
    const now = new Date();
    const m = now.getMonth(); // 0-indexed: 4 = May, 8 = Sep
    const d = now.getDate();
    return (m === 4 && d >= 10) || (m > 4 && m < 8) || (m === 8 && d <= 1);
  };
  const [selectedNavetteTab, setSelectedNavetteTab] = useState<'STUDENT' | 'STAGIAIRES'>(() =>
    isStagiairesSeason() ? 'STAGIAIRES' : 'STUDENT'
  );

  // Target week calculation (auto-advances to next week if Saturday or Sunday)
  const targetWeek = getCurrentTargetWeek();

  // EDT PDF State
  const [edtPdfs, setEdtPdfs] = useState<EdtPdfEntry[]>([]);
  const [edtLoading, setEdtLoading] = useState(true);
  const [selectedPromo, setSelectedPromo] = useState<string>('1A');
  const [uploadPromo, setUploadPromo] = useState<string>('1A');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // User notifications
  const [userNotifications, setUserNotifications] = useState<AppNotification[]>([]);

  // Drag state
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Priority order: 1. Scolarité, 2. Campus, 3. CentraleTech, 4. Alphabetical
  const CLUBS_LIST = [
    { name: 'Service Scolarité', email: 'scolarite@centrale-casablanca.ma', tag: 'Scolarité', activeClass: 'bg-[#0B3B46] text-white border-[#0B3B46]' },
    { name: 'Campus Manager', email: 'campus@centrale-casablanca.ma', tag: 'Campus', activeClass: 'bg-[#0B3B46] text-white border-[#0B3B46]' },
    { name: 'Centrale Tech', email: 'centraletech@centrale-casablanca.ma', tag: 'CentraleTech', activeClass: 'bg-[#0F9D84] text-white border-[#0F9D84]' },
    { name: '180 Degrees Consulting', email: '180dcecc@centrale-casablanca.ma', tag: '180DC', activeClass: 'bg-[#0B3B46] text-white border-[#0B3B46]' },
    { name: 'Centrale Aero Club (CAC)', email: 'centrale.aero@centrale-casablanca.ma', tag: 'CAC', activeClass: 'bg-[#A799FF] text-[#0B3B46] border-[#0B3B46]' },
    { name: 'Bureau des arts (BDA)', email: 'bda.ecc@centrale-casablanca.ma', tag: 'BDA', activeClass: 'bg-[#A799FF] text-[#0B3B46] border-[#0B3B46]' },
    { name: 'Bureau des étudiants (BDE)', email: 'bde.ecc@centrale-casablanca.ma', tag: 'BDE', activeClass: 'bg-[#F4C430] text-[#0B3B46] border-[#0B3B46]' },
    { name: 'Bureau des sports (BDS)', email: 'bds.ecc@centrale-casablanca.ma', tag: 'BDS', activeClass: 'bg-[#F4C430] text-[#0B3B46] border-[#0B3B46]' },
    { name: 'Enactus ECC', email: 'Enactus@centrale-casablanca.ma', tag: 'Enactus', activeClass: 'bg-[#0F9D84] text-white border-[#0F9D84]' },
    { name: 'Forum ECC', email: 'forum@centrale-casablanca.ma', tag: 'Forum', activeClass: 'bg-[#0B3B46] text-white border-[#0B3B46]' },
    { name: 'GreenECC', email: 'greenecc@centrale-casablanca.ma', tag: 'Green', activeClass: 'bg-[#0F9D84] text-white border-[#0F9D84]' },
    { name: 'Junior Entreprise (JECC)', email: 'junior.entreprise@centrale-casablanca.ma', tag: 'JECC', activeClass: 'bg-[#0B3B46] text-white border-[#0B3B46]' },
    { name: 'Centrale Maths', email: 'centralemaths@centrale-casablanca.ma', tag: 'Maths', activeClass: 'bg-[#F4C430] text-[#0B3B46] border-[#0B3B46]' },
    { name: 'Centrale Quanta', email: 'centrale_quanta@centrale-casablanca.ma', tag: 'Quanta', activeClass: 'bg-[#A799FF] text-[#0B3B46] border-[#0B3B46]' },
    { name: 'Rotaract ECC', email: 'Rotaract@centrale-casablanca.ma', tag: 'Rotaract', activeClass: 'bg-[#0F9D84] text-white border-[#0F9D84]' },
  ];

  const canPostOnBoard =
    user?.role === 'CLUB_LEAD' ||
    user?.role === 'PLATFORM_ADMIN' ||
    user?.role === 'SCOLARITE_STAFF' ||
    user?.role === 'CAMPUS_STAFF';

  const userClub = CLUBS_LIST.find((c) => normalizeEmail(c.email) === normalizeEmail(user?.email));
  const inferredClubName = userClub
    ? userClub.name
    : user?.role === 'PLATFORM_ADMIN'
      ? 'Centrale Tech'
      : user?.role === 'SCOLARITE_STAFF'
        ? 'Service Scolarité'
        : user?.role === 'CAMPUS_STAFF'
          ? 'Campus Manager'
          : user
            ? `${user.firstName} ${user.lastName}`
            : 'Club ECC';

  useEffect(() => {
    setNewClubName(inferredClubName);
  }, [inferredClubName]);

  useEffect(() => {
    loadAnnouncements();
    loadEdtPdfs();
    if (token) {
      loadNotifications();
    }

    const handleSync = () => {
      loadAnnouncements();
      loadEdtPdfs();
    };
    window.addEventListener('ecc_datastore_synced', handleSync);

    // Auto-mark announcements as seen after 3.5 seconds on the page
    const timer = setTimeout(() => {
      localStorage.setItem('ecc_last_dashboard_visit', Date.now().toString());
    }, 3500);

    return () => {
      window.removeEventListener('ecc_datastore_synced', handleSync);
      clearTimeout(timer);
      localStorage.setItem('ecc_last_dashboard_visit', Date.now().toString());
    };
  }, [token]);

  const handleDeleteAnnouncement = async (id: number) => {
    if (!window.confirm('Voulez-vous vraiment retirer cette annonce du tableau ?')) return;
    try {
      await apiRequest(`/clubs/announcements/${id}`, { method: 'DELETE' }, token);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    } catch (err: any) {
      alert(err.message || "Erreur lors du retrait de l'annonce");
    }
  };

  const loadEdtPdfs = async () => {
    setEdtLoading(true);
    try {
      const data = await apiRequest('/edt/current');
      if (Array.isArray(data)) {
        setEdtPdfs(data);
      }
    } catch (err) {
      console.error('Failed to load EDT PDFs', err);
    } finally {
      setEdtLoading(false);
    }
  };

  const loadNotifications = async () => {
    if (!token) return;
    try {
      const notifs = await apiRequest('/notifications', {}, token);
      setUserNotifications(notifs || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleMarkNotifRead = async (notifId: number) => {
    try {
      await apiRequest(`/notifications/${notifId}/read`, { method: 'POST' }, token);
      setUserNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
      );
    } catch { }
  };

  const handleUploadEdtPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!uploadFile) {
      setUploadError('Veuillez sélectionner un fichier PDF à téléverser.');
      return;
    }

    if (!uploadFile.name.toLowerCase().endsWith('.pdf') && uploadFile.type !== 'application/pdf') {
      setUploadError('Le fichier doit obligatoirement être au format PDF (.pdf).');
      return;
    }

    setUploadingPdf(true);
    try {
      if (uploadFile.size > 20 * 1024 * 1024 || await uploadFile.slice(0, 5).text() !== '%PDF-') throw new Error('PDF invalide ou taille au-dessus de 20 Mo.');

      const formData = new FormData();
      formData.append('promo', uploadPromo);
      formData.append('file', uploadFile);

      const res = await apiRequest(
        '/edt/upload',
        {
          method: 'POST',
          body: formData,
        },
        token
      );

      setUploadSuccess(res.message || `EDT ${uploadPromo} mis à jour avec succès !`);
      setSelectedPromo(uploadPromo);
      setUploadFile(null);
      await loadEdtPdfs();
    } catch (err: any) {
      setUploadError(err.message || 'Erreur lors du téléversement de l’EDT.');
    } finally {
      setUploadingPdf(false);
    }
  };

  const loadAnnouncements = async () => {
    setLoadingAnnouncements(true);
    try {
      const data = await apiRequest('/clubs/announcements');
      setAnnouncements(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAnnouncements(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    if (!user || !token) { setPinModalError('Connectez-vous pour publier un fichier.'); return; }
    const files = Array.from(e.target.files);
    const totalSize = [...attachedFiles, ...files].reduce((total, file) => total + file.size, 0);
    if (totalSize > 50 * 1024 * 1024) {
      setPinModalError('La taille totale des pièces jointes ne peut pas dépasser 50 Mo.');
      return;
    }
    if (files.some(file => !/\.(pdf|png|jpe?g|webp)$/i.test(file.name))) {
      setPinModalError('Format autorisé : PDF, PNG, JPEG ou WEBP.');
      return;
    }

    try {
      const base64Files = await Promise.all(
        files.map(async (file) => {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const storageRes = await uploadToStorage(file, `announcements/${user.id}/${crypto.randomUUID()}_${safeName}`);

          return {
            name: file.name,
            size: file.size,
            mimeType: file.type || 'application/octet-stream',
            url: storageRes.url,
            path: storageRes.path,
          };
        })
      );

      const validFiles = base64Files.filter((f) => !!f.url);

      // Check 50MB limit
      const uploadedSize = [...attachedFiles, ...validFiles].reduce((acc, f) => acc + f.size, 0);
      if (uploadedSize > 50 * 1024 * 1024) {
        setPinModalError('La taille totale des pièces jointes ne peut pas dépasser 50 Mo par club.');
        return;
      }

      setPinModalError(null);
      setAttachedFiles((prev) => [...prev, ...validFiles]);
    } catch (error) {
      setPinModalError(error instanceof Error ? error.message : 'Échec du téléversement.');
    }
  };

  const isSafeAttachmentUrl = (u?: string) =>
    typeof u === 'string' && u.startsWith('/storage/') && !u.includes('..');

  const handleOpenAttachment = (file: { name: string; url: string; size?: number; mimeType?: string }) => {
    if (!file || !isSafeAttachmentUrl(file.url)) return;
    setPreviewDoc({
      name: file.name,
      url: file.url,
      size: file.size || 0,
      mimeType: file.mimeType || 'application/pdf',
    });
  };

  const handleDownloadAttachment = (file: { name: string; url: string }) => {
    if (!file || !isSafeAttachmentUrl(file.url)) return;
    const link = document.createElement('a');
    link.href = file.url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
    }, 100);
  };

  const handleRemoveAttachment = (idx: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      openAuthModal();
      return;
    }

    setSubmittingPin(true);
    const expiresAt = new Date(Date.now() + newDurationDays * 86400000).toISOString();

    try {
      await apiRequest(
        '/clubs/announcements',
        {
          method: 'POST',
          body: JSON.stringify({
            title: newTitle,
            clubName: user?.role === 'PLATFORM_ADMIN' ? newClubName : inferredClubName,
            description: newDescription,
            imageUrl: newImageUrl,
            fontStyle: newFontStyle,
            expiresAt,
            registrationLink: newRegistrationLink,
            attachments: attachedFiles,
            position: {
              x: 30 + (announcements.length * 40) % 500,
              y: 30 + (announcements.length * 30) % 300,
              width: newSize,
              rotation: Math.random() * 4 - 2,
            },
          }),
        },
        token
      );

      setShowPinModal(false);
      setPinModalError(null);
      setNewTitle('');
      setNewDescription('');
      setNewImageUrl('');
      setNewRegistrationLink('');
      setAttachedFiles([]);
      loadAnnouncements();
    } catch (err: any) {
      setPinModalError(err.message || 'Erreur lors de la publication.');
    } finally {
      setSubmittingPin(false);
    }
  };

  const handleAutoArrange = async () => {
    if (canPostOnBoard && token) {
      try {
        await apiRequest('/clubs/announcements/auto-arrange', { method: 'POST' }, token);
        await loadAnnouncements();
      } catch (e) {
        console.error(e);
      }
      return;
    }
    setSelectedClubFilter('ALL');
    await loadAnnouncements();
  };

  const normalizeClub = (str: string) => (str || '').replace(/[\s\-_]/g, '').toLowerCase();

  const clubMatches = (annClubName: string, tagOrName: string) => {
    if (!tagOrName || tagOrName === 'ALL') return true;
    const n1 = normalizeClub(annClubName);
    const n2 = normalizeClub(tagOrName);
    if (n1.includes(n2) || n2.includes(n1)) return true;
    if ((n2 === 'cac' || n2.includes('aero')) && (n1.includes('cac') || n1.includes('aero'))) return true;
    if ((n2 === 'jecc' || n2.includes('junior')) && (n1.includes('jecc') || n1.includes('junior'))) return true;
    return false;
  };

  const isAnnouncementUnread = (a: any) => {
    if (readAnnouncementIds.includes(a.id)) return false;
    return new Date(a.createdAt).getTime() > lastVisitTime;
  };

  const clubHasUnread = (clubTag: string, clubName: string) => {
    return announcements.some(
      (a) => (clubMatches(a.clubName, clubTag) || clubMatches(a.clubName, clubName)) && isAnnouncementUnread(a)
    );
  };

  const markAnnouncementsAsRead = (ids: number[]) => {
    const updated = Array.from(new Set([...readAnnouncementIds, ...ids]));
    setReadAnnouncementIds(updated);
    localStorage.setItem('ecc_read_announcements', JSON.stringify(updated));
  };

  const handleSelectClubFilter = (tag: string) => {
    setSelectedClubFilter(tag);
    if (tag === 'ALL') {
      const allIds = announcements.map((a) => a.id);
      markAnnouncementsAsRead(allIds);
      localStorage.setItem('ecc_last_dashboard_visit', Date.now().toString());
      setLastVisitTime(Date.now());
    } else {
      const clubAnnouncements = announcements.filter((a) => clubMatches(a.clubName, tag));
      markAnnouncementsAsRead(clubAnnouncements.map((a) => a.id));
    }
  };

  const handleMarkAllAsRead = () => {
    const allIds = announcements.map((a) => a.id);
    markAnnouncementsAsRead(allIds);
    localStorage.setItem('ecc_last_dashboard_visit', Date.now().toString());
    setLastVisitTime(Date.now());
  };

  const getSortPriority = (clubName: string): number => {
    const norm = normalizeClub(clubName);
    if (norm.includes('scolarite') || norm.includes('campus')) return 1;
    if (norm.includes('centraletech')) return 2;
    return 3;
  };

  const filteredAnnouncements = announcements.filter((a) => {
    // Drop expired announcements
    if (a.expiresAt && new Date(a.expiresAt).getTime() < Date.now()) return false;
    if (selectedClubFilter === 'ALL') return true;
    return clubMatches(a.clubName, selectedClubFilter);
  });

  // Default ordering:
  // 1. Scolarité & Campus Manager first
  // 2. CentraleTech second
  // 3. Other clubs alphabetically by club name
  // Secondary: newest first
  const displayedAnnouncements = [...filteredAnnouncements].sort((a, b) => {
    const pA = getSortPriority(a.clubName);
    const pB = getSortPriority(b.clubName);
    if (pA !== pB) return pA - pB;

    if (pA === 3 && pB === 3) {
      const cmp = a.clubName.localeCompare(b.clubName);
      if (cmp !== 0) return cmp;
    }

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const currentPromoPdf = edtPdfs.find((e) => e.promo === selectedPromo);
  const savedPdfUrl = currentPromoPdf?.pdfDataUrl;
  const activePdfUrl = savedPdfUrl || '';
  const activePdfName = currentPromoPdf?.fileName || `EDT_${selectedPromo}_${targetWeek.mondayStr}.pdf`;

  return (
    <div className="w-full">
      {/* ======================================================== */}
      {/* 0. COMPACT NEO-BAUHAUS HERO SECTION (EQUAL-HEIGHT GRID)  */}
      {/* ======================================================== */}
      <section className="w-full bg-[#0B3B46] bg-bauhaus-grid text-white py-8 lg:py-10 border-b border-white/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 lg:gap-6 items-stretch">
            {/* LEFT: Compact 2x2 Bauhaus Geometric Tile Grid (equal height to right box) */}
            <div className="w-full max-w-[260px] mx-auto lg:mx-0 aspect-square lg:aspect-auto lg:min-h-[250px] grid grid-cols-2 grid-rows-2 border border-white/40 bg-[#072A32]">
                {/* Tile 1 (Top-Left): Official École Centrale Casablanca Logo */}
                <div className="bg-white border-r border-b border-white/30 p-6 flex items-center justify-center">
                  <img
                    src="/CENTRALE_CASA_LOGO_OK.png"
                    alt="École Centrale Casablanca"
                    className="w-full h-full object-contain"
                  />
                </div>

                {/* Tile 2 (Top-Right): White & Petrol-Teal Split Pinwheel Triangles */}
                <div className="bg-[#072A32] border-b border-white/30 overflow-hidden">
                  <svg aria-hidden="true" viewBox="0 0 100 100" className="w-full h-full block" preserveAspectRatio="none">
                    <polygon points="0,0 50,0 50,50" fill="#0B3B46" />
                    <polygon points="0,0 0,50 50,50" fill="#F4F7F7" />
                    <polygon points="50,0 100,0 50,50" fill="#F4F7F7" />
                    <polygon points="100,0 100,50 50,50" fill="#0B3B46" />
                    <polygon points="0,50 50,50 0,100" fill="#0B3B46" />
                    <polygon points="50,50 50,100 0,100" fill="#F4F7F7" />
                    <polygon points="50,50 100,50 100,100" fill="#F4F7F7" />
                    <polygon points="50,50 50,100 100,100" fill="#0B3B46" />
                  </svg>
                </div>

                {/* Tile 3 (Bottom-Left): Soft Lavender 3x3 Petrol Dot-Matrix */}
                <div className="bg-[#A799FF] border-r border-white/30 p-3 grid grid-cols-3 grid-rows-3 gap-2 place-items-center">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <span key={idx} className="w-full h-full rounded-full bg-[#0B3B46]" />
                  ))}
                </div>

                {/* Tile 4 (Bottom-Right): Warm Gold Concentric Quarter-Arcs */}
                <div className="bg-[#F4C430] overflow-hidden">
                  <svg aria-hidden="true" viewBox="0 0 100 100" className="w-full h-full block">
                    <path d="M 100 18 A 82 82 0 0 0 18 100" fill="none" stroke="#0B3B46" strokeWidth="8" />
                    <path d="M 100 46 A 54 54 0 0 0 46 100" fill="none" stroke="#0B3B46" strokeWidth="8" />
                    <path d="M 100 74 A 26 26 0 0 0 74 100" fill="none" stroke="#0B3B46" strokeWidth="8" />
                  </svg>
                </div>
              </div>

              {/* RIGHT: 1px White-Bordered Architectural Hero Box (equal height) */}
              <div className="border border-white/40 bg-[#072A32]/65 px-6 py-7 sm:px-10 sm:py-8 text-center flex flex-col items-center justify-center space-y-4">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold uppercase tracking-tight leading-[1.06] text-white">
                  VOTRE PORTAIL CAMPUS
                </h1>

                <p className="text-sm sm:text-base text-white/85 max-w-xl leading-relaxed">
                  Réservez vos salles, boxes BiblioBox, créneaux de laverie et terrains sportifs &amp; musique,
                  et suivez les annonces associatives et emplois du temps en un seul espace.
                </p>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setCurrentTab('rooms')}
                    className="bg-[#0F9D84] text-white border border-[#0F9D84] hover:bg-white hover:text-[#0B3B46] hover:border-white hover:shadow-[4px_4px_0px_#F4C430] hover:-translate-x-0.5 hover:-translate-y-0.5 font-display font-bold text-sm px-7 py-3 rounded-none inline-flex items-center gap-2 active:translate-x-0 active:translate-y-0"
                  >
                    <span>Réserver une salle</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
      </section>

      {/* ======================================================== */}
      {/* WORKSPACE CANVAS BELOW HERO (#F4F7F7 SWISS GRID)         */}
      {/* ======================================================== */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-8">
        {/* Unread Notifications Banner (e.g. BDS cancellation / prioritization alerts) */}
        {userNotifications.some((n) => !n.read) && (
          <div className="space-y-2.5">
            {userNotifications
              .filter((n) => !n.read)
              .map((notif) => (
                <div
                  key={notif.id}
                  className="bg-[#FEF6DC] border border-[#0B3B46] p-4 rounded-none flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-display font-bold text-xs text-[#0B3B46] uppercase tracking-wide">
                        {notif.title}
                      </h4>
                      <p className="text-xs text-[#0B3B46]/80 mt-1 leading-relaxed">
                        {notif.message}
                      </p>
                      <span className="text-[10px] font-mono text-[#92400E] font-medium mt-1.5 inline-block">
                        Reçue le{' '}
                        {new Date(notif.createdAt).toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMarkNotifRead(notif.id)}
                    className="bg-white hover:bg-[#0B3B46] hover:text-white border border-[#0B3B46] text-[#0B3B46] text-xs px-3.5 py-1.5 rounded-none font-semibold shrink-0"
                  >
                    Marquer comme lu
                  </button>
                </div>
              ))}
          </div>
        )}

        {/* ======================================================== */}
        {/* 1. ACCÈS DIRECT AUX SERVICES DU CAMPUS (6-CARD GRID)     */}
        {/* ======================================================== */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xs font-extrabold uppercase text-[#0B3B46] ecc-canvas-heading tracking-[0.14em] flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-[#0F9D84] inline-block" aria-hidden="true" />
              <span>ACCÈS DIRECT AUX SERVICES DU CAMPUS</span>
            </h2>
            <span className="hidden sm:block h-px flex-1 bg-[#0B3B46]/20" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* 1. Salles & Amphis (internal →) */}
            <button
              type="button"
              onClick={() => setCurrentTab('rooms')}
              className="group bg-white rounded-none border border-[#0B3B46]/20 hover:border-[#0B3B46] hover:shadow-[4px_4px_0px_#0B3B46] hover:-translate-x-0.5 hover:-translate-y-0.5 p-5 flex flex-col items-center justify-center gap-3 text-center"
            >
              <Landmark className="w-7 h-7 text-[#0B3B46] group-hover:text-[#0F9D84]" strokeWidth={1.6} />
              <span className="text-xs sm:text-[13px] font-display font-bold text-[#0B3B46] inline-flex items-center gap-1">
                <span>Salles &amp; Amphis</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0F9D84]" />
              </span>
            </button>

            {/* 2. BiblioBox (internal →) */}
            <button
              type="button"
              onClick={() => setCurrentTab('biblio')}
              className="group bg-white rounded-none border border-[#0B3B46]/20 hover:border-[#0B3B46] hover:shadow-[4px_4px_0px_#0B3B46] hover:-translate-x-0.5 hover:-translate-y-0.5 p-5 flex flex-col items-center justify-center gap-3 text-center"
            >
              <BookOpen className="w-7 h-7 text-[#0B3B46] group-hover:text-[#0F9D84]" strokeWidth={1.6} />
              <span className="text-xs sm:text-[13px] font-display font-bold text-[#0B3B46] inline-flex items-center gap-1">
                <span>BiblioBox</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0F9D84]" />
              </span>
            </button>

            {/* 3. Laundry (internal →) */}
            <button
              type="button"
              onClick={() => setCurrentTab('laundry')}
              className="group bg-white rounded-none border border-[#0B3B46]/20 hover:border-[#0B3B46] hover:shadow-[4px_4px_0px_#0B3B46] hover:-translate-x-0.5 hover:-translate-y-0.5 p-5 flex flex-col items-center justify-center gap-3 text-center"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-7 h-7 text-[#0B3B46] group-hover:text-[#0F9D84]"
              >
                <rect x="4" y="2" width="16" height="20" rx="1" />
                <line x1="4" y1="7" x2="20" y2="7" />
                <circle cx="8" cy="4.5" r="0.6" fill="currentColor" />
                <circle cx="11" cy="4.5" r="0.6" fill="currentColor" />
                <circle cx="12" cy="14" r="4.5" />
                <path d="M9.2 14.5c1-1.2 2-.2 2.8.5s1.8.8 2.8-.5" />
              </svg>
              <span className="text-xs sm:text-[13px] font-display font-bold text-[#0B3B46] inline-flex items-center gap-1">
                <span>Laundry</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0F9D84]" />
              </span>
            </button>

            {/* 4. Sports & Musique (internal →) */}
            <button
              type="button"
              onClick={() => setCurrentTab('sports')}
              className="group bg-white rounded-none border border-[#0B3B46]/20 hover:border-[#0B3B46] hover:shadow-[4px_4px_0px_#0B3B46] hover:-translate-x-0.5 hover:-translate-y-0.5 p-5 flex flex-col items-center justify-center gap-3 text-center"
            >
              <Dumbbell className="w-7 h-7 text-[#0B3B46] group-hover:text-[#0F9D84]" strokeWidth={1.6} />
              <span className="text-xs sm:text-[13px] font-display font-bold text-[#0B3B46] inline-flex items-center gap-1">
                <span>Sports &amp; Musique</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0F9D84]" />
              </span>
            </button>

            {/* 5. Edunao (external ↗ + distinct GraduationCap icon) */}
            <a
              href={settings.edunao_url}
              target="_blank"
              rel="noopener noreferrer"
              className="group bg-white rounded-none border border-[#0B3B46]/20 hover:border-[#0B3B46] hover:shadow-[4px_4px_0px_#0B3B46] hover:-translate-x-0.5 hover:-translate-y-0.5 p-5 flex flex-col items-center justify-center gap-3 text-center"
            >
              <GraduationCap className="w-7 h-7 text-[#0B3B46] group-hover:text-[#0F9D84]" strokeWidth={1.6} />
              <span className="text-xs sm:text-[13px] font-display font-bold text-[#0B3B46] inline-flex items-center gap-1">
                <span>Edunao</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#0F9D84]" />
              </span>
            </a>

            {/* 6. ProES (external ↗) */}
            <a
              href={settings.proes_url}
              target="_blank"
              rel="noopener noreferrer"
              className="group bg-white rounded-none border border-[#0B3B46]/20 hover:border-[#0B3B46] hover:shadow-[4px_4px_0px_#0B3B46] hover:-translate-x-0.5 hover:-translate-y-0.5 p-5 flex flex-col items-center justify-center gap-3 text-center"
            >
              <Settings className="w-7 h-7 text-[#0B3B46] group-hover:text-[#0F9D84]" strokeWidth={1.6} />
              <span className="text-xs sm:text-[13px] font-display font-bold text-[#0B3B46] inline-flex items-center gap-1">
                <span>ProES</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#0F9D84]" />
              </span>
            </a>
          </div>
        </section>

        {/* ======================================================== */}
        {/* 2. TABLEAU DE BORD DE VIE ASSOCIATIVE                    */}
        {/* ======================================================== */}
        <section className="bg-white rounded-none border border-[#0B3B46]/25 relative overflow-hidden">
          {/* Board Header Bar */}
          <div className="p-5 sm:p-6 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B3B46] tracking-tight">
                  Tableau de Bord de Vie Associative
                </h2>
                <span className="inline-flex items-center text-[11px] font-mono font-semibold bg-[#E6F5F2] text-[#0B3B46] px-2.5 py-0.5 rounded-none border border-[#0F9D84]">
                  {filteredAnnouncements.length} {filteredAnnouncements.length > 1 ? 'annonces épinglées' : 'annonce épinglée'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {!canPostOnBoard
                  ? "Affichage des affiches officielles • Publication réservée aux clubs et à l'administration"
                  : 'Connecté en tant que responsable associatif / administration'}
              </p>
            </div>

            {/* Sharp Rectangular Action Buttons */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="bg-white hover:bg-[#0B3B46] text-[#0B3B46] hover:text-white border border-[#0B3B46]/35 hover:border-[#0B3B46] px-3.5 py-2 rounded-none text-xs font-semibold flex items-center gap-1.5"
                title="Marquer toutes les annonces comme lues et désactiver les alertes nouveau"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Tout marquer comme vu</span>
              </button>

              <button
                type="button"
                onClick={handleAutoArrange}
                className="bg-white hover:bg-[#0B3B46] text-[#0B3B46] hover:text-white border border-[#0B3B46]/35 hover:border-[#0B3B46] px-3.5 py-2 rounded-none text-xs font-semibold flex items-center gap-1.5"
                title="Réorganiser automatiquement les affiches en grille ordonnée"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Réorganiser le tableau</span>
              </button>

              {canPostOnBoard && (
                <button
                  type="button"
                  onClick={() => {
                    setPinModalError(null);
                    setShowPinModal(true);
                  }}
                  className="bg-[#0F9D84] hover:bg-[#0B826D] text-white border border-[#0F9D84] font-semibold px-4 py-2 rounded-none text-xs flex items-center gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Épingler une Annonce</span>
                </button>
              )}
            </div>
          </div>

          {/* Tight Swiss Club Filter Tags (fits cleanly on 1 desktop row, no orphan) */}
          <div className="px-5 sm:px-6 py-3.5 bg-[#F4F7F7]/70 flex flex-wrap items-center gap-1.5 text-xs border-b border-slate-200">
            <button
              type="button"
              onClick={() => handleSelectClubFilter('ALL')}
              className={`px-2.5 py-1 rounded-none text-xs font-semibold whitespace-nowrap border ${selectedClubFilter === 'ALL'
                  ? 'bg-[#0B3B46] text-white border-[#0B3B46]'
                  : 'bg-white text-[#0B3B46] border-[#0B3B46]/30 hover:border-[#0B3B46]'
                }`}
            >
              Tous les clubs
            </button>
            {CLUBS_LIST.map((club) => {
              const isSelected = selectedClubFilter === club.tag;
              const hasUnread = clubHasUnread(club.tag, club.name);

              return (
                <button
                  key={club.email}
                  type="button"
                  onClick={() => handleSelectClubFilter(club.tag)}
                  className={`px-2.5 py-1 rounded-none text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border ${isSelected
                      ? club.activeClass
                      : hasUnread
                        ? 'bg-[#FEF6DC] text-[#0B3B46] border-[#0B3B46]'
                        : 'bg-white text-[#0B3B46] border-[#0B3B46]/30 hover:border-[#0B3B46] hover:bg-[#F4F7F7]'
                    }`}
                  title={hasUnread ? `${club.tag} a de nouvelles annonces récentes !` : club.name}
                >
                  <span>{club.tag}</span>
                  {hasUnread && (
                    <span className="w-1.5 h-1.5 bg-[#0F9D84] inline-block shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Editorial Notice Area */}
          <div className="min-h-[240px] bg-white p-5 sm:p-6 relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {loadingAnnouncements ? (
              <div className="col-span-full py-20 text-center text-ecc-muted font-mono text-xs">
                Chargement du tableau d'affichage des associations...
              </div>
            ) : displayedAnnouncements.length === 0 ? (
              <div className="col-span-full py-16 text-center text-ecc-muted text-sm">
                Aucune annonce épinglée pour le moment sur ce tableau.
              </div>
            ) : (
              displayedAnnouncements.map((item) => {
                const isUnread = isAnnouncementUnread(item);

                return (
                  <div
                    key={item.id}
                    onClick={() => markAnnouncementsAsRead([item.id])}
                    className={`bg-ecc-surface text-ecc-navy rounded-card border p-4 sm:p-5 relative hover:border-ecc-border-strong hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer ${isUnread
                        ? 'border-ecc-amber-border ring-1 ring-ecc-amber-border'
                        : 'border-ecc-border'
                      }`}
                  >
                    {/* Header: Club Badge + Unread Highlight */}
                    <div className="flex items-center justify-between border-b border-ecc-border pb-3 mb-3 gap-2">
                      <span className="font-medium text-[11px] tracking-wide text-ecc-teal-dark bg-ecc-teal-tint px-2.5 py-0.5 rounded-pill border border-ecc-teal-border truncate">
                        {item.clubName}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isUnread && (
                          <span className="bg-ecc-amber-tint text-ecc-amber border border-ecc-amber-border text-[10px] font-semibold px-2 py-0.5 rounded-pill tracking-wide">
                            NOUVEAU
                          </span>
                        )}
                        {item.expiresAt && (
                          <span className="text-[10px] text-ecc-muted font-mono flex items-center gap-0.5">
                            <Clock className="w-3 h-3 text-ecc-muted" />
                            {Math.max(
                              0,
                              Math.ceil(
                                (new Date(item.expiresAt).getTime() - Date.now()) / 86400000
                              )
                            )}
                            j
                          </span>
                        )}
                        {user && (item.createdById === user.id || user.role === 'PLATFORM_ADMIN') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAnnouncement(item.id);
                            }}
                            className="text-ecc-muted hover:text-ecc-danger p-1 rounded-control hover:bg-ecc-danger-tint ml-0.5"
                            title="Retirer cette affiche du tableau"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Flyer Image Attachment */}
                    {item.imageUrl && (
                      <div className="mb-3 rounded-control overflow-hidden border border-ecc-border aspect-square max-h-48 bg-ecc-canvas flex items-center justify-center">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      </div>
                    )}

                    {!item.imageUrl && item.attachments?.find((file: any) => file.mimeType?.startsWith('image/')) && (() => {
                      const flyer = item.attachments.find((file: any) => file.mimeType?.startsWith('image/'));
                      return (
                        <button
                          type="button"
                          className="mb-3 w-full overflow-hidden rounded-control border border-ecc-border"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenAttachment(flyer);
                          }}
                          aria-label={`Voir ${flyer.name}`}
                        >
                          <img src={flyer.url} alt={flyer.name} className="w-full max-h-48 object-contain bg-ecc-canvas" />
                        </button>
                      );
                    })()}

                    {!item.imageUrl && item.attachments?.find((file: any) => file.mimeType === 'application/pdf') && (() => {
                      const document = item.attachments.find((file: any) => file.mimeType === 'application/pdf');
                      return (
                        <div className="mb-3 space-y-1.5">
                          <iframe
                            title={document.name}
                            src={document.url + '#toolbar=0&navpanes=0&view=FitH'}
                            className="w-full h-64 border border-ecc-border rounded-control bg-ecc-surface"
                          />
                          <button
                            type="button"
                            className="text-xs font-medium text-ecc-teal-dark hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenAttachment(document);
                            }}
                          >
                            Agrandir l'affiche
                          </button>
                        </div>
                      );
                    })()}

                    {/* Content: Title & Text */}
                    <div className="space-y-2 flex-1">
                      <h3
                        className={`font-display text-ecc-navy leading-snug ${item.fontStyle === 'large'
                            ? 'text-lg font-bold'
                            : item.fontStyle === 'bold'
                              ? 'text-base font-bold'
                              : item.fontStyle === 'small'
                                ? 'text-xs font-semibold'
                                : 'text-sm font-bold'
                          }`}
                      >
                        {item.title}
                      </h3>
                      <p className="text-ecc-navy-soft text-xs leading-relaxed whitespace-pre-line font-sans">
                        {item.description}
                      </p>
                    </div>

                    {/* File Attachments (PDF, DOCX, PPTX) */}
                    {item.attachments && item.attachments.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-ecc-border space-y-1.5">
                        <span className="text-[10px] text-ecc-muted font-semibold uppercase tracking-wider block">
                          Documents joints :
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {item.attachments.map((file: any, fIdx: number) => (
                            <button
                              key={fIdx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markAnnouncementsAsRead([item.id]);
                                handleOpenAttachment(file);
                              }}
                              className="bg-ecc-canvas hover:border-ecc-teal text-ecc-navy px-2.5 py-1 rounded-pill text-[11px] font-medium border border-ecc-border flex items-center gap-1.5 cursor-pointer text-left"
                              title={`Ouvrir / Télécharger ${file.name}`}
                            >
                              <FileText className="w-3 h-3 text-ecc-teal-dark shrink-0" />
                              <span className="truncate max-w-[130px]">{file.name}</span>
                              <Download className="w-2.5 h-2.5 text-ecc-muted shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Footer link or event date */}
                    {(item.eventDate || item.registrationLink) && (
                      <div className="mt-4 pt-3 border-t border-ecc-border flex items-center justify-between text-[11px]">
                        {item.eventDate ? (
                          <span className="text-ecc-muted flex items-center gap-1 font-mono text-[11px]">
                            <Calendar className="w-3 h-3 text-ecc-teal-dark" />
                            {new Date(item.eventDate).toLocaleDateString('fr-FR')}
                          </span>
                        ) : (
                          <span />
                        )}

                        {item.registrationLink && (
                          <a
                            href={item.registrationLink}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAnnouncementsAsRead([item.id]);
                            }}
                            className="bg-ecc-navy hover:bg-ecc-teal text-white px-3 py-1 rounded-pill text-[11px] font-medium inline-flex items-center gap-1"
                          >
                            <span>Participer</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* ======================================================== */}
        {/* 2. SECTION INFÉRIEURE EN DEUX COLONNES                   */}
        {/* Colonne 1: Emplois du Temps (PDF Officiel)               */}
        {/* Colonne 2: Navettes Campus                               */}
        {/* ======================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* ====================================================== */}
          {/* COLONNE 1 : EMPLOIS DU TEMPS (PDF HEBDOMADAIRE OFFICIEL) */}
          {/* ====================================================== */}
          <section className="bg-ecc-surface rounded-card border border-ecc-border p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-ecc-border pb-4 gap-3">
              <div className="flex items-start gap-2.5">
                <FileText className="w-5 h-5 text-ecc-teal-dark mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-display font-bold text-ecc-navy text-base leading-tight tracking-editorial-sm">
                    Emploi du Temps Officiel (EDT)
                  </h3>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-xs font-mono text-ecc-muted">
                      {targetWeek.weekLabel}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-pill border ${targetWeek.isNextWeek
                          ? 'bg-ecc-amber-tint text-ecc-amber border-ecc-amber-border'
                          : 'bg-ecc-teal-tint text-ecc-teal-dark border-ecc-teal-border'
                        }`}
                    >
                      {targetWeek.isNextWeek ? 'Prochaine semaine' : 'Semaine en cours'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activePdfUrl || '#edt-non-publie'}
                  target={activePdfUrl ? '_blank' : undefined}
                  rel={activePdfUrl ? 'noopener noreferrer' : undefined}
                  aria-disabled={!activePdfUrl}
                  onClick={(e) => {
                    if (!activePdfUrl) e.preventDefault();
                  }}
                  className={`bg-ecc-surface text-ecc-navy font-medium px-3 py-1.5 rounded-pill text-xs inline-flex items-center gap-1 border border-ecc-border ${
                    activePdfUrl ? 'hover:border-ecc-navy' : 'opacity-50 cursor-not-allowed'
                  }`}
                  title={activePdfUrl ? 'Ouvrir le PDF en plein écran' : 'Aucun EDT publié pour cette promotion'}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Plein écran</span>
                </a>

                <a
                  href={activePdfUrl || '#edt-non-publie'}
                  download={activePdfUrl ? activePdfName : undefined}
                  aria-disabled={!activePdfUrl}
                  onClick={(e) => {
                    if (!activePdfUrl) e.preventDefault();
                  }}
                  className={`bg-ecc-navy text-white font-medium px-3.5 py-1.5 rounded-pill text-xs inline-flex items-center gap-1.5 ${
                    activePdfUrl ? 'hover:bg-ecc-teal' : 'opacity-50 cursor-not-allowed'
                  }`}
                  title={activePdfUrl ? "Télécharger l'EDT officiel au format PDF" : 'Aucun EDT publié pour cette promotion'}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger .pdf</span>
                </a>
              </div>
            </div>

            {/* Promo Selector Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-ecc-canvas p-2.5 rounded-control border border-ecc-border">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-semibold text-ecc-muted uppercase tracking-wider mr-0.5">
                  Ingénieur :
                </span>
                {PROMO_LIST.filter((p) => p.cycle === 'INGENIEUR').map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setSelectedPromo(p.key)}
                    className={`px-2.5 py-1 rounded-pill text-xs font-medium border ${selectedPromo === p.key
                        ? 'bg-ecc-teal text-white border-ecc-teal font-semibold'
                        : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
                      }`}
                    title={p.fullName}
                  >
                    {p.label}
                  </button>
                ))}

                <span className="text-[10px] font-semibold text-ecc-muted uppercase tracking-wider mx-1 pl-2 border-l border-ecc-border">
                  Bachelor :
                </span>
                {PROMO_LIST.filter((p) => p.cycle === 'BACHELOR').map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setSelectedPromo(p.key)}
                    className={`px-2.5 py-1 rounded-pill text-xs font-medium border ${selectedPromo === p.key
                        ? 'bg-ecc-teal text-white border-ecc-teal font-semibold'
                        : 'bg-ecc-surface text-ecc-navy-soft border-ecc-border hover:border-ecc-border-strong'
                      }`}
                    title={p.fullName}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="text-[11px] text-ecc-muted font-mono truncate max-w-[220px]">
                {activePdfName}
              </div>
            </div>

            {/* SCOLARITE ADMIN ONLY: Dedicated Weekly PDF Upload Area */}
            {user && isScolariteAdmin(user) && (
              <form
                onSubmit={handleUploadEdtPdf}
                className="bg-ecc-teal-tint/60 border border-ecc-teal-border rounded-control p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <FileUp className="w-4 h-4 text-ecc-teal-dark" />
                    <span className="text-xs font-semibold text-ecc-navy">
                      Service Scolarité — Mettre à jour l'EDT PDF (Chaque vendredi)
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold bg-ecc-surface text-ecc-teal-dark border border-ecc-teal-border px-2.5 py-0.5 rounded-pill">
                    Admin Scolarité
                  </span>
                </div>

                {uploadSuccess && (
                  <div className="bg-ecc-surface text-ecc-teal-dark text-xs p-2.5 rounded-control border border-ecc-teal-border flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-ecc-teal-dark" />
                    <span>{uploadSuccess}</span>
                  </div>
                )}

                {uploadError && (
                  <div className="bg-ecc-danger-tint text-ecc-danger text-xs p-2.5 rounded-control border border-ecc-danger-border flex items-center gap-1.5 font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0 text-ecc-danger" />
                    <span>{uploadError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={uploadPromo}
                    onChange={(e) => setUploadPromo(e.target.value)}
                    className="bg-ecc-surface border border-ecc-border rounded-control px-2.5 py-1.5 text-xs font-medium text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  >
                    {PROMO_LIST.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.fullName} ({p.label})
                      </option>
                    ))}
                  </select>

                  <label className="flex-1 min-w-[200px] cursor-pointer bg-ecc-surface border border-dashed border-ecc-teal-border hover:border-ecc-teal rounded-control px-3 py-1.5 text-xs text-ecc-navy-soft flex items-center justify-between">
                    <span className="truncate">
                      {uploadFile ? uploadFile.name : 'Sélectionner le nouveau PDF hebdomadaire...'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setUploadFile(e.target.files[0]);
                          setUploadError(null);
                          setUploadSuccess(null);
                        }
                      }}
                    />
                    <Upload className="w-3.5 h-3.5 text-ecc-teal-dark ml-2 shrink-0" />
                  </label>

                  <button
                    type="submit"
                    disabled={uploadingPdf || !uploadFile}
                    className="bg-ecc-teal hover:bg-ecc-teal-dark disabled:opacity-50 text-white font-medium px-3.5 py-1.5 rounded-pill text-xs flex items-center gap-1"
                  >
                    {uploadingPdf ? 'Téléversement...' : 'Publier le PDF'}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        setUploadError(null);
                        const res = await apiRequest<{ message: string; edtPdfs: EdtPdfEntry[] }>(
                          '/edt/reset',
                          {
                            method: 'POST',
                            body: JSON.stringify({ promo: uploadPromo }),
                          },
                          token
                        );
                        setUploadSuccess(res.message || `EDT ${uploadPromo} réinitialisé au document officiel !`);
                        setUploadFile(null);
                        await loadEdtPdfs();
                      } catch (err: any) {
                        setUploadError(err.message || 'Erreur lors de la réinitialisation.');
                      }
                    }}
                    className="bg-ecc-surface hover:border-ecc-navy text-ecc-navy border border-ecc-border font-medium px-3 py-1.5 rounded-pill text-xs flex items-center gap-1"
                    title="Rétablir l'emploi du temps prévisionnel officiel fourni par la Scolarité"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-ecc-teal-dark" />
                    Rétablir l'officiel
                  </button>
                </div>
              </form>
            )}

            {/* Embedded PDF Viewer */}
            <div className="border border-ecc-border rounded-control overflow-hidden bg-ecc-canvas min-h-[500px]">
              {edtLoading ? (
                <div className="p-12 text-center text-ecc-muted font-mono text-xs">
                  Chargement de l'emploi du temps officiel...
                </div>
              ) : !activePdfUrl ? (
                <div className="p-16 text-center text-ecc-muted space-y-3">
                  <FileText className="w-10 h-10 text-ecc-border-strong mx-auto" />
                  <h4 className="font-display font-bold text-ecc-navy text-sm">
                    Emploi du temps {PROMO_LIST.find((p) => p.key === selectedPromo)?.fullName || selectedPromo} non encore publié
                  </h4>
                  <p className="text-xs text-ecc-muted max-w-sm mx-auto">
                    Le Service Scolarité publiera le planning hebdomadaire pour cette promotion très prochainement.
                  </p>
                </div>
              ) : (
                <iframe
                  src={activePdfUrl}
                  className="w-full h-[520px] bg-ecc-surface border-0"
                  title={`Emploi du temps ${selectedPromo}`}
                />
              )}
            </div>

            <div className="text-[11px] text-ecc-muted flex flex-wrap items-center justify-between gap-2 pt-1">
              <span>
                Document officiel géré par le Service Scolarité de l'ECC.
              </span>
              <span className="font-mono">
                {targetWeek.isNextWeek ? 'Semaine prochaine (lundi)' : 'Semaine en cours'}
              </span>
            </div>
          </section>

          {/* ====================================================== */}
          {/* COLONNE 2 : NAVETTES CAMPUS                            */}
          {/* ====================================================== */}
          <section className="bg-ecc-surface rounded-card border border-ecc-border p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between border-b border-ecc-border pb-4 gap-3">
              <div className="flex items-center gap-2.5">
                <Bus className="w-5 h-5 text-ecc-teal-dark shrink-0" />
                <h3 className="font-display font-bold text-ecc-navy text-base tracking-editorial-sm">
                  Navettes Campus
                </h3>
              </div>

              {/* Toggle between the 2 official shuttle plannings */}
              <div className="flex items-center gap-1 bg-ecc-canvas p-1 rounded-pill border border-ecc-border text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setSelectedNavetteTab('STUDENT')}
                  className={`px-3 py-1 rounded-pill ${selectedNavetteTab === 'STUDENT'
                      ? 'bg-ecc-navy text-white font-semibold'
                      : 'text-ecc-muted hover:text-ecc-navy'
                    }`}
                >
                  Navette Étudiant
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedNavetteTab('STAGIAIRES')}
                  className={`px-3 py-1 rounded-pill ${selectedNavetteTab === 'STAGIAIRES'
                      ? 'bg-ecc-navy text-white font-semibold'
                      : 'text-ecc-muted hover:text-ecc-navy'
                    }`}
                >
                  Navette Stagiaires
                </button>
              </div>
            </div>

            {/* Crisp Editorial Shuttle Schedule Table */}
            <div className="overflow-x-auto rounded-control border border-ecc-border">
              {selectedNavetteTab === 'STUDENT' ? (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-ecc-canvas border-b border-ecc-border text-left text-[10px] font-semibold uppercase tracking-wider text-ecc-muted">
                      <th className="p-2.5 border-r border-ecc-border">Jours</th>
                      <th className="p-2.5 border-r border-ecc-border">Service</th>
                      <th className="p-2.5 border-r border-ecc-border text-center">Places</th>
                      <th className="p-2.5 border-r border-ecc-border">Départ</th>
                      <th className="p-2.5 border-r border-ecc-border">Arrivée</th>
                      <th className="p-2.5 border-r border-ecc-border text-center">Heure D.</th>
                      <th className="p-2.5 text-center">Heure A.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ecc-border text-ecc-navy">
                    {settings.shuttle_student_rows.map((row, idx, rows) => {
                      const isGroupStart =
                        idx === 0 ||
                        rows[idx - 1].days !== row.days ||
                        rows[idx - 1].service !== row.service;
                      let groupSpan = 1;
                      if (isGroupStart) {
                        while (
                          idx + groupSpan < rows.length &&
                          rows[idx + groupSpan].days === row.days &&
                          rows[idx + groupSpan].service === row.service
                        ) {
                          groupSpan++;
                        }
                      }
                      const isSunday = row.days.toLowerCase().includes('dimanche');
                      const isSaturday = row.days.toLowerCase().includes('samedi');
                      const dayBg = isSunday
                        ? 'bg-ecc-amber-tint text-ecc-amber'
                        : isSaturday
                          ? 'bg-ecc-canvas text-ecc-navy'
                          : 'bg-ecc-teal-tint/60 text-ecc-navy';
                      const serviceBg = isSunday
                        ? 'bg-ecc-amber-tint/50'
                        : isSaturday
                          ? 'bg-ecc-canvas/60'
                          : 'bg-ecc-teal-tint/30';

                      return (
                        <tr key={`${row.days}-${row.departure}-${row.depTime}-${idx}`} className="bg-ecc-surface hover:bg-ecc-canvas/60">
                          {isGroupStart && (
                            <>
                              <td rowSpan={groupSpan} className={`${dayBg} border-r border-ecc-border font-semibold text-center p-2.5 w-24`}>
                                {row.days}
                              </td>
                              <td rowSpan={groupSpan} className={`${serviceBg} border-r border-ecc-border font-medium text-center p-2.5 text-ecc-navy-soft w-28`}>
                                {row.service}
                              </td>
                            </>
                          )}
                          <td className="border-r border-ecc-border font-mono text-center p-2 text-ecc-muted">{row.seats}</td>
                          <td className="border-r border-ecc-border p-2 font-medium">{row.departure}</td>
                          <td className="border-r border-ecc-border p-2 font-medium">{row.arrival}</td>
                          <td className="border-r border-ecc-border font-mono font-semibold text-center p-2">{row.depTime}</td>
                          <td className="font-mono font-semibold text-center p-2">{row.arrTime}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-ecc-canvas border-b border-ecc-border text-left text-[10px] font-semibold uppercase tracking-wider text-ecc-muted">
                      <th className="p-2.5 border-r border-ecc-border">Jours</th>
                      <th className="p-2.5 border-r border-ecc-border">Service</th>
                      <th className="p-2.5 border-r border-ecc-border text-center">Places</th>
                      <th className="p-2.5 border-r border-ecc-border">Départ</th>
                      <th className="p-2.5 border-r border-ecc-border">Arrêts</th>
                      <th className="p-2.5 text-center">Heure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ecc-border text-ecc-navy">
                    {(() => {
                      const trips = settings.shuttle_stagiaires_rows;
                      const totalStops = trips.reduce((sum, t) => sum + Math.max(1, t.stops.length), 0);
                      let renderedHeader = false;
                      return trips.flatMap((trip, tIdx) => {
                        const stops = trip.stops.length > 0 ? trip.stops : ['—'];
                        return stops.map((stop, sIdx) => {
                          const showGroupCols = !renderedHeader;
                          if (showGroupCols) renderedHeader = true;
                          return (
                            <tr key={`${trip.departure}-${trip.time}-${tIdx}-${sIdx}`} className="bg-ecc-surface">
                              {showGroupCols && (
                                <>
                                  <td rowSpan={totalStops} className="bg-ecc-teal-tint/60 border-r border-ecc-border font-semibold text-center p-2.5 text-ecc-navy w-24">
                                    {trip.days}
                                  </td>
                                  <td rowSpan={totalStops} className="bg-ecc-teal-tint/30 border-r border-ecc-border font-medium text-center p-2.5 text-ecc-navy-soft w-32">
                                    {trip.service}
                                  </td>
                                  <td rowSpan={totalStops} className="border-r border-ecc-border font-mono text-center p-2 text-ecc-muted">
                                    {trip.seats}
                                  </td>
                                </>
                              )}
                              {sIdx === 0 && (
                                <td rowSpan={stops.length} className="bg-ecc-canvas/70 border-r border-ecc-border font-semibold text-center p-2">
                                  {trip.departure}
                                </td>
                              )}
                              <td className="border-r border-ecc-border p-2">{stop}</td>
                              {sIdx === 0 && (
                                <td rowSpan={stops.length} className="font-mono font-semibold text-center p-2 w-16">
                                  {trip.time}
                                </td>
                              )}
                            </tr>
                          );
                        });
                      });
                    })()}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>

        {/* ======================================================== */}
        {/* MODALE D'ÉPINGLAGE D'UNE ANNONCE ASSOCIATIVE             */}
        {/* ======================================================== */}
        {showPinModal && (
          <div className="fixed inset-0 bg-ecc-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-ecc-surface rounded-card max-w-xl w-full border border-ecc-border overflow-hidden">
              <div className="bg-ecc-navy text-white px-6 py-4 flex items-center justify-between border-b border-ecc-navy-soft">
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 text-ecc-teal" />
                  <h3 className="font-display font-bold text-sm tracking-editorial-sm">Épingler une Annonce Associative</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  aria-label="Fermer"
                  className="text-white/70 hover:text-white p-1 rounded-pill hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateAnnouncement} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
                {pinModalError && (
                  <div className="p-3 bg-ecc-danger-tint border border-ecc-danger-border text-ecc-danger rounded-control font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-ecc-danger shrink-0" />
                    <span>{pinModalError}</span>
                  </div>
                )}
                <div className="bg-ecc-canvas p-3 rounded-control border border-ecc-border flex items-center justify-between gap-3">
                  <span className="font-semibold text-ecc-navy-soft">Publié au nom de :</span>
                  {user?.role === 'PLATFORM_ADMIN' ? (
                    <select
                      aria-label="Publié au nom de"
                      value={newClubName}
                      onChange={(e) => setNewClubName(e.target.value)}
                      className="bg-ecc-surface border border-ecc-border rounded-control px-3 py-1.5 text-xs font-semibold text-ecc-navy focus:outline-none focus:border-ecc-teal"
                    >
                      <option value="Centrale Tech">Centrale Tech</option>
                      <option value="Administration Centrale">Administration Centrale</option>
                      {CLUBS_LIST.filter((c) => c.name !== 'Centrale Tech').map((club) => (
                        <option key={club.email} value={club.name}>
                          {club.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="bg-ecc-navy text-white px-3 py-1 rounded-pill font-medium text-xs">
                      {inferredClubName}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Titre de l'annonce / événement *
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ex : Soirée Gala, Hackathon, Conférence..."
                    className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Description / Détails *
                  </label>
                  <textarea
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Informations, programme, intervenants..."
                    rows={3}
                    className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-ecc-navy mb-1.5">
                      Style typographique
                    </label>
                    <select
                      value={newFontStyle}
                      onChange={(e) => setNewFontStyle(e.target.value as any)}
                      className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                    >
                      <option value="normal">Normal</option>
                      <option value="bold">Gras accentué</option>
                      <option value="large">Grande taille (Titre marquant)</option>
                      <option value="small">Petite taille (Discret)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-ecc-navy mb-1.5">
                      Durée d'affichage (Disparition auto)
                    </label>
                    <select
                      value={newDurationDays}
                      onChange={(e) => setNewDurationDays(Number(e.target.value))}
                      className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                    >
                      <option value={3}>3 jours</option>
                      <option value={7}>1 semaine (Recommandé)</option>
                      <option value={14}>2 semaines</option>
                      <option value={30}>1 mois</option>
                    </select>
                  </div>
                </div>

                {/* Flyer URL or image */}
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Affiche carrée (Lien image / Flyer Instagram)
                  </label>
                  <input
                    type="url"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="https://... image PNG ou JPEG"
                    className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  />
                </div>

                {/* File upload supporting multiple formats */}
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Fichiers joints (PDF, PNG, JPEG, WEBP — Max 50 Mo au total)
                  </label>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={handleFileUpload}
                    className="w-full border border-ecc-border rounded-control p-1.5 text-xs file:mr-2.5 file:py-1 file:px-3 file:rounded-pill file:border file:border-ecc-border file:text-xs file:bg-ecc-canvas file:text-ecc-navy file:font-medium"
                  />
                  {attachedFiles.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {attachedFiles.map((f, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between bg-ecc-canvas p-2 rounded-control border border-ecc-border text-[11px]"
                        >
                          <span className="truncate max-w-[280px] font-medium text-ecc-navy">{f.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-ecc-muted font-mono">
                              {(f.size / 1024).toFixed(0)} Ko
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(idx)}
                              className="text-ecc-danger hover:opacity-75"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Registration Link */}
                <div>
                  <label className="block font-semibold text-ecc-navy mb-1.5">
                    Lien d'inscription ou billetterie (Optionnel)
                  </label>
                  <input
                    type="url"
                    value={newRegistrationLink}
                    onChange={(e) => setNewRegistrationLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full border border-ecc-border rounded-control p-2.5 text-xs bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-4 border-t border-ecc-border">
                  <button
                    type="button"
                    onClick={() => setShowPinModal(false)}
                    className="px-4 py-2 border border-ecc-border rounded-pill text-ecc-navy hover:border-ecc-navy font-medium"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPin}
                    className="px-5 py-2 bg-ecc-teal hover:bg-ecc-teal-dark text-white font-medium rounded-pill flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{submittingPin ? 'Publication...' : 'Épingler sur le tableau'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* MODALE DE PRÉVISUALISATION DES PIÈCES JOINTES (PDF & DOC) */}
        {/* ======================================================== */}
        {previewDoc && (
          <div className="fixed inset-0 bg-ecc-navy/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6">
            <div className="bg-ecc-surface rounded-card max-w-4xl w-full border border-ecc-border overflow-hidden flex flex-col max-h-[90vh]">
              {/* Header */}
              <div className="bg-ecc-navy text-white px-5 py-3.5 flex items-center justify-between shrink-0 border-b border-ecc-navy-soft">
                <div className="flex items-center gap-2.5 truncate mr-3">
                  <FileText className="w-4 h-4 text-ecc-teal shrink-0" />
                  <span className="font-display font-bold text-sm truncate">{previewDoc.name}</span>
                  {previewDoc.size > 0 && (
                    <span className="text-[10px] font-mono bg-white/10 text-white/80 px-2 py-0.5 rounded-pill">
                      {(previewDoc.size / (1024 * 1024)).toFixed(2)} Mo
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadAttachment(previewDoc)}
                    className="bg-ecc-teal hover:bg-ecc-teal-dark text-white px-3.5 py-1.5 rounded-pill text-xs font-medium flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Télécharger</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(null)}
                    aria-label="Fermer l'aperçu"
                    className="text-white/70 hover:text-white p-1 rounded-pill hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Document Content View */}
              <div className="flex-1 overflow-auto p-4 bg-ecc-canvas flex items-center justify-center min-h-[400px]">
                {isSafeAttachmentUrl(previewDoc.url) && previewDoc.name.toLowerCase().endsWith('.pdf') ? (
                  <iframe
                    src={previewDoc.url}
                    title={previewDoc.name}
                    className="w-full h-[70vh] border border-ecc-border rounded-control bg-ecc-surface"
                  />
                ) : isSafeAttachmentUrl(previewDoc.url) && /\.(png|jpe?g|webp|gif)$/i.test(previewDoc.name) ? (
                  <img
                    src={previewDoc.url}
                    alt={previewDoc.name}
                    className="max-h-[70vh] max-w-full object-contain rounded-control border border-ecc-border bg-ecc-surface"
                  />
                ) : (
                  <div className="bg-ecc-surface p-8 rounded-card border border-ecc-border text-center max-w-md space-y-4">
                    <FileText className="w-12 h-12 text-ecc-teal-dark mx-auto" />
                    <div>
                      <h4 className="font-display font-bold text-ecc-navy text-sm">{previewDoc.name}</h4>
                      <p className="text-xs text-ecc-muted mt-1">
                        Ce type de document peut être consulté en le téléchargeant directement.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(previewDoc)}
                      className="bg-ecc-navy hover:bg-ecc-teal text-white px-5 py-2 rounded-pill text-xs font-medium inline-flex items-center gap-2 mx-auto"
                    >
                      <Download className="w-4 h-4" />
                      <span>Télécharger le fichier</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
