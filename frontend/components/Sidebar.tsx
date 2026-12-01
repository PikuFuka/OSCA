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
} from 'lucide-react';
import { ViewType, CurrentUser } from '../types';
import { seniorsAPI } from '../services/api';
import { buildHashRoute } from '../utils/viewRouting';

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

  // Measure active link position so a single GPU-composited rail glides between items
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

    const barHeight = isOpen ? 20 : 24;
    const nextY = Math.round(
      itemRect.top - navRect.top + navEl.scrollTop + (itemRect.height - barHeight) / 2
    );

    setIndicator((prev) => ({
      y: nextY,
      measured: true,
      animate: prev.measured,
    }));
  }, [currentView, isOpen, currentUser.role]);

  return (
    <aside
      aria-label="Primary navigation"
      className={`
        no-print fixed inset-y-0 left-0 z-50 bg-white border-r border-slate-200 flex flex-col transition-transform duration-slow ease-out shadow-xl md:shadow-none
        ${isOpen ? 'translate-x-0 w-[280px]' : '-translate-x-full w-[280px] md:translate-x-0 md:w-[84px]'}
        md:static md:h-full
      `}
    >
      <div className="px-[18px] py-6 flex items-center min-h-[110px] border-b border-slate-100 overflow-hidden">
        <div className="flex items-center gap-3 w-full">
          <div className="relative shrink-0 w-12 h-12 bg-white rounded-xl border border-slate-200 flex items-center justify-center p-1.5 shadow-sm">
            <img
              src="img/osca_logo.png"
              alt="OSCA Logo"
              width={42}
              height={42}
              decoding="async"
              className="w-full h-full object-contain"
            />
            <div
              className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full"
              title="Online"
            />
          </div>
          <div
            className={`w-[180px] shrink-0 flex flex-col overflow-hidden transition-[opacity,transform] duration-base ease-out ${
              isOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
            }`}
          >
            <span className="font-semibold text-[15px] text-slate-900 truncate leading-tight tracking-tight">
              OSCA Management
            </span>
            <span className="text-[11px] text-slate-500 truncate leading-tight mt-0.5 font-medium">
              Office for Senior Citizens Affairs
            </span>
            <span className="text-[11px] text-slate-400 truncate leading-tight">
              Municipality of Pagsanjan
            </span>
          </div>
        </div>
      </div>

      <nav
        ref={navRef}
        className="relative flex-1 px-4 py-6 overflow-y-auto no-scrollbar flex flex-col gap-5"
      >
        {indicator.measured && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-4 top-0 z-10 w-[3px] rounded-r-full bg-systemBlue ${
              indicator.animate ? 'nav-indicator' : ''
            } ${isOpen ? 'h-5' : 'h-6'}`}
            style={{ transform: `translate3d(0, ${indicator.y}px, 0)` }}
          />
        )}

        {Object.entries(groupedNavItems).map(([group, items]) => (
          <div key={group} className="flex flex-col gap-1.5">
            <div className="relative h-4 px-3 flex items-center overflow-hidden">
              <span
                className={`text-[10px] font-bold text-slate-400 uppercase tracking-widest whitespace-nowrap transition-[opacity,transform] duration-base ease-out ${
                  isOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
                }`}
              >
                {group}
              </span>
              <span
                aria-hidden="true"
                className={`absolute left-1/2 -translate-x-1/2 w-5 h-px bg-slate-200 transition-opacity duration-base ease-out ${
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
                  className={`w-full flex items-center pl-[15px] pr-3 py-2.5 gap-3.5 overflow-hidden transition-colors duration-fast group relative
                    ${
                      isActive
                        ? 'bg-slate-50 text-slate-900 rounded-lg shadow-sm border border-slate-200/50'
                        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900 rounded-lg border border-transparent'
                    }`}
                  title={
                    !isOpen
                      ? `${item.label} (Ctrl+Click to open in new tab)`
                      : 'Ctrl+Click to open in new tab'
                  }
                >
                  <div className="shrink-0 flex items-center justify-center">
                    <Icon
                      size={20}
                      className={`transition-[color,transform] duration-fast ${
                        isActive
                          ? 'text-systemBlue'
                          : 'text-slate-400 group-hover:text-slate-600 group-hover:scale-105'
                      }`}
                      strokeWidth={isActive ? 2.5 : 2}
                      fill={isActive ? 'currentColor' : 'none'}
                      fillOpacity={isActive ? 0.1 : 0}
                    />
                  </div>
                  <span
                    className={`text-[13px] font-medium whitespace-nowrap transition-[opacity,transform] duration-base ease-out origin-left
                    ${
                      isOpen
                        ? 'opacity-100 translate-x-0'
                        : 'opacity-0 -translate-x-2 pointer-events-none'
                    }`}
                  >
                    {item.label}
                  </span>

                  {!indicator.measured && isActive && (
                    <div
                      aria-hidden="true"
                      className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] bg-systemBlue rounded-r-full ${
                        isOpen ? 'h-5' : 'h-6'
                      }`}
                    />
                  )}
                </a>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-col">
        <button
          onClick={toggleSidebar}
          aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-expanded={isOpen}
          className="w-full items-center justify-center p-2 rounded-lg hover:bg-slate-200/50 text-slate-400 hover:text-slate-600 transition-colors hidden md:flex"
        >
          {isOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
        </button>
      </div>
    </aside>
  );
};

export default React.memo(Sidebar);
