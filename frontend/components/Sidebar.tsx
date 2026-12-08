import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  LayoutDashboard,
  UserPlus,
  Users,
  UserCircle,
  History,
  DatabaseBackup,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileCheck,
  Home,
  FileText,
  Edit,
  Printer,
  CircleDot,
  Cake,
} from 'lucide-react';
import { ViewType, CurrentUser } from '../types';
import { seniorsAPI } from '../services/api';
import { buildHashRoute } from '../utils/viewRouting';
import { prefersReducedMotion } from '../motion';

interface SidebarProps {
  currentView: ViewType;
  setView: (view: ViewType) => void;
  isOpen: boolean;
  toggleSidebar: () => void;
  currentUser: CurrentUser;
}

const OSCA_NAV_ITEMS = [
  // Admin / Staff Items
  { id: ViewType.DASHBOARD, label: 'Dashboard', icon: LayoutDashboard, roles: ['Admin', 'Staff'], group: 'OVERVIEW' },
  { id: ViewType.APPROVAL, label: 'For Approvals', icon: FileCheck, roles: ['Admin', 'Staff'], group: 'OPERATIONS' },
  { id: ViewType.ADD_MEMBER, label: 'Registration', icon: UserPlus, roles: ['Admin', 'Staff'], group: 'OPERATIONS' },
  { id: ViewType.MEMBER_REGISTRY, label: 'Members', icon: Users, roles: ['Admin', 'Staff'], group: 'OPERATIONS' },
  { id: ViewType.AVAILABLE_IDS, label: 'Available IDs', icon: CircleDot, roles: ['Admin', 'Staff'], group: 'OPERATIONS' },
  { id: ViewType.BIRTHDAY_CALENDAR, label: 'Birthday Calendar', icon: Cake, roles: ['Admin'], group: 'OPERATIONS' },
  { id: ViewType.BATCH_PRINT, label: 'Batch Print', icon: Printer, roles: ['Admin', 'Staff'], group: 'DOCUMENTS' },
  { id: ViewType.FINAL_REPORT, label: 'Reports', icon: FileSpreadsheet, roles: ['Admin', 'Staff'], group: 'DOCUMENTS' },
  { id: ViewType.ACCOUNT, label: 'Accounts', icon: UserCircle, roles: ['Admin', 'Staff'], group: 'SYSTEM' },
  { id: ViewType.HISTORY, label: 'System Logs', icon: History, roles: ['Admin'], group: 'SYSTEM' },
  { id: ViewType.BACKUP, label: 'Backup', icon: DatabaseBackup, roles: ['Admin'], group: 'SYSTEM' },

  // Senior User Items
  { id: ViewType.USER_DASHBOARD, label: 'Home', icon: Home, roles: ['Senior'], group: 'PORTAL' },
  { id: ViewType.USER_REVIEW, label: 'My Record', icon: FileText, roles: ['Senior'], requiresApproval: true, group: 'PORTAL' },
  { id: ViewType.ADD_MEMBER, label: 'Update Info', icon: Edit, roles: ['Senior'], group: 'PORTAL' },
] as const;

