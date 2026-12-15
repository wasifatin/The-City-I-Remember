import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Mail, Sparkles, X } from 'lucide-react';
import { TurnstileWidget } from '@/components/security/TurnstileWidget';
import { useCity } from '@/context/CityContext';
import {
  getEnvOwnerGmail,
  getLinkedGmail,
  isCloudMultiUserMode,
  isGmailLockedOnly,
  sendMagicLinkSignIn,
  startGoogleOAuthSignIn,
} from '@/lib/api/authApi';
import { isSupabaseConfigured } from '@/lib/supabase';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    closeAuthModal,
    user,
    completeAuthSignIn,
    updateDisplayName,
    authError,
    clearAuthError,
  } = useCity();

  const [gmailInput, setGmailInput] = useState(() => getLinkedGmail());
  const [lockToGmailOnly, setLockToGmailOnly] = useState(() => isGmailLockedOnly());
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [magicLinkSentMessage, setMagicLinkSentMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(() =>
    import.meta.env.VITE_TURNSTILE_SITE_KEY ? null : 'dev-rate-limit-pass'
  );

  const gmailInputRef = useRef<HTMLInputElement>(null);
  const displayNameInputRef = useRef<HTMLInputElement>(null);

  const showLocalVaultControls = !isCloudMultiUserMode() && (!isSupabaseConfigured || Boolean(getEnvOwnerGmail()));
  const showingNameStep = Boolean(user && user.needsDisplayNamePrompt);

  useEffect(() => {
    if (!authModalOpen) {
      setErrorMessage(null);
      setMagicLinkSentMessage(null);
      setIsBusy(false);
      return;
    }
    if (showLocalVaultControls) {
      setGmailInput((prev) => prev || getLinkedGmail());
      setLockToGmailOnly(isGmailLockedOnly());
    } else {
      setGmailInput('');
      setLockToGmailOnly(false);
    }
    const timer = window.setTimeout(() => {
      if (showingNameStep) displayNameInputRef.current?.focus();
      else if (showLocalVaultControls) gmailInputRef.current?.focus();
    }, 60);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [authModalOpen, showLocalVaultControls, showingNameStep, closeAuthModal]);

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnstileToken) {
      setErrorMessage('Please complete the quiet verification check first.');
      return;
    }
    setErrorMessage(null);
    setIsBusy(true);
    try {
      const res = await sendMagicLinkSignIn(email);
      if (res.mode === 'local' && res.user) {
        await completeAuthSignIn(res.user);
      } else {
        setMagicLinkSentMessage(res.message);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not send link right now.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGoogleSignIn = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!turnstileToken) {
      setErrorMessage('Please complete the quiet verification check first.');
      return;
    }
    setErrorMessage(null);
    clearAuthError?.();
    setIsBusy(true);
    try {
      const targetGmail = showLocalVaultControls ? gmailInput.trim() : '';
      if (!isSupabaseConfigured && !targetGmail) {
        setErrorMessage('Enter your Gmail address above so your memories stay saved to it.');
        setIsBusy(false);
        return;
      }
      const res = await startGoogleOAuthSignIn(targetGmail || undefined, {
        lockToGmailOnly: showLocalVaultControls ? lockToGmailOnly : false,
      });
      if (res.mode === 'local' && res.user) {
        await completeAuthSignIn(res.user);
        setIsBusy(false);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to connect Google sign-in.');
      setIsBusy(false);
    }
  };

  const handleDisplayNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      await updateDisplayName(displayName);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not update display name.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeAuthModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-midnight/78 px-4 backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-heading"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="diary-panel paper-grain relative w-full max-w-md rounded-2xl p-6 sm:p-8"
          >
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close sign-in dialog"
              className="absolute right-5 top-5 rounded-full border border-muted-blue/25 p-1.5 text-muted-blue transition hover:border-gold/50 hover:text-cream"
            >
              <X className="h-4 w-4" />
            </button>

            {showingNameStep ? (
              <form onSubmit={handleDisplayNameSubmit} className="space-y-5">
                <div>
                  <span className="font-ui-label text-xs tracking-wide text-gold">
                    Almost inside
                  </span>
                  <h2
                    id="auth-modal-heading"
                    className="mt-1.5 font-serif-editorial text-3xl text-cream leading-tight"
                  >
                    How should your name read on public stories?
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-muted-blue">
                    Optional—you can skip this or keep any memory anonymous whenever you build.
                  </p>
                </div>

                <div>
                  <label htmlFor="auth-display-name" className="sr-only">
                    Display name
                  </label>
                  <input
                    id="auth-display-name"
                    ref={displayNameInputRef}
                    type="text"
                    maxLength={48}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Clara M."
                    className="w-full rounded-xl border border-gold/30 bg-midnight/75 px-4 py-3 text-sm text-cream placeholder:text-muted-blue/55"
                  />
                </div>

                {errorMessage && (
                  <p role="alert" className="text-xs text-gold/90">
                    {errorMessage}
                  </p>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => updateDisplayName('')}
                    className="rounded-full px-4 py-2 font-ui-label text-xs text-muted-blue hover:text-cream"
                  >
                    Skip for now
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-5 py-2.5 font-ui-label text-xs font-medium text-cream hover:bg-gold/30"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-gold" />
                    <span>Continue</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div>
                  <h2
                    id="auth-modal-heading"
                    className="pr-8 font-serif-editorial text-3xl font-normal text-cream leading-snug"
                  >
                    Come inside. Your story has a place here.
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-muted-blue">
                    {showLocalVaultControls
                      ? 'Your Gmail stays private and never appears publicly unless you choose. Link your Gmail to save places, photos, and memories under your account.'
                      : 'Your email stays private and never appears publicly unless you choose. Sign in with your Google account or an email link to save places, photos, and memories under your account.'}
                  </p>
                </div>

                {magicLinkSentMessage ? (
                  <div className="rounded-xl border border-gold/30 bg-midnight/70 p-4 text-center space-y-2">
                    <Mail className="mx-auto h-6 w-6 text-gold" />
                    <p className="font-serif-editorial text-xl text-cream">
                      {magicLinkSentMessage}
                    </p>
                    <p className="text-xs text-muted-blue">
                      Open the link in your email to return right where you left off.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Google Sign-In Section (Multi-user account picker in cloud, Gmail Vault locally) */}
                    <form
                      onSubmit={handleGoogleSignIn}
                      className="rounded-2xl border border-gold/30 bg-midnight/60 p-4 space-y-3"
                    >
                      {showLocalVaultControls && (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="auth-gmail-link"
                              className="font-ui-label text-xs font-medium text-gold"
                            >
                              Link your Gmail account
                            </label>
                            {lockToGmailOnly && (
                              <span className="inline-flex items-center gap-1 font-ui-label text-[10px] text-lavender">
                                <Lock className="h-3 w-3" />
                                Private vault locked
                              </span>
                            )}
                          </div>

                          <input
                            id="auth-gmail-link"
                            ref={gmailInputRef}
                            type="email"
                            value={gmailInput}
                            onChange={(e) => setGmailInput(e.target.value)}
                            placeholder="yourname@gmail.com"
                            className="w-full rounded-xl border border-gold/30 bg-midnight/85 px-4 py-2.5 text-sm text-cream placeholder:text-muted-blue/55"
                          />

                          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted-blue">
                            <input
                              type="checkbox"
                              checked={lockToGmailOnly}
                              onChange={(e) => setLockToGmailOnly(e.target.checked)}
                              className="accent-gold"
                            />
                            <span>Only allow this Gmail on this browser</span>
                          </label>
                        </>
                      )}

                      <button
                        type="submit"
                        disabled={isBusy}
                        className="flex w-full items-center justify-center gap-2.5 rounded-full border border-gold/55 bg-gold/18 px-5 py-2.5 font-ui-label text-xs font-medium text-cream transition hover:border-gold hover:bg-gold/28 disabled:opacity-50"
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
                          <path
                            fill="#EA4335"
                            d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.7-5.4 3.7-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.2 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z"
                          />
                        </svg>
                        <span>Continue with Google</span>
                      </button>
                    </form>

                    <div className="flex items-center gap-3">
                      <span className="h-px flex-1 bg-gold/15" />
                      <span className="font-ui-label text-[11px] text-muted-blue">
                        or with a quiet email link
                      </span>
                      <span className="h-px flex-1 bg-gold/15" />
                    </div>

                    <form onSubmit={handleMagicLink} className="space-y-3">
                      <label htmlFor="auth-email" className="sr-only">
                        Email address
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-muted-blue/30 bg-midnight/75 px-4 py-2.5 text-sm text-cream placeholder:text-muted-blue/55"
                      />
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="w-full rounded-full border border-muted-blue/35 bg-midnight/50 px-5 py-2.5 font-ui-label text-xs font-medium text-cream transition hover:border-gold/55 hover:bg-gold/15 disabled:opacity-50"
                      >
                        {isBusy ? 'Preparing lantern…' : 'Send magic link'}
                      </button>
                    </form>

                    <TurnstileWidget actionLabel="sign in" onVerify={setTurnstileToken} />
                  </>
                )}

                {(errorMessage || authError) && (
                  <p role="alert" aria-live="polite" className="text-xs text-gold/95">
                    {errorMessage || authError}
                  </p>
                )}

                {!isSupabaseConfigured ? (
                  <p className="text-[11px] leading-relaxed text-muted-blue/80">
                    Local Gmail Vault active: signing in with your Gmail keeps all your saved
                    buildings, photos, and memories tied to that Gmail address in this browser.
                    Add Supabase Google OAuth keys in <code className="text-cream">.env.local</code>{' '}
                    for cloud multi-device sync.
                  </p>
                ) : (
                  <p className="text-[11px] leading-relaxed text-muted-blue/80">
                    Google OAuth connected: you will be verified via Google and returned here with
                    your personal cloud archive.
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
