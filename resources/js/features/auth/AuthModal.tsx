import React, { useState, useEffect } from 'react';
import { useAuth } from '../../lib/authContext';
import { useBackableOverlay } from '../../hooks/useBackableOverlay';
import { X, Lock, Mail, User, LogIn, UserPlus, KeyRound } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  resetContext?: { token: string; email: string } | null;
  onResetSuccess?: (message: string) => void;
}

type AuthMode = 'LOGIN' | 'REGISTER' | 'FORGOT_PASSWORD' | 'RESET_PASSWORD';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  resetContext,
  onResetSuccess,
}) => {
  const { login, register, forgotPassword, resetPassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useBackableOverlay('auth-modal', isOpen, onClose);

  useEffect(() => {
    if (resetContext?.token) {
      setMode('RESET_PASSWORD');
      if (resetContext.email) setEmail(resetContext.email);
      setPassword('');
      setPasswordConfirmation('');
      setError(null);
      setNotice(null);
    } else if (isOpen && mode === 'RESET_PASSWORD') {
      setMode('LOGIN');
    }
  }, [resetContext, isOpen]);

  if (!isOpen) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === 'REGISTER') {
        const message = await register({
          email,
          password,
          firstName,
          lastName,
        });
        if (message) setNotice(message);
        setLoading(false);
        return;
      }

      if (mode === 'FORGOT_PASSWORD') {
        const message = await forgotPassword(email);
        setNotice(message);
        setLoading(false);
        return;
      }

      if (mode === 'RESET_PASSWORD') {
        const message = await resetPassword({
          email,
          token: resetContext?.token || '',
          password,
          password_confirmation: passwordConfirmation,
        });
        setLoading(false);
        onClose();
        if (onResetSuccess) onResetSuccess(message);
        return;
      }

      await login(email, password);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Une erreur est survenue.');
    } finally {
      setLoading(false);
    }
  };

  const headerTitle =
    mode === 'REGISTER'
      ? 'Inscription Étudiant ECC'
      : mode === 'FORGOT_PASSWORD'
        ? 'Mot de passe oublié'
        : mode === 'RESET_PASSWORD'
          ? 'Nouveau mot de passe'
          : 'Connexion ECC Campus';

  return (
    <div
      className="fixed inset-0 z-50 bg-ecc-navy/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-ecc-surface rounded-card max-w-md w-full overflow-hidden border border-ecc-border">
        {/* Header */}
        <div className="bg-ecc-navy text-white px-6 py-4 flex justify-between items-center border-b border-ecc-navy-soft">
          <div>
            <h3 className="font-display font-bold text-base tracking-editorial-sm flex items-center gap-2">
              {mode === 'REGISTER' ? (
                <UserPlus className="w-4 h-4 text-ecc-teal" />
              ) : mode === 'FORGOT_PASSWORD' || mode === 'RESET_PASSWORD' ? (
                <KeyRound className="w-4 h-4 text-ecc-teal" />
              ) : (
                <LogIn className="w-4 h-4 text-ecc-teal" />
              )}
              {headerTitle}
            </h3>
            <p className="text-white/70 text-xs mt-0.5">
              Accès réservé @centrale-casablanca.ma
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-pill text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {error && (
            <div role="alert" className="bg-ecc-danger-tint text-ecc-danger p-3 rounded-control border border-ecc-danger-border font-medium">
              {error}
            </div>
          )}
          {notice && (
            <div className="bg-ecc-teal-tint text-ecc-teal-dark p-3 rounded-control border border-ecc-teal-border font-medium">
              {notice}
            </div>
          )}

          {mode === 'REGISTER' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Prénom *</label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-ecc-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Karim"
                    className="w-full pl-9 pr-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy placeholder:text-ecc-muted/70 focus:outline-none focus:border-ecc-teal"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-ecc-navy mb-1.5">Nom *</label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Alami"
                  className="w-full px-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy placeholder:text-ecc-muted/70 focus:outline-none focus:border-ecc-teal"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block font-semibold text-ecc-navy mb-1.5">
              Adresse e-mail institutionnelle *
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-ecc-muted absolute left-3 top-2.5" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="prenom.nom@centrale-casablanca.ma"
                className="w-full pl-9 pr-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy placeholder:text-ecc-muted/70 focus:outline-none focus:border-ecc-teal"
              />
            </div>
            {mode === 'REGISTER' && (
              <p className="text-[11px] text-ecc-muted mt-1.5">
                Domaine obligatoire : <strong className="text-ecc-navy">@centrale-casablanca.ma</strong>
              </p>
            )}
          </div>

          {mode !== 'FORGOT_PASSWORD' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="auth-password" className="block font-semibold text-ecc-navy">
                  {mode === 'RESET_PASSWORD' ? 'Nouveau mot de passe *' : 'Mot de passe *'}
                </label>
                {mode === 'LOGIN' && (
                  <button
                    type="button"
                    onClick={() => switchMode('FORGOT_PASSWORD')}
                    className="text-[11px] text-ecc-teal-dark hover:text-ecc-navy hover:underline font-medium"
                  >
                    Mot de passe oublié ?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-ecc-muted absolute left-3 top-2.5" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                />
              </div>
            </div>
          )}

          {mode === 'RESET_PASSWORD' && (
            <div>
              <label htmlFor="auth-password-confirm" className="block font-semibold text-ecc-navy mb-1.5">
                Confirmer le nouveau mot de passe *
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-ecc-muted absolute left-3 top-2.5" />
                <input
                  id="auth-password-confirm"
                  type="password"
                  required
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-ecc-border rounded-control bg-ecc-surface text-ecc-navy focus:outline-none focus:border-ecc-teal"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-ecc-navy hover:bg-ecc-teal text-white font-medium py-2.5 px-4 rounded-pill text-xs flex items-center justify-center gap-1.5 mt-2 disabled:opacity-50"
          >
            {loading
              ? 'Traitement...'
              : mode === 'REGISTER'
                ? 'Créer mon compte'
                : mode === 'FORGOT_PASSWORD'
                  ? 'Envoyer le lien de réinitialisation'
                  : mode === 'RESET_PASSWORD'
                    ? 'Enregistrer le nouveau mot de passe'
                    : 'Se connecter'}
          </button>

          <div className="text-center pt-3 border-t border-ecc-border">
            {mode === 'LOGIN' ? (
              <button
                type="button"
                onClick={() => switchMode('REGISTER')}
                className="text-xs text-ecc-teal-dark hover:text-ecc-navy hover:underline font-medium"
              >
                Pas encore de compte ? Créer un compte
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('LOGIN')}
                className="text-xs text-ecc-teal-dark hover:text-ecc-navy hover:underline font-medium"
              >
                Déjà inscrit ? Se connecter
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