const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  setView,
  isOpen,
  toggleSidebar,
  currentUser,
}) => {
  const [, setSeniorStatus] = useState<string>('Pending');
  const navRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Partial<Record<ViewType, HTMLAnchorElement | null>>>({});
  const [indicator, setIndicator] = useState<{ y: number; measured: boolean; animate: boolean }>({
    y: 0,
    measured: false,
    animate: false,
  });

  // Fetch senior status if role is Senior
  useEffect(() => {
    if (currentUser && currentUser.role === 'Senior') {
      const fetchStatus = async () => {
        try {
          const data = await seniorsAPI.getById(currentUser.id as any);
          setSeniorStatus(data.status || 'Pending');
        } catch (error: any) {
          if (error.status !== 401) {
            console.error('Failed to fetch senior status', error);
          }
        }
      };
      fetchStatus();
    }
  }, [currentUser?.id, currentUser?.role]);

  // Group role-visible items once per role instead of rebuilding arrays every render.
  const groupedNavItems = useMemo(() => {
    const acc: Record<string, Array<(typeof OSCA_NAV_ITEMS)[number]>> = {};
    for (const item of OSCA_NAV_ITEMS) {
      if (!(item.roles as readonly string[]).includes(currentUser.role)) continue;
      const group = item.group || 'OTHER';
      if (!acc[group]) acc[group] = [];
      acc[group].push(item);
    }
    return acc;
  }, [currentUser.role]);

  // Measure active link position so a single GPU-composited pill glides between items
  // using pure `transform: translate3d(...)` (never animating `top` or `height`).
  useLayoutEffect(() => {
    const navEl = navRef.current;
    const activeEl = itemRefs.current[currentView];
    if (!navEl || !activeEl) {
      setIndicator((prev) => (prev.measured ? { ...prev, measured: false } : prev));
      return;
    }

    const navRect = navEl.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();
    if (itemRect.height <= 0) return;

    const pillHeight = 44;
    const nextY = Math.round(
      itemRect.top - navRect.top + navEl.scrollTop + (itemRect.height - pillHeight) / 2
    );

    setIndicator((prev) => ({
      y: nextY,
      measured: true,
      animate: prev.measured,
    }));

    // Keep the active navigation item smoothly visible when the sidebar scrolls
    const padding = 24;
    if (itemRect.top < navRect.top + padding || itemRect.bottom > navRect.bottom - padding) {
      if (typeof activeEl.scrollIntoView === 'function') {
        activeEl.scrollIntoView({
          block: 'nearest',
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      }
    }
  }, [currentView, isOpen, currentUser.role]);

  return (
    <aside
      aria-label="Primary navigation"
      className={`
        no-print fixed inset-y-3 left-3 z-50 border floating-pill-surface flex flex-col overflow-hidden transition-transform duration-slow ease-out
        ${
          isOpen
            ? 'translate-x-0 w-[264px] rounded-[28px]'
            : '-translate-x-[calc(100%+1.5rem)] w-[264px] rounded-[28px] md:translate-x-0 md:w-[76px] md:rounded-[38px]'
        }
        md:static md:my-3.5 md:ml-3.5 lg:my-4 lg:ml-4 md:h-[calc(100%-1.75rem)] lg:h-[calc(100%-2rem)] shrink-0
      `}
    >
      {/* Brand Cap */}
      <div className="px-4 py-3.5 flex items-center min-h-[68px] border-b border-slate-100/90 overflow-hidden">
        <div className="flex items-center gap-3 w-full">
          <div className="shrink-0 w-11 h-11 bg-slate-50 dark:bg-surface-elevated rounded-full border border-slate-200/70 dark:border-line flex items-center justify-center p-1.5">
            <img
              src="img/osca_logo.png"
              alt="OSCA Logo"
              width={40}
              height={40}
              decoding="async"
              className="w-full h-full object-contain"
            />
          </div>
          <div
            className={`w-[172px] shrink-0 flex flex-col overflow-hidden transition-[opacity,transform] duration-base ease-out ${
              isOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
            }`}
          >
            <span className="font-bold text-[14.5px] text-fg truncate leading-tight tracking-tight">
              OSCA Pagsanjan
            </span>
            <span className="text-[11px] text-muted truncate leading-tight mt-0.5">
              Senior Citizens Affairs
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Groups */}
      <nav
        ref={navRef}
        className="relative flex-1 px-4 py-4 overflow-y-auto overscroll-y-contain scroll-smooth no-scrollbar flex flex-col gap-4"
      >
        {indicator.measured && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-4 right-4 top-0 z-0 h-11 rounded-full bg-systemBlue/10 dark:bg-systemBlue/15 border border-transparent dark:border-systemBlue/30 shadow-none dark:shadow-[0_2px_10px_-3px_rgb(var(--c-systemBlue-bg)/0.2)] ${
              indicator.animate ? 'nav-indicator' : ''
            }`}
            style={{ transform: `translate3d(0, ${indicator.y}px, 0)` }}
          />
        )}

        {Object.entries(groupedNavItems).map(([group, items]) => (
          <div key={group} className="flex flex-col gap-1">
            <div className="relative h-5 px-3 flex items-center overflow-hidden">
              <span
                className={`text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-[0.1em] whitespace-nowrap transition-[opacity,transform] duration-base ease-out ${
                  isOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
                }`}
              >
                {group}
              </span>
              <span
                aria-hidden="true"
                className={`absolute left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-slate-200/90 transition-opacity duration-base ease-out ${
                  isOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
                }`}
              />
            </div>
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              const href = buildHashRoute({ view: item.id });
              return (
                <a
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  href={href}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(e) => {
                    // Allow Ctrl/Cmd/Shift/middle-click to open this view in a new tab
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                      return;
                    }
                    e.preventDefault();
                    setView(item.id);
                  }}
                  className={`relative z-10 w-full h-11 flex items-center pl-3 pr-3.5 gap-3 overflow-hidden rounded-full transition-colors duration-fast group
                    ${
                      isActive
                        ? `text-primary font-semibold ${
                            !indicator.measured
                              ? 'bg-systemBlue/10 dark:bg-systemBlue/15 border border-transparent dark:border-systemBlue/30'
                              : 'border border-transparent'
                          }`
                        : 'text-muted hover:bg-slate-100/80 dark:hover:bg-surface-elevated/80 hover:text-fg border border-transparent'
                    }`}
                  title={
                    !isOpen
                      ? `${item.label} (Ctrl+Click to open in new tab)`
                      : 'Ctrl+Click to open in new tab'
                  }
                >
                  <div className="shrink-0 flex items-center justify-center w-5">
                    <Icon
                      size={19}
                      className={`transition-[color,transform] duration-fast ${
                        isActive
                          ? 'text-primary'
                          : 'text-slate-500 group-hover:text-slate-800 group-hover:scale-105'
                      }`}
                      strokeWidth={isActive ? 2.4 : 2}
                      fill={isActive ? 'currentColor' : 'none'}
                      fillOpacity={isActive ? 0.14 : 0}
                    />
                  </div>
                  <span
                    className={`text-[13px] whitespace-nowrap transition-[opacity,transform] duration-base ease-out origin-left ${
                      isActive ? 'font-semibold' : 'font-medium'
                    } ${
                      isOpen
                        ? 'opacity-100 translate-x-0'
                        : 'opacity-0 -translate-x-2 pointer-events-none'
                    }`}
                  >
                    {item.label}
                  </span>
                </a>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Collapse Pill Cap */}
      <div className="hidden md:flex flex-col px-4 py-3 border-t border-slate-100/90">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-expanded={isOpen}
          className={`flex items-center h-10 w-full rounded-full hover:bg-slate-100/80 dark:hover:bg-surface-elevated text-muted hover:text-fg transition-colors duration-fast overflow-hidden ${
            isOpen ? 'px-3 justify-between' : 'justify-center'
          }`}
        >
          {isOpen && (
            <span className="text-[12px] font-medium tracking-tight whitespace-nowrap">
              Collapse
            </span>
          )}
          <span className="shrink-0 flex items-center justify-center">
            {isOpen ? (
              <ChevronLeft size={17} strokeWidth={2} />
            ) : (
              <ChevronRight size={17} strokeWidth={2} />
            )}
          </span>
        </button>
      </div>
    </aside>
  );
};

export default React.memo(Sidebar);
