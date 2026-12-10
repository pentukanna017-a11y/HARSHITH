import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Phone,
  ScanFace,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  auth,
  enrollFaceLock,
  hasStoredFaceLock,
  RecaptchaVerifier,
  signInWithApple,
  signInWithFaceLock,
  signInWithGoogle,
  signInWithPhoneNumber,
  syncPrivateUserProfile,
  type ConfirmationResult,
} from '../lib/firebase';

interface AuthGateModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function normalizeE164(countryCode: string, rawNumber: string): string {
  const cleanDigits = rawNumber.replace(/[^\d+]/g, '');
  if (cleanDigits.startsWith('+')) {
    return `+${cleanDigits.replace(/[^\d]/g, '')}`;
  }
  const ccDigits = countryCode.replace(/[^\d]/g, '') || '91';
  const numDigits = cleanDigits.replace(/^0+/, '');
  return `+${ccDigits}${numDigits}`;
}

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in popup was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the sign-in popup. Please allow popups for this site and retry.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'This sign-in provider needs to be enabled in Firebase Authentication Console before use.';
  }
  if (code === 'auth/billing-not-enabled') {
    return 'Firebase Phone SMS requires a Blaze-enabled Firebase project. You can sign in with Gmail, Apple, or Face Lock.';
  }
  if (code === 'auth/invalid-phone-number') {
    return 'Enter a valid mobile number with country code (for example +91 9876543210).';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'Incorrect 6-digit OTP code. Please check your SMS and try again.';
  }
  if (code === 'auth/code-expired') {
    return 'That OTP expired. Request a fresh verification code.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Wait a moment before requesting another code.';
  }
  return msg || 'Authentication failed. Please try again.';
}

