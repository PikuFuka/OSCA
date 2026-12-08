
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Dashboard, { DashboardHandle } from './components/Dashboard';
import AddMemberForm from './components/AddMemberForm';
import PublicRegistrationForm from './components/PublicRegistrationForm';
import MemberRegistry from './components/MemberRegistry';
import AvailableIdsView from './components/AvailableIdsView';
import BirthdayCalendarView from './components/BirthdayCalendarView';
import Account from './components/Account';
import HistoryLogView from './components/HistoryLogView';
import ReportView from './components/ReportView';
import BackupView from './components/BackupView';
import ApprovalView from './components/ApprovalView';
import BatchPrint from './components/BatchPrint';
import UserDashboard from './components/UserDashboard';
import UserReview from './components/UserReview';
import LoginView from './components/LoginView';
import ThemeToggle from './components/ThemeToggle';
import ConfirmModal from './components/ConfirmModal';
import type { ToastType } from './components/Toast';
import { ToastHost, emitToast } from './utils/toastBus';

import { ViewType } from './types';
import BackgroundTaskBar from './components/BackgroundTaskBar';
import { clearAddMemberDrafts } from './utils/draftStorage';

import { 
  ArrowLeft, 
  Loader2,
  Clock,
  KeyRound,
  LogOut,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { BackgroundTasksProvider } from './context/BackgroundTasksContext';
import { authAPI } from './services/api';
import { DURATION, ModalShell, prefersReducedMotion, useGlobalSmoothScroll, usePresence } from './motion';
import {
  ReportSection,
  buildHashRoute,
  getDefaultViewForUser,
  parseHashRoute,
  resolveAuthorizedView,
} from './utils/viewRouting';

const TECHNICAL_MESSAGE_PATTERN = /(axios|network error|request failed|sqlstate|exception|trace|stack|typeerror|syntaxerror|referenceerror|unauthorized|forbidden|http\s*\d{3}|status\s*\d{3}|csrf|token|cannot read properties)/i;

const toUserFriendlyMessage = (message: string, type: ToastType) => {
  if (type !== 'error') return message;
  if (TECHNICAL_MESSAGE_PATTERN.test(message)) {
    return 'Something went wrong. Please try again.';
  }
  return message;
};

// Keep the dashboard memoized so unrelated App state changes don't needlessly
// re-render charts when Dashboard is active.
const MemoDashboard = React.memo(Dashboard);

const BootSplash: React.FC<{ exiting: boolean }> = ({ exiting }) => (
  <div
    aria-hidden={exiting || undefined}
    className={`fixed inset-0 z-[9999] h-screen w-full flex flex-col items-center justify-center bg-slate-50 overflow-hidden ${
      exiting ? 'app-splash-exit' : ''
    }`}
  >
    {/* Background elements */}
    <div className="absolute inset-0 z-0 opacity-30">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(191,219,254,0.85),transparent_50%),radial-gradient(circle_at_bottom_right,rgba(254,243,199,0.85),transparent_50%)] dark:bg-[radial-gradient(circle_at_top_left,rgba(47,111,214,0.28),transparent_50%),radial-gradient(circle_at_bottom_right,rgba(232,184,96,0.16),transparent_50%)]"></div>
    </div>

    <div className="relative z-10 flex flex-col items-center">
      <div className="relative mb-8">
        <div className="w-24 h-24 bg-white rounded-[2rem] shadow-2xl shadow-blue-900/10 flex items-center justify-center border border-slate-100 relative z-10">
          <img
            src="img/osca_logo.png"
            alt="OSCA Logo"
            width={64}
            height={64}
            decoding="async"
            className={`w-16 h-16 object-contain ${exiting ? '' : 'animate-pulse'}`}
          />
        </div>
        {/* Spinning ring */}
        <div className="absolute inset-[-8px] border-4 border-blue-900/5 rounded-[2.5rem]"></div>
        <div className={`absolute inset-[-8px] border-4 border-transparent border-t-blue-900 rounded-[2.5rem] ${exiting ? '' : 'animate-spin'}`}></div>
      </div>

      <div className="text-center space-y-2">
        <h2 className="text-slate-900 font-black text-xl tracking-tight">OSCA Pagsanjan</h2>
        <div className="flex items-center justify-center gap-3">
          <div className="flex gap-1">
            <div className={`w-1.5 h-1.5 bg-blue-600 rounded-full ${exiting ? '' : 'animate-bounce [animation-delay:-0.3s]'}`}></div>
            <div className={`w-1.5 h-1.5 bg-blue-600 rounded-full ${exiting ? '' : 'animate-bounce [animation-delay:-0.15s]'}`}></div>
            <div className={`w-1.5 h-1.5 bg-blue-600 rounded-full ${exiting ? '' : 'animate-bounce'}`}></div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const App: React.FC = () => {
  useGlobalSmoothScroll();
  const { user: currentUser, loading, logout, isAuthenticated, checkAuth } = useAuth();
  const [splashPhase, setSplashPhase] = useState<'visible' | 'exiting' | 'hidden'>(
    loading ? 'visible' : 'hidden'
  );

  useEffect(() => {
    if (loading) {
      setSplashPhase('visible');
      return;
    }

    if (splashPhase !== 'visible') return;

    if (prefersReducedMotion()) {
      setSplashPhase('hidden');
      return;
    }

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setSplashPhase('exiting');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [loading, splashPhase]);

  useEffect(() => {
    if (splashPhase !== 'exiting') return;
    const timer = window.setTimeout(() => setSplashPhase('hidden'), DURATION.page + 40);
    return () => window.clearTimeout(timer);
  }, [splashPhase]);
  const initialRouteRef = useRef(parseHashRoute(window.location.hash));
  const [currentView, setCurrentView] = useState<ViewType>(
    () => initialRouteRef.current?.view ?? ViewType.DASHBOARD
  );
  const [reportSection, setReportSection] = useState<ReportSection | null>(
    () => initialRouteRef.current?.reportSection ?? null
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(
    () => initialRouteRef.current?.memberId ?? null
  );

  // Resolve the view actually rendered based on role so unauthorized hashes or
  // initial default state never mount restricted views or fire 403 requests.
  const effectiveView = resolveAuthorizedView(currentView, currentUser);

  // Track the rendered view so no-op navigations don't trigger a transition.
  const effectiveViewRef = useRef(effectiveView);
  useEffect(() => {
    effectiveViewRef.current = effectiveView;
  }, [effectiveView]);

  const syncUrlHash = useCallback(
    (
      view: ViewType,
      options?: { reportSection?: ReportSection | null; memberId?: string | null; replace?: boolean }
    ) => {
      const targetHash = buildHashRoute({
        view,
        reportSection: options?.reportSection,
        memberId: options?.memberId,
      });
      if (window.location.hash === targetHash) return;
      if (options?.replace) {
        window.history.replaceState(null, '', targetHash);
      } else {
        window.history.pushState(null, '', targetHash);
      }
    },
    []
  );

  // The kept-alive dashboard is revalidated through this handle after a
  // transition, so fresh data never re-renders charts mid-crossfade.
  const dashboardRef = useRef<DashboardHandle>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [effectiveView]);

  const changeView = useCallback(
    (
      view: ViewType,
      options?: { reportSection?: ReportSection | null; memberId?: string | null; replace?: boolean }
    ) => {
      const authorized = resolveAuthorizedView(view, currentUser);
      const nextReportSection =
        authorized === ViewType.FINAL_REPORT ? (options?.reportSection ?? null) : null;
      const nextMemberId =
        authorized === ViewType.MEMBER_REGISTRY ? (options?.memberId ?? null) : null;

      setReportSection(nextReportSection);
      setSelectedMemberId(nextMemberId);

      if (currentUser) {
        syncUrlHash(authorized, {
          reportSection: nextReportSection,
          memberId: nextMemberId,
          replace: options?.replace,
        });
      }

      if (authorized === effectiveViewRef.current) return;
      effectiveViewRef.current = authorized;
      setCurrentView(authorized);
    },
    [currentUser, syncUrlHash]
  );

  // Stable props let <MemoDashboard> skip re-rendering when App re-renders for
  // an unrelated view change.
  const handleDashboardNavigate = useCallback(
    (view: ViewType, targetSection?: ReportSection) => {
      changeView(view, {
        reportSection: view === ViewType.FINAL_REPORT ? targetSection ?? null : null,
      });
    },
    [changeView]
  );

  const handleReportSectionChange = useCallback(
    (section: ReportSection) => {
      setReportSection(section);
      syncUrlHash(ViewType.FINAL_REPORT, { reportSection: section, replace: true });
    },
    [syncUrlHash]
  );

  const handleMemberModalChange = useCallback(
    (memberId: string | null) => {
      setSelectedMemberId(memberId);
      if (effectiveViewRef.current === ViewType.MEMBER_REGISTRY) {
        syncUrlHash(ViewType.MEMBER_REGISTRY, { memberId, replace: true });
      }
    },
    [syncUrlHash]
  );

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const mobileScrim = usePresence(isSidebarOpen, DURATION.base);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  // Force password change state
  const [pwForm, setPwForm] = useState({ current: '', newPw: '', confirm: '' });
  const [pwLoading, setPwLoading] = useState(false);
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });

  const pwHasMin = pwForm.newPw.length >= 8;
  const pwHasNumber = /[0-9]/.test(pwForm.newPw);
  const pwHasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwForm.newPw);
  const isPasswordRuleComplete = pwHasMin && pwHasNumber && pwHasSpecial;
  const nextPasswordRequirement = !pwHasMin
    ? 'At least 8 characters'
    : !pwHasNumber
    ? 'Contains at least one number'
    : !pwHasSpecial
    ? 'Contains at least one special character'
    : 'All password requirements met';
  const pwMatches = pwForm.confirm.length > 0 && pwForm.newPw === pwForm.confirm;
  const canSubmitPasswordChange = Boolean(
    pwForm.current && pwHasMin && pwHasNumber && pwHasSpecial && pwMatches && !pwLoading
  );
  
  // Track auth globally for background API prevention
  useEffect(() => {
    (window as any).isAuthenticated = isAuthenticated;
  }, [isAuthenticated]);

  // Keep Dashboard mounted once visited by Admin/Staff so returning from
  // Members/Approvals is instant (0ms) instead of destroying & rebuilding charts.
  const [hasMountedDashboard, setHasMountedDashboard] = useState(false);
  const prevEffectiveViewRef = useRef<ViewType>(effectiveView);

  useEffect(() => {
    if (!currentUser || currentUser.role === 'Senior') {
      setHasMountedDashboard(false);
      return;
    }
    let refreshTimer: number | null = null;
    if (effectiveView === ViewType.DASHBOARD) {
      if (!hasMountedDashboard) {
        setHasMountedDashboard(true);
      } else if (prevEffectiveViewRef.current !== ViewType.DASHBOARD) {
        // Defer background revalidation until the page entrance settles so
        // network/state updates never compete with the return animation.
        refreshTimer = window.setTimeout(() => {
          dashboardRef.current?.refresh();
        }, DURATION.page + 40);
      }
    }
    prevEffectiveViewRef.current = effectiveView;
    return () => {
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
    };
  }, [currentUser, effectiveView, hasMountedDashboard]);

  // State for public registration flow
  const [isRegistering, setIsRegistering] = useState(false);

  // Logout Modal State
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // Isolated Toast bus: firing or dismissing toasts never re-renders App/Sidebar/Header/Views.
  const notify = useCallback((message: string, type: ToastType = 'success') => {
    const safeMessage = toUserFriendlyMessage(message, type);
    if (type === 'error' && safeMessage !== message) {
      console.error('Technical error message hidden from user:', message);
    }
    emitToast(safeMessage, type);
  }, []);

  const reportSectionRef = useRef(reportSection);
  reportSectionRef.current = reportSection;

  const navigateToView = useCallback(
    (view: ViewType) => {
      changeView(view, {
        reportSection: view === ViewType.FINAL_REPORT ? reportSectionRef.current : null,
        memberId: null,
      });
    },
    [changeView]
  );

  const handleToggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => !prev);
  }, []);

  const handleSidebarSelect = useCallback(
    (view: ViewType) => {
      navigateToView(view);
      if (window.innerWidth < 768) setIsSidebarOpen(false);
    },
    [navigateToView]
  );

  const handleHeaderSelectSenior = useCallback(
    (senior: any) => {
      const memberId = senior?.id ? String(senior.id) : null;
      changeView(ViewType.MEMBER_REGISTRY, { memberId });
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('header-search-senior', { detail: senior }));
      }, 150);
    },
    [changeView]
  );

  const requestLogout = useCallback(() => {
    setIsLogoutConfirmOpen(true);
  }, []);

  const cancelLogout = useCallback(() => {
    setIsLogoutConfirmOpen(false);
  }, []);

  // Responsive Sidebar Logic
  useEffect(() => {
    const handleResize = () => {
      // < 1024 (lg) covers tablets and mobile.
      if (window.innerWidth < 1024) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };

    // Initial check
    handleResize();

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);



  // Resolve initial view from URL hash (preserving deep links across refresh /
  // new tabs) or fall back to the role's default landing view.
  const lastAuthUserKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser) {
      lastAuthUserKeyRef.current = null;
      return;
    }

    const userKey = `${currentUser.role}:${currentUser.id}`;
    if (lastAuthUserKeyRef.current === userKey) return;
    lastAuthUserKeyRef.current = userKey;

    const parsed = parseHashRoute(window.location.hash);
    if (parsed) {
      const authorized = resolveAuthorizedView(parsed.view, currentUser);
      const keepParams = authorized === parsed.view;
      changeView(authorized, {
        reportSection: keepParams ? parsed.reportSection ?? null : null,
        memberId: keepParams ? parsed.memberId ?? null : null,
        replace: true,
      });
    } else {
      changeView(getDefaultViewForUser(currentUser), { replace: true });
    }
  }, [currentUser, changeView]);

  // Sync browser Back/Forward navigation and manual URL hash edits
  useEffect(() => {
    if (!currentUser) return;

    const handleHashChange = () => {
      const parsed = parseHashRoute(window.location.hash);
      if (!parsed) return;
      const authorized = resolveAuthorizedView(parsed.view, currentUser);
      const keepParams = authorized === parsed.view;
      setReportSection(keepParams ? parsed.reportSection ?? null : null);
      setSelectedMemberId(keepParams ? parsed.memberId ?? null : null);
      effectiveViewRef.current = authorized;
      setCurrentView(authorized);
      if (!keepParams) {
        syncUrlHash(authorized, { replace: true });
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [currentUser, syncUrlHash]);

  const confirmLogout = async () => {
    clearAddMemberDrafts();
    await logout();
    setIsRegistering(false);
    setIsLogoutConfirmOpen(false);
    setReportSection(null);
    setSelectedMemberId(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  };

  // Show loading screen while verifying session or performing auth operations
  if (loading) {
    return <BootSplash exiting={false} />;
  }

  const splashOverlay = splashPhase !== 'hidden' ? <BootSplash exiting={splashPhase === 'exiting'} /> : null;

  const renderDashboard = () => {
    // Seniors must never mount the admin dashboard (it fires admin-only
    // requests); the effective-view guard above already prevents it.
    if (!currentUser || currentUser.role === 'Senior') return null;
    return (
      <MemoDashboard
        ref={dashboardRef}
        setView={changeView}
        onCardNavigate={handleDashboardNavigate}
      />
    );
  };

  const renderView = () => {
    if (!currentUser) return null;

    switch (effectiveView) {
      // Admin / Staff Views (Dashboard is kept alive separately above)
      case ViewType.DASHBOARD:
        return null;
      case ViewType.ADD_MEMBER:
        // Used by Seniors (Update) and Staff (Register)
        // If Senior, it acts as "Update Profile"
        return <AddMemberForm 
          currentUser={currentUser} 
          notify={notify}
          setView={changeView}
          onSuccess={() => {
             if (currentUser.role !== 'Senior') {
               changeView(ViewType.MEMBER_REGISTRY);
             } else {
               notify("Update request submitted successfully.", "success");
               changeView(ViewType.USER_DASHBOARD);
             }
          }} 
        />;
      case ViewType.MEMBER_REGISTRY:
        return (
          <MemberRegistry
            currentUser={currentUser}
            notify={notify}
            setView={changeView}
            initialMemberId={selectedMemberId}
            onMemberModalChange={handleMemberModalChange}
          />
        );
      case ViewType.AVAILABLE_IDS:
        return <AvailableIdsView notify={notify} />;
      case ViewType.BIRTHDAY_CALENDAR:
        return (
          <BirthdayCalendarView
            currentUser={currentUser}
            notify={notify}
          />
        );
      case ViewType.ACCOUNT:
        return <Account currentUser={currentUser} notify={notify} />;
      case ViewType.HISTORY:
        return <HistoryLogView notify={notify} />;
      case ViewType.FINAL_REPORT:
        return (
          <ReportView
            notify={notify}
            setGlobalLoading={setIsGeneratingReport}
            initialSection={reportSection ?? undefined}
            onSectionChange={handleReportSectionChange}
          />
        );
      case ViewType.BACKUP:
        return <BackupView notify={notify} />;
      case ViewType.APPROVAL:
        return <ApprovalView notify={notify} setView={changeView} />;
      case ViewType.ARCHIVE:
        return <BackupView notify={notify} initialSection="archive" />;
      case ViewType.BATCH_PRINT:
        return <BatchPrint currentUser={currentUser} notify={notify} />;
      
      // Senior User Views
      case ViewType.USER_DASHBOARD:
        return <UserDashboard currentUser={currentUser} notify={notify} />;
      case ViewType.USER_REVIEW:
        return <UserReview currentUser={currentUser} />;
        
      default:
        return null;
    }
  };

  // If not logged in and registering, show Public Registration View
  if (!currentUser && isRegistering) {
    return (
      <div className="registration-page min-h-screen w-full bg-canvas flex flex-col px-4 py-5 sm:px-8 sm:py-7 lg:px-12">
        <ToastHost />
        <div className="w-full max-w-[1000px] mx-auto flex-1 flex flex-col signup-entry-shell">
          {/* Unified Editorial Public Header matching LoginView */}
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-200/80 signup-entry-header">
            <div className="inline-flex items-center gap-3.5 min-w-0">
              <div className="flex items-center gap-2.5 shrink-0">
                <img
                  src="img/pjn_logo.png"
                  alt="Municipality of Pagsanjan Seal"
                  width={42}
                  height={42}
                  decoding="async"
                  className="h-[38px] w-[38px] sm:h-[42px] sm:w-[42px] object-contain"
                />
                <span className="h-8 w-px bg-slate-300" aria-hidden="true" />
                <img
                  src="img/osca_logo.png"
                  alt="OSCA Pagsanjan Logo"
                  width={42}
                  height={42}
                  decoding="async"
                  className="h-[38px] w-[38px] sm:h-[42px] sm:w-[42px] object-contain"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[17px] sm:text-[18px] font-bold tracking-tight text-slate-950">
                    OSCA Pagsanjan
                  </span>
                  <span className="inline-flex items-center rounded-full bg-primary/10 border border-primary/20 px-2.5 py-0.5 text-[12px] font-semibold text-primary">
                    Online Application
                  </span>
                </div>
                <p className="mt-0.5 text-[13.5px] sm:text-[14px] font-medium text-slate-600 truncate">
                  Municipality of Pagsanjan, Laguna
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setIsRegistering(false)}
                className="flex-1 sm:flex-initial h-[42px] px-4 rounded-xl bg-surface text-fg text-[14px] font-semibold border border-line hover:bg-slate-50 shadow-[0_1px_2px_rgba(15,23,42,0.04)] inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus shrink-0"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Back to Login</span>
              </button>
            </div>
          </header>

          {/* Direct Registration Wizard (no double-nested card) */}
          <main className="flex-1 w-full signup-entry-card">
            <PublicRegistrationForm
              notify={notify}
              onSuccess={() => {
                setIsRegistering(false);
              }}
              onCancel={() => setIsRegistering(false)}
            />
          </main>

          <footer className="mt-8 pt-4 text-center">
            <p className="text-[13.5px] font-medium text-slate-600">
              &copy; 2026 OSCA Pagsanjan &middot; Senior Citizen ID Online Application
            </p>
          </footer>
        </div>
      </div>
    );
  }

  // If not logged in and not registering, show Login View
  if (!isAuthenticated) {
    return (
      <>
        <ToastHost />
        <LoginView onRegister={() => setIsRegistering(true)} notify={notify} />
      </>
    );
  }

  if (!currentUser) {
    return null;
  }

  // Authenticated View

  // Force password change modal for seniors with default password
  if (currentUser?.forcePasswordChange) {
    const handlePasswordChange = async (e: React.FormEvent) => {
      e.preventDefault();
      if (pwForm.newPw !== pwForm.confirm) {
        notify('New passwords do not match.', 'error');
        return;
      }
      if (pwForm.newPw.length < 8) {
        notify('New password must be at least 8 characters.', 'error');
        return;
      }
      if (!pwHasNumber || !pwHasSpecial) {
        notify('New password must include at least one number and one special character.', 'error');
        return;
      }
      setPwLoading(true);
      try {
        await authAPI.changePassword(pwForm.current, pwForm.newPw, pwForm.confirm);
        notify('Password changed successfully!', 'success');
        setPwForm({ current: '', newPw: '', confirm: '' });
        await checkAuth();
      } catch (error: any) {
        console.error('Failed to change password:', error);
        notify('Unable to change password right now. Please try again.', 'error');
      } finally {
        setPwLoading(false);
      }
    };

    return (
      <div className="min-h-screen bg-canvas p-4 md:p-8 relative overflow-hidden">
        <ToastHost />

        <div className="max-w-5xl mx-auto space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in slide-in-from-top-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 md:w-14 md:h-14 bg-white rounded-ios p-1 border border-slate-200 shadow-sm flex items-center justify-center shrink-0">
                <img
                  src="img/osca_logo.png"
                  alt="OSCA Logo"
                  width={48}
                  height={48}
                  decoding="async"
                  className="w-full h-full object-contain rounded-ios"
                />
              </div>
              <div className="w-12 h-12 md:w-14 md:h-14 bg-white rounded-ios p-1 border border-slate-200 shadow-sm flex items-center justify-center shrink-0">
                <img
                  src="img/pjn_logo.png"
                  alt="Pagsanjan Seal"
                  width={48}
                  height={48}
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="flex flex-col">
                <span className="font-bold text-xl md:text-2xl tracking-tight text-slate-900 leading-none">OSCA Pagsanjan</span>
                <span className="text-[11px] md:text-xs font-semibold text-slate-600 uppercase tracking-wider mt-0.5">Account Security</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row w-full md:w-auto items-stretch sm:items-center gap-2">
              <div className="px-5 py-2.5 bg-surface text-muted rounded-ios font-semibold border border-line shadow-sm text-center md:text-left">
                Password Update Required
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (pwLoading) return;
                  await logout();
                  setIsRegistering(false);
                }}
                className="px-5 py-2.5 bg-surface text-fg rounded-ios font-semibold border border-line hover:bg-slate-50 transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <LogOut size={16} />
                Log Out
              </button>
              <ThemeToggle />
            </div>
          </div>

          <div className="relative z-10 w-full max-w-md mx-auto ios-card p-8 md:p-10 shadow-ios-lg motion-scale-in">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 bg-systemBlue/20 rounded-ios flex items-center justify-center">
                <KeyRound className="w-6 h-6 text-systemBlue" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">Security Update</h2>
                <p className="text-sm text-slate-500">Please update your password to continue.</p>
              </div>
            </div>

            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label htmlFor="force-password-current" className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 pl-1 mb-1 block">Current Password</label>
                <div className="relative">
                  <input
                    id="force-password-current"
                    name="currentPassword"
                    type={showPw.current ? 'text' : 'password'}
                    value={pwForm.current}
                    onChange={e => setPwForm(p => ({ ...p, current: e.target.value }))}
                    placeholder="Enter current"
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-12 text-slate-800 placeholder-slate-400 font-semibold focus:border-blue-600 focus:ring-4 focus:ring-blue-100 transition-[border-color,box-shadow] duration-150"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(prev => ({ ...prev, current: !prev.current }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPw.current ? 'Hide current password' : 'Show current password'}
                  >
                    {showPw.current ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="force-password-new" className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 pl-1 mb-1 block">New Password</label>
                <div className="relative">
                  <input
                    id="force-password-new"
                    name="newPassword"
                    type={showPw.next ? 'text' : 'password'}
                    value={pwForm.newPw}
                    onChange={e => setPwForm(p => ({ ...p, newPw: e.target.value }))}
                    placeholder="At least 8 characters"
                    required
                    minLength={8}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-12 text-slate-800 placeholder-slate-400 font-semibold focus:border-blue-600 focus:ring-4 focus:ring-blue-100 transition-[border-color,box-shadow] duration-150"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(prev => ({ ...prev, next: !prev.next }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPw.next ? 'Hide new password' : 'Show new password'}
                  >
                    {showPw.next ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <p className={`mt-2 text-xs font-semibold pl-1 flex items-center gap-1 ${isPasswordRuleComplete ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {isPasswordRuleComplete ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
                  {nextPasswordRequirement}
                </p>
              </div>
              <div>
                <label htmlFor="force-password-confirm" className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 pl-1 mb-1 block">Confirm New</label>
                <div className="relative">
                  <input
                    id="force-password-confirm"
                    name="confirmPassword"
                    type={showPw.confirm ? 'text' : 'password'}
                    value={pwForm.confirm}
                    onChange={e => setPwForm(p => ({ ...p, confirm: e.target.value }))}
                    placeholder="Repeat new password"
                    required
                    minLength={8}
                    className={`w-full rounded-xl bg-white px-4 py-3 pr-12 text-slate-800 placeholder-slate-400 font-semibold focus:ring-4 transition-[border-color,box-shadow] duration-150 ${
                      pwForm.confirm.length === 0
                        ? 'border border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                        : pwMatches
                        ? 'border border-emerald-400 focus:border-emerald-500 focus:ring-emerald-100'
                        : 'border border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(prev => ({ ...prev, confirm: !prev.confirm }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPw.confirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showPw.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {pwForm.confirm.length > 0 && (
                  <p className={`mt-2 text-xs font-semibold pl-1 flex items-center gap-1 motion-message-in ${pwMatches ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {pwMatches ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
                    {pwMatches ? 'Passwords match' : 'Passwords do not match'}
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={!canSubmitPasswordChange}
                className={`w-full py-3.5 mt-2 rounded-ios font-semibold flex items-center justify-center gap-2 transition-colors duration-150 ${
                  canSubmitPasswordChange
                    ? 'ios-btn-primary'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {pwLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Updating...
                  </>
                ) : (
                  'Change Password'
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const showKeptAliveDashboard =
    currentUser.role !== 'Senior' && (hasMountedDashboard || effectiveView === ViewType.DASHBOARD);
  const isDashboardActive = effectiveView === ViewType.DASHBOARD && currentUser.role !== 'Senior';

  return (
    <BackgroundTasksProvider currentUser={currentUser} notify={notify}>
      <div className="flex h-screen bg-canvas overflow-hidden text-slate-900 relative">
        <ToastHost />

        {/* Mobile Backdrop */}
        {mobileScrim.mounted && (
          <div
            aria-hidden="true"
            data-state={mobileScrim.state}
            className="fixed inset-0 bg-black/50 z-40 md:hidden motion-backdrop"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}

        <Sidebar 
          currentView={effectiveView} 
          setView={handleSidebarSelect}
          isOpen={isSidebarOpen}
          toggleSidebar={handleToggleSidebar}
          currentUser={currentUser}
        />
        
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <Header 
            viewTitle={effectiveView} 
            toggleSidebar={handleToggleSidebar}
            currentUser={currentUser}
            onLogout={requestLogout}
            setView={navigateToView}
            onSelectSenior={handleHeaderSelectSenior}
          />
          
          <main ref={mainRef} className="flex-1 overflow-y-auto print:overflow-visible px-3.5 sm:px-4 md:px-6 lg:px-8 pt-2.5 md:pt-3 pb-6 lg:pb-8 no-scrollbar">
            <div className="max-w-7xl mx-auto">
              {showKeptAliveDashboard && (
                <div
                  className={isDashboardActive ? 'app-view' : 'hidden'}
                  aria-hidden={!isDashboardActive || undefined}
                >
                  {renderDashboard()}
                </div>
              )}

              {!isDashboardActive && (
                <div className="app-view" key={effectiveView}>
                  {renderView()}
                </div>
              )}
            </div>
          </main>
        </div>

        {/* Non-blocking Background Export & Backup Progress Tray */}
        <BackgroundTaskBar />

        {/* Logout Confirmation Modal - Rendered at App level to cover Sidebar */}
        <ConfirmModal
          isOpen={isLogoutConfirmOpen}
          title="Confirm Logout"
          message="Are you sure you want to log out of your account?"
          variant="warning"
          confirmLabel="Logout"
          onConfirm={confirmLogout}
          onCancel={cancelLogout}
        />

        {/* Global Report Generation Overlay (used only if synchronous fallback runs) */}
        <ModalShell
          open={isGeneratingReport}
          closeOnEscape={false}
          ariaLabel="Generating report"
          backdropClassName="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/45"
          panelClassName="bg-white p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4"
        >
          <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center">
            <Clock className="w-8 h-8 text-blue-900 animate-spin" />
          </div>
          <div className="text-center">
            <h3 className="text-xl font-black text-slate-800 tracking-tight">GENERATING REPORT</h3>
            <p className="text-sm font-medium text-slate-500">Compiling statistics and masterlists...</p>
          </div>
        </ModalShell>
        {splashOverlay}
      </div>
    </BackgroundTasksProvider>
  );
};

export default App;
