import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ImageCarousel } from '../shared/components/ImageCarousel';
import { LOGIN_CAROUSEL_SLIDES } from '../features/auth/loginCarouselSlides';
import ThemeToggle from './ThemeToggle';

interface LoginViewProps {
  onRegister: () => void;
  notify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
}

const SHAKE_DURATION_MS = 560;

const resolveLoginErrorMessage = (error: any): string => {
  const status = error?.status ?? error?.response?.status;
  const rawMessage = String(error?.response?.data?.message || error?.message || '');

  if (status === 423 || status === 429 || /locked|too many/i.test(rawMessage)) {
    return 'Account temporarily locked. Too many unsuccessful sign-in attempts. Please wait a few minutes or contact the OSCA Pagsanjan administrator.';
  }

  return 'Invalid credentials. Please check your username or OSCA ID and password, then try again.';
};

const LoginView: React.FC<LoginViewProps> = ({ onRegister, notify }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [credentialError, setCredentialError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [shake, setShake] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false
  );
  const shakeTimer = useRef<number | null>(null);
  const shakeRaf1 = useRef<number | null>(null);
  const shakeRaf2 = useRef<number | null>(null);
  const identifierRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const { login } = useAuth();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const clearShakeTimers = () => {
    if (shakeTimer.current !== null) {
      window.clearTimeout(shakeTimer.current);
      shakeTimer.current = null;
    }
    if (shakeRaf1.current !== null) {
      window.cancelAnimationFrame(shakeRaf1.current);
      shakeRaf1.current = null;
    }
    if (shakeRaf2.current !== null) {
      window.cancelAnimationFrame(shakeRaf2.current);
      shakeRaf2.current = null;
    }
  };

  useEffect(() => clearShakeTimers, []);

  const triggerShake = () => {
    clearShakeTimers();
    setShake(false);
    // Double-rAF guarantees a clean paint without the class so repeated
    // invalid attempts always restart the spring shake smoothly from rest.
    shakeRaf1.current = window.requestAnimationFrame(() => {
      shakeRaf1.current = null;
      shakeRaf2.current = window.requestAnimationFrame(() => {
        shakeRaf2.current = null;
        setShake(true);
        // Fallback cleanup only (primary cleanup runs via onAnimationEnd so
        // the animation is never cut off mid-deceleration).
        shakeTimer.current = window.setTimeout(() => {
          shakeTimer.current = null;
          setShake(false);
        }, SHAKE_DURATION_MS + 120);
      });
    });
  };

  const syncCapsLock = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(event.getModifierState('CapsLock'));
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredentialError(false);

    const trimmedIdentifier = identifier.trim();
    const nextFieldErrors: { identifier?: string; password?: string } = {};
    if (!trimmedIdentifier) {
      nextFieldErrors.identifier = 'Enter your username, email, or OSCA ID.';
    }
    if (!password) {
      nextFieldErrors.password = 'Enter your password.';
    }

    if (nextFieldErrors.identifier || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      triggerShake();
      if (nextFieldErrors.identifier) {
        identifierRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      await login(trimmedIdentifier, password, rememberMe);
    } catch (error: any) {
      console.error(error);
      setCredentialError(true);
      notify(resolveLoginErrorMessage(error), 'error');
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page min-h-screen w-full bg-canvas flex flex-col lg:flex-row">
      {/* LEFT PANEL — Full-Height Backdrop Holding the Inset Rounded Carousel Container for Clear Separation */}
      <div className="w-full lg:w-[60%] xl:w-[63%] 2xl:w-[66%] shrink-0 bg-canvas p-3 sm:p-4 lg:p-5 flex">
        <div className="relative w-full h-[240px] sm:h-[310px] lg:h-auto lg:min-h-[calc(100vh-40px)] rounded-[20px] lg:rounded-[24px] overflow-hidden bg-slate-200 border border-slate-200/90 ring-1 ring-slate-900/[0.05] shadow-[0_20px_50px_-18px_rgba(15,23,42,0.18),0_6px_18px_-8px_rgba(15,23,42,0.08)]">
          <ImageCarousel
            images={LOGIN_CAROUSEL_SLIDES}
            interval={5000}
            tone="clean"
            controlsPlacement="inside"
            showCaptions={false}
            showDots={false}
            ariaLabel="OSCA Pagsanjan community highlights"
            compact={isMobile}
            photoTintClassName="bg-black/10"
          />
        </div>
      </div>

      {/* RIGHT PANEL — Floating Card Stage */}
      <div className="relative flex-1 min-w-0 bg-canvas flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8 lg:px-10 xl:px-12 overflow-hidden">
        {/* Subtle ambient radial highlight behind the floating card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(255,255,255,0.92)_0%,rgba(244,247,251,0)_68%)] dark:bg-[radial-gradient(circle_at_50%_42%,rgba(47,111,214,0.10)_0%,rgba(15,17,21,0)_68%)]"
        />

        {/* Top-right theme switcher */}
        <div className="relative z-20 flex justify-end mb-4">
          <ThemeToggle showLabel />
        </div>

        <div className="login-card-enter relative w-full max-w-[420px] mx-auto my-auto">
          <div
            onAnimationEnd={(e) => {
              if (e.animationName === 'loginCardShake') {
                clearShakeTimers();
                setShake(false);
              }
            }}
            className={`login-card relative w-full rounded-[24px] bg-surface p-6 sm:p-8 border border-line ring-1 ring-slate-900/[0.03] shadow-[0_24px_60px_-15px_rgba(15,23,42,0.14),0_10px_24px_-10px_rgba(15,23,42,0.07),0_1px_3px_rgba(15,23,42,0.04)] dark:shadow-[0_12px_36px_-14px_rgba(0,0,0,0.55)] dark:ring-white/[0.04] ${
              shake ? 'login-shake' : ''
            }`}
          >
            {/* Dual-Emblem OSCA Pagsanjan Lockup */}
            <header className="login-stagger-1 mb-7 flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-3.5 mb-4">
                <div className="h-16 w-16 sm:h-[70px] sm:w-[70px] rounded-full bg-white p-1 ring-1 ring-slate-900/[0.08] shadow-[0_2px_10px_-3px_rgba(15,23,42,0.12)] flex items-center justify-center transition-transform duration-200 hover:scale-105">
                  <img
                    src="img/pjn_logo.png"
                    alt="Municipality of Pagsanjan Seal"
                    width={62}
                    height={62}
                    decoding="async"
                    className="h-full w-full object-contain rounded-full"
                  />
                </div>
                <span className="h-8 w-px bg-slate-200" aria-hidden="true" />
                <div className="h-16 w-16 sm:h-[70px] sm:w-[70px] rounded-full bg-white p-1 ring-1 ring-slate-900/[0.08] shadow-[0_2px_10px_-3px_rgba(15,23,42,0.12)] flex items-center justify-center transition-transform duration-200 hover:scale-105">
                  <img
                    src="img/osca_logo.png"
                    alt="OSCA Pagsanjan Logo"
                    width={62}
                    height={62}
                    decoding="async"
                    className="h-full w-full object-contain rounded-full"
                  />
                </div>
              </div>
              <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] text-slate-900 leading-tight">
                OSCA Pagsanjan
              </h1>
              <p className="mt-1 text-[13.5px] sm:text-[14px] font-medium text-slate-500">
                Municipality of Pagsanjan, Laguna
              </p>
            </header>

            <form onSubmit={handleLogin} noValidate className="space-y-4">
              {/* Username or Email */}
              <div className="login-stagger-2 space-y-1.5">
                <label
                  htmlFor="login-identifier"
                  className="block text-[13.5px] font-semibold text-slate-700"
                >
                  Username or Email
                </label>
                <div
                  className={`group relative flex items-center h-11 rounded-xl overflow-hidden border bg-slate-50/60 transition-[border-color,background-color,box-shadow] duration-150 focus-within:bg-white ${
                    fieldErrors.identifier || credentialError
                      ? 'border-rose-400 bg-rose-50/30 focus-within:border-rose-500 focus-within:ring-[3px] focus-within:ring-rose-500/15'
                      : 'border-slate-200/90 hover:border-slate-300 focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15'
                  }`}
                >
                  <User
                    size={17}
                    strokeWidth={1.9}
                    aria-hidden="true"
                    className={`pointer-events-none ml-3.5 shrink-0 transition-colors duration-150 ${
                      fieldErrors.identifier || credentialError
                        ? 'text-rose-500'
                        : 'text-slate-400 group-focus-within:text-primary'
                    }`}
                  />
                  <input
                    ref={identifierRef}
                    id="login-identifier"
                    name="identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (fieldErrors.identifier) {
                        setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                      }
                      if (credentialError) setCredentialError(false);
                    }}
                    placeholder="name@osca.gov.ph or OSCA ID"
                    autoComplete="username"
                    data-focus-ring="none"
                    aria-invalid={Boolean(fieldErrors.identifier || credentialError)}
                    aria-describedby={fieldErrors.identifier ? 'login-identifier-error' : undefined}
                    className="w-full h-full px-3 bg-transparent border-0 text-[14.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 shadow-none"
                  />
                </div>
                {fieldErrors.identifier && (
                  <p id="login-identifier-error" className="login-alert-in text-[12.5px] font-medium text-rose-600">
                    {fieldErrors.identifier}
                  </p>
                )}
              </div>

              {/* Password */}
              <div className="login-stagger-3 space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-[13.5px] font-semibold text-slate-700"
                >
                  Password
                </label>
                <div
                  className={`group relative flex items-center h-11 rounded-xl overflow-hidden border bg-slate-50/60 transition-[border-color,background-color,box-shadow] duration-150 focus-within:bg-white ${
                    fieldErrors.password || credentialError
                      ? 'border-rose-400 bg-rose-50/30 focus-within:border-rose-500 focus-within:ring-[3px] focus-within:ring-rose-500/15'
                      : 'border-slate-200/90 hover:border-slate-300 focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15'
                  }`}
                >
                  <Lock
                    size={17}
                    strokeWidth={1.9}
                    aria-hidden="true"
                    className={`pointer-events-none ml-3.5 shrink-0 transition-colors duration-150 ${
                      fieldErrors.password || credentialError
                        ? 'text-rose-500'
                        : 'text-slate-400 group-focus-within:text-primary'
                    }`}
                  />
                  <input
                    ref={passwordRef}
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }));
                      }
                      if (credentialError) setCredentialError(false);
                    }}
                    onKeyDown={syncCapsLock}
                    onKeyUp={syncCapsLock}
                    onBlur={(e) => {
                      if (e.relatedTarget !== toggleBtnRef.current) {
                        setCapsLockOn(false);
                      }
                    }}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    data-focus-ring="none"
                    aria-invalid={Boolean(fieldErrors.password || credentialError)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    className="w-full h-full pl-3 pr-1.5 bg-transparent border-0 text-[14.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 shadow-none"
                  />
                  <button
                    ref={toggleBtnRef}
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className="mr-1.5 h-8 w-8 shrink-0 rounded-lg text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="login-password-error" className="login-alert-in text-[12.5px] font-medium text-rose-600">
                    {fieldErrors.password}
                  </p>
                )}

                {/* Caps Lock Warning */}
                <div aria-live="polite">
                  {capsLockOn && (
                    <p
                      role="status"
                      className="login-alert-in mt-1 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-[12.5px] font-medium text-amber-900"
                    >
                      <AlertTriangle size={13} className="text-amber-600 shrink-0" aria-hidden="true" />
                      <span>Caps Lock is on</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Remember me & Forgot password */}
              <div className="login-stagger-4 flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-2 min-h-[36px] -ml-1.5 px-1.5 rounded-lg hover:bg-slate-50 cursor-pointer select-none group transition-colors">
                  <span className="relative inline-flex items-center justify-center">
                    <input
                      type="checkbox"
                      name="remember_me"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className="h-[17px] w-[17px] rounded-[5px] border border-slate-300 bg-surface grid place-items-center transition-all duration-150 group-hover:border-slate-400 peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-focus peer-focus-visible:ring-offset-2"
                    >
                      <Check
                        size={12}
                        strokeWidth={3}
                        className={`text-white transition-transform duration-150 ${
                          rememberMe ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                        }`}
                      />
                    </span>
                  </span>
                  <span className="text-[13.5px] font-medium text-slate-600 group-hover:text-slate-900 transition-colors">
                    Remember me
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    notify(
                      'Please contact the OSCA Pagsanjan office or your system administrator to reset your password.',
                      'info'
                    )
                  }
                  className="min-h-[36px] -mr-1.5 px-1.5 inline-flex items-center rounded-lg text-[13.5px] font-semibold text-primary hover:text-primary-hover hover:underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Forgot password?
                </button>
              </div>

              {/* Primary Sign In Action */}
              <div className="login-stagger-5 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-xl bg-primary hover:bg-primary-hover active:scale-[0.99] text-primary-contrast text-[14.5px] font-semibold tracking-[-0.01em] shadow-sm inline-flex items-center justify-center gap-2 transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/25"
                >
                  {loading ? (
                    <>
                      <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </div>
            </form>

            {/* Distinct Citizen Application Path */}
            <div className="login-stagger-5 mt-5 pt-5 border-t border-slate-100">
              <button
                type="button"
                onClick={onRegister}
                className="group w-full h-11 px-4 rounded-xl border border-slate-200/90 bg-slate-50/70 hover:bg-slate-100/80 hover:border-slate-300 active:scale-[0.99] text-[14px] font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center justify-center gap-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200"
              >
                <span>Apply for Senior Citizen ID</span>
                <ArrowRight
                  size={15}
                  aria-hidden="true"
                  className="text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-slate-700"
                />
              </button>
            </div>
          </div>
        </div>

        {/* Single-line high-contrast footer at bottom of right panel */}
        <footer className="relative mt-6 text-center">
          <p className="text-[12.5px] font-medium text-slate-500 leading-snug sm:whitespace-nowrap">
            &copy; 2026 OSCA Pagsanjan &middot; Authorized personnel only.
          </p>
        </footer>
      </div>

      <style>{`
        .login-card-enter {
          animation: loginCardEnter var(--motion-page, 360ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
        }
        .login-stagger-1 {
          animation: loginItemRise var(--motion-slow, 320ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) 40ms both;
        }
        .login-stagger-2 {
          animation: loginItemRise var(--motion-slow, 320ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) 80ms both;
        }
        .login-stagger-3 {
          animation: loginItemRise var(--motion-slow, 320ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) 120ms both;
        }
        .login-stagger-4 {
          animation: loginItemRise var(--motion-slow, 320ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) 160ms both;
        }
        .login-stagger-5 {
          animation: loginItemRise var(--motion-slow, 320ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) 200ms both;
        }
        .login-alert-in {
          animation: loginAlertIn var(--motion-base, 200ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
        }
        .login-shake {
          animation: loginCardShake ${SHAKE_DURATION_MS}ms both;
          will-change: transform;
        }
        @keyframes loginCardEnter {
          from {
            opacity: 0;
            transform: translate3d(0, 14px, 0) scale3d(0.975, 0.975, 1);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale3d(1, 1, 1);
          }
        }
        @keyframes loginItemRise {
          from {
            opacity: 0;
            transform: translate3d(0, 8px, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        @keyframes loginAlertIn {
          from {
            opacity: 0;
            transform: translate3d(0, -4px, 0) scale3d(0.98, 0.98, 1);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale3d(1, 1, 1);
          }
        }
        @keyframes loginCardShake {
          0% {
            transform: translate3d(0, 0, 0);
            animation-timing-function: cubic-bezier(0.25, 0.46, 0.45, 0.94);
          }
          14% {
            transform: translate3d(-7px, 0, 0);
            animation-timing-function: cubic-bezier(0.45, 0.05, 0.55, 0.95);
          }
          30% {
            transform: translate3d(6px, 0, 0);
            animation-timing-function: cubic-bezier(0.45, 0.05, 0.55, 0.95);
          }
          46% {
            transform: translate3d(-4px, 0, 0);
            animation-timing-function: cubic-bezier(0.45, 0.05, 0.55, 0.95);
          }
          62% {
            transform: translate3d(2.5px, 0, 0);
            animation-timing-function: cubic-bezier(0.45, 0.05, 0.55, 0.95);
          }
          76% {
            transform: translate3d(-1px, 0, 0);
            animation-timing-function: cubic-bezier(0.42, 0, 0.58, 1);
          }
          88% {
            transform: translate3d(0.4px, 0, 0);
            animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
          }
          100% {
            transform: translate3d(0, 0, 0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .login-card-enter,
          .login-card,
          .login-stagger-1,
          .login-stagger-2,
          .login-stagger-3,
          .login-stagger-4,
          .login-stagger-5,
          .login-alert-in,
          .login-shake {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
};

export default LoginView;