export function AuthGateModal({ open, onClose, onSuccess }: AuthGateModalProps) {
  const [busyMethod, setBusyMethod] = useState<'face' | 'google' | 'apple' | 'otp-send' | 'otp-verify' | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [showPhoneForm, setShowPhoneForm] = useState(false);

  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [offerFaceEnroll, setOfferFaceEnroll] = useState(false);

  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const hasPasskey = hasStoredFaceLock();

  useEffect(() => {
    if (!open) {
      try {
        recaptchaVerifierRef.current?.clear();
      } catch {
        // ignore clear failures
      }
      recaptchaVerifierRef.current = null;
      setConfirmation(null);
      setOtpCode('');
      setErrorMsg('');
      setInfoMsg('');
      setOfferFaceEnroll(false);
    }
    return () => {
      try {
        recaptchaVerifierRef.current?.clear();
      } catch {
        // ignore
      }
      recaptchaVerifierRef.current = null;
    };
  }, [open]);

  async function finalizeAuth(label: string) {
    try {
      await syncPrivateUserProfile();
    } catch {
      // non-blocking profile sync
    }
    if (!hasStoredFaceLock() && window.PublicKeyCredential) {
      setInfoMsg(`Signed in via ${label}. You can enroll Face Lock for 1-tap login next time.`);
      setOfferFaceEnroll(true);
      onSuccess(`Signed in via ${label}.`);
      return;
    }
    onSuccess(`Signed in via ${label}.`);
    onClose();
  }

  async function handleFaceLockSignIn() {
    setErrorMsg('');
    setInfoMsg('');
    setBusyMethod('face');
    try {
      await signInWithFaceLock();
      try {
        await syncPrivateUserProfile();
      } catch {
        // non-blocking
      }
      onSuccess('Unlocked with Face Lock biometrics.');
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusyMethod(null);
    }
  }

  async function handleEnrollNow() {
    setErrorMsg('');
    setBusyMethod('face');
    try {
      await enrollFaceLock();
      onSuccess('Face Lock enrolled! Next time you can unlock in one tap.');
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusyMethod(null);
    }
  }

  async function handleGoogleSignIn() {
    setErrorMsg('');
    setInfoMsg('');
    setBusyMethod('google');
    try {
      await signInWithGoogle();
      await finalizeAuth('Gmail');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusyMethod(null);
    }
  }

  async function handleAppleSignIn() {
    setErrorMsg('');
    setInfoMsg('');
    setBusyMethod('apple');
    try {
      await signInWithApple();
      await finalizeAuth('Apple Account');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusyMethod(null);
    }
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const e164 = normalizeE164(countryCode, phoneInput);
    if (e164.length < 9) {
      setErrorMsg('Enter a valid mobile number to receive your OTP.');
      return;
    }

    setBusyMethod('otp-send');
    try {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
      }
      const verifier = new RecaptchaVerifier(auth, 'fb-recaptcha-container', {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, e164, verifier);
      setConfirmation(result);
      setInfoMsg(`OTP sent to ${e164}. Enter the 6-digit code below.`);
    } catch (err) {
      try {
        recaptchaVerifierRef.current?.clear();
      } catch {
        // ignore
      }
      recaptchaVerifierRef.current = null;
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusyMethod(null);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmation) return;
    const code = otpCode.trim();
    if (code.length < 4) {
      setErrorMsg('Enter the 6-digit OTP sent to your mobile number.');
      return;
    }

    setErrorMsg('');
    setBusyMethod('otp-verify');
    try {
      await confirmation.confirm(code);
      await finalizeAuth('Mobile OTP');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusyMethod(null);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-gate-title"
          className="fixed inset-0 z-50 w-screen h-screen overflow-y-auto bg-white dark:bg-[#070B12]"
        >
          <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12">
            {/* Left Full-Height Architectural Showcase Panel */}
            <section className="lg:col-span-6 xl:col-span-7 relative min-h-[270px] lg:min-h-screen bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-10 xl:p-14 overflow-hidden">
              <img
                src="/src/assets/images/login_campus_showcase_1796893263227.jpg"
                alt="Sunlit university glass courtyard walkway"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              {/* Measured Contrast Scrim */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-slate-950/65"
              />

              {/* Top Brand Row */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight whitespace-nowrap">
                  <span className="text-white">Find</span>
                  <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
                    Back
                  </span>
                </div>
                <span className="text-xs sm:text-sm font-medium text-amber-300 tracking-wide">
                  Campus Lost &amp; Found Recovery
                </span>
              </div>

              {/* Editorial Multi-Color Headline & Highlights */}
              <div className="relative z-10 max-w-2xl space-y-6 pt-10 lg:pt-0">
                <div className="space-y-3">
                  <h2 className="font-display text-3xl sm:text-4xl xl:text-5xl font-bold leading-[1.1] tracking-tight text-balance">
                    <span className="text-white">Recover lost items. </span>
                    <span className="text-sky-300">Verify real ownership. </span>
                    <span className="text-amber-300">Reunite in minutes.</span>
                  </h2>
                  <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
                    Sign in seamlessly with hardware Face Lock, Apple ID, Gmail, or SMS OTP to
                    manage private watch alerts and verified campus desk pickups.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-5 border-t border-white/15">
                  <div className="space-y-1">
                    <div className="text-xs font-bold tracking-wide text-sky-300">
                      01. Face Lock Ready
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Device biometric passkey verified on every unlock.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-bold tracking-wide text-emerald-300">
                      02. Blind Photo Shield
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Found item photos stay veiled until ownership proof passes.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-bold tracking-wide text-amber-300">
                      03. QR Desk Handover
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Instant scannable custody codes across 8 campus zones.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Full-Height Sign-In Workspace Column */}
            <section className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between bg-white dark:bg-[#070B12] px-6 py-6 sm:px-10 lg:px-12 xl:px-16">
              {/* Top Utility Row */}
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <span>Verified Member Access</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:text-teal-900 dark:hover:text-teal-200 cursor-pointer"
                  >
                    <span>Continue as Guest</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close sign in page"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Centered Auth Action Stack */}
              <div className="w-full max-w-md mx-auto my-auto py-8 space-y-6">
                <div className="space-y-2">
                  <div className="text-xs font-semibold tracking-wide text-blue-600 dark:text-sky-400">
                    Step into FindBack
                  </div>
                  <h1
                    id="auth-gate-title"
                    className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight text-balance"
                  >
                    Sign in to your{' '}
                    <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 dark:from-sky-400 dark:via-indigo-300 dark:to-emerald-300 bg-clip-text text-transparent">
                      recovery portal
                    </span>
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Choose biometric Face Lock, Apple, Gmail, or SMS verification below.
                  </p>
                </div>

                {/* Optional Post-Login Face Lock Enrollment Step */}
                {offerFaceEnroll ? (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 space-y-4">
                    <div className="flex items-start gap-2.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{infoMsg}</span>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleEnrollNow}
                        disabled={busyMethod !== null}
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-slate-900 to-indigo-950 dark:from-blue-600 dark:to-indigo-600 hover:opacity-95 text-white px-4 py-3 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {busyMethod === 'face' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                        ) : (
                          <ScanFace className="w-4 h-4 text-sky-300" />
                        )}
                        Enable Face Lock Now
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* 1. Face Lock Biometrics */}
                    <button
                      type="button"
                      onClick={handleFaceLockSignIn}
                      disabled={busyMethod !== null}
                      className="w-full flex items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-slate-950 via-indigo-950 to-blue-950 hover:from-slate-900 hover:to-blue-900 text-white px-4 py-3.5 text-sm font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-3">
                        {busyMethod === 'face' ? (
                          <Loader2 className="w-5 h-5 animate-spin text-sky-300" />
                        ) : (
                          <ScanFace className="w-5 h-5 text-sky-300" />
                        )}
                        <span className="text-left">
                          <span className="block text-sm font-semibold text-white">
                            Sign in with Face Lock
                          </span>
                          <span className="block text-[11px] font-medium text-cyan-300">
                            Device biometric passkey
                          </span>
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-emerald-300 whitespace-nowrap">
                        {hasPasskey ? 'Ready' : '1-Tap Unlock'}
                      </span>
                    </button>

                    {!hasPasskey && (
                      <p className="text-xs text-indigo-700 dark:text-indigo-300 px-1 leading-relaxed">
                        New device? Sign in once with Gmail, Apple, or Mobile OTP to link Face Lock.
                      </p>
                    )}

                    <div className="relative py-2 flex items-center">
                      <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                      <span className="mx-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                        or continue with account
                      </span>
                      <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                    </div>

                    {/* 2. Gmail Account */}
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={busyMethod !== null}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] hover:border-rose-300 dark:hover:border-rose-700 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-3">
                        {busyMethod === 'google' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                        ) : (
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="#4285F4"
                              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                            />
                          </svg>
                        )}
                        <span className="text-slate-900 dark:text-white">Gmail Account</span>
                      </span>
                      <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        Google OAuth
                      </span>
                    </button>

                    {/* 3. Apple Account */}
                    <button
                      type="button"
                      onClick={handleAppleSignIn}
                      disabled={busyMethod !== null}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] hover:border-indigo-300 dark:hover:border-indigo-700 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-3">
                        {busyMethod === 'apple' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                        ) : (
                          <svg
                            className="w-4 h-4 fill-current text-slate-900 dark:text-white shrink-0"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                          </svg>
                        )}
                        <span className="text-slate-900 dark:text-white">Apple Account</span>
                      </span>
                      <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        Apple ID
                      </span>
                    </button>

                    {/* 4. Mobile Number & OTP */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowPhoneForm((v) => !v);
                        setErrorMsg('');
                      }}
                      disabled={busyMethod !== null}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1424] hover:border-teal-400 dark:hover:border-teal-600 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-3">
                        <Phone className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span className="text-slate-900 dark:text-white">
                          Mobile Number &amp; OTP
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                        {showPhoneForm ? 'Hide' : 'SMS Code'}
                      </span>
                    </button>

                    {showPhoneForm && (
                      <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-slate-900/70 p-4 space-y-3">
                        {!confirmation ? (
                          <form onSubmit={handleSendOtp} className="space-y-2.5">
                            <label className="block text-xs font-semibold text-teal-900 dark:text-teal-200">
                              Mobile Number for One-Time Password
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={countryCode}
                                onChange={(e) => setCountryCode(e.target.value)}
                                aria-label="Country code"
                                className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300 text-center"
                              />
                              <input
                                type="tel"
                                value={phoneInput}
                                onChange={(e) => setPhoneInput(e.target.value)}
                                placeholder="98765 43210"
                                aria-label="Mobile number"
                                required
                                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={busyMethod !== null}
                              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              {busyMethod === 'otp-send' && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              Send Verification OTP
                            </button>
                          </form>
                        ) : (
                          <form onSubmit={handleVerifyOtp} className="space-y-2.5">
                            <label className="block text-xs font-semibold text-amber-800 dark:text-amber-300">
                              Enter 6-Digit SMS OTP
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={8}
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value)}
                              placeholder="123456"
                              aria-label="One-time password"
                              required
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-base font-mono font-bold tracking-widest text-center text-indigo-700 dark:text-sky-300"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmation(null);
                                  setOtpCode('');
                                  setInfoMsg('');
                                }}
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                Change
                              </button>
                              <button
                                type="submit"
                                disabled={busyMethod !== null}
                                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                              >
                                {busyMethod === 'otp-verify' && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                )}
                                Verify OTP &amp; Enter
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Invisible reCAPTCHA mount target for Firebase Phone Auth */}
                <div id="fb-recaptcha-container" />

                {infoMsg && !offerFaceEnroll && (
                  <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/30 px-3.5 py-2.5 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <span>{errorMsg}</span>
                  </div>
                )}
              </div>

              {/* Bottom Footer Row */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Private alerts &amp; desk ledger protected
                </span>
                {!offerFaceEnroll && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    Skip &amp; Browse as Guest
                  </button>
                )}
              </div>
            </section>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
