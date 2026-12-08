
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { 
  User, Menu, LogOut, Settings, ChevronDown, ChevronRight, X, Save,
  Search, Bell, Plus, FileCheck, FileSpreadsheet,
  Printer, DatabaseBackup, UserCircle, Activity,
  UserPlus, CheckCircle2, ShieldAlert,
  MapPin, LayoutDashboard, History, HardDrive,
  Users, ArrowRight, Command, CircleDot, Loader2, Cake
} from 'lucide-react';
import { CurrentUser, ViewType } from '../types';
import { useBarangays } from '../hooks/useBarangays';
import { requestsAPI, activityLogsAPI, seniorsAPI, authAPI } from '../services/api';
import { ProfilePhoto } from '../shared/components/ProfilePhoto';
import { ModalShell, Popover } from '../motion';
import { SkeletonCircle, SkeletonText } from './Skeleton';
import { emitToast } from '../utils/toastBus';
import ThemeToggle from './ThemeToggle';

interface NotificationItem {
  id: string;
  type: 'approval' | 'registration' | 'alert' | 'system';
  title: string;
  message: string;
  time: string;
  isRead: boolean;
}

interface SearchResultItem {
  id: string;
  category: 'person' | 'barangay' | 'action' | 'page';
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  iconBg: string;
  data?: any;
  adminOnly?: boolean;
}

interface HeaderProps {
  viewTitle: string;
  toggleSidebar: () => void;
  currentUser: CurrentUser;
  onLogout: () => void;
  setView?: (view: ViewType) => void;
  onSelectSenior?: (senior: any) => void;
}

const getHeaderTitle = (viewTitle: string) => {
  const normalized = viewTitle.replace(/_/g, ' ');
  const map: Record<string, string> = {
    'DASHBOARD': 'Dashboard',
    'ADD MEMBER': 'Registration',
    'MEMBER REGISTRY': 'Members',
    'AVAILABLE IDS': 'Available IDs',
    'BIRTHDAY CALENDAR': 'Birthday Calendar',
    'APPROVAL': 'For Approvals',
    'BATCH PRINT': 'Batch Print',
    'FINAL REPORT': 'Reports',
    'ACCOUNT': 'Accounts',
    'HISTORY': 'System Logs',
    'BACKUP': 'Backup',
    'ARCHIVE': 'Archive',
    'USER DASHBOARD': 'Home',
    'USER REVIEW': 'My Record',
    'REVIEW': 'My Record',
  };
  return map[normalized] || normalized;
};

const getUserInitials = (name?: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const getSeniorDisplayName = (senior: any) => {
  const name = [
    senior.first_name || senior.firstName,
    senior.middle_name || senior.middleName,
    senior.last_name || senior.lastName,
    senior.extension_name || senior.extensionName,
  ].filter(Boolean).join(' ').trim();

  return name || senior.name || 'Unknown Senior';
};

const PAGE_DIRECTORY: SearchResultItem[] = [
  { id: 'page-dashboard', category: 'page', label: 'Dashboard', sublabel: 'Overview & statistics', icon: <LayoutDashboard size={14} />, iconBg: 'bg-blue-50 text-blue-600', data: ViewType.DASHBOARD },
  { id: 'page-members', category: 'page', label: 'Member Registry', sublabel: 'View all senior citizen records', icon: <Users size={14} />, iconBg: 'bg-indigo-50 text-indigo-600', data: ViewType.MEMBER_REGISTRY },
  { id: 'page-available-ids', category: 'page', label: 'Available IDs', sublabel: 'View vacant OSCA ID numbers', icon: <CircleDot size={14} />, iconBg: 'bg-sky-50 text-sky-600', data: ViewType.AVAILABLE_IDS },
  { id: 'page-birthdays', category: 'page', label: 'Birthday Calendar', sublabel: 'Monthly senior birthday calendar', icon: <Cake size={14} />, iconBg: 'bg-amber-50 text-amber-600', data: ViewType.BIRTHDAY_CALENDAR, adminOnly: true },
  { id: 'page-approval', category: 'page', label: 'Approvals', sublabel: 'Review pending registrations', icon: <FileCheck size={14} />, iconBg: 'bg-amber-50 text-amber-600', data: ViewType.APPROVAL },
  { id: 'page-reports', category: 'page', label: 'Reports', sublabel: 'Generate & export reports', icon: <FileSpreadsheet size={14} />, iconBg: 'bg-emerald-50 text-emerald-600', data: ViewType.FINAL_REPORT },
  { id: 'page-batch', category: 'page', label: 'Batch Print', sublabel: 'Print ID cards in bulk', icon: <Printer size={14} />, iconBg: 'bg-violet-50 text-violet-600', data: ViewType.BATCH_PRINT },
  { id: 'page-accounts', category: 'page', label: 'Accounts', sublabel: 'Manage system users', icon: <UserCircle size={14} />, iconBg: 'bg-rose-50 text-rose-600', data: ViewType.ACCOUNT },
  { id: 'page-history', category: 'page', label: 'System Logs', sublabel: 'Activity & audit trails', icon: <History size={14} />, iconBg: 'bg-slate-100 text-slate-600', data: ViewType.HISTORY, adminOnly: true },
  { id: 'page-backup', category: 'page', label: 'Backup', sublabel: 'Database backup & restore', icon: <HardDrive size={14} />, iconBg: 'bg-cyan-50 text-cyan-600', data: ViewType.BACKUP, adminOnly: true },
];

const ACTION_DIRECTORY: SearchResultItem[] = [
  { id: 'action-register', category: 'action', label: 'Register New Senior', sublabel: 'Go to registration form', icon: <UserPlus size={14} />, iconBg: 'bg-emerald-50 text-emerald-600', data: ViewType.ADD_MEMBER },
  { id: 'action-report', category: 'action', label: 'Generate Report', sublabel: 'Export active members', icon: <FileSpreadsheet size={14} />, iconBg: 'bg-amber-50 text-amber-600', data: ViewType.FINAL_REPORT },
  { id: 'action-print', category: 'action', label: 'Print Batch IDs', sublabel: 'Batch print ID cards', icon: <Printer size={14} />, iconBg: 'bg-violet-50 text-violet-600', data: ViewType.BATCH_PRINT },
  { id: 'action-backup', category: 'action', label: 'Backup Database', sublabel: 'Create database backup', icon: <DatabaseBackup size={14} />, iconBg: 'bg-cyan-50 text-cyan-600', data: ViewType.BACKUP, adminOnly: true },
];

const HeaderSearch: React.FC<{
  setView?: (view: ViewType) => void;
  onSelectSenior?: (senior: any) => void;
  userRole?: CurrentUser['role'];
}> = React.memo(({ setView, onSelectSenior, userRole }) => {
  const barangays = useBarangays();
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeResultIndex, setActiveResultIndex] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  // Search Debounce Effect
  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (searchQuery.length > 1) {
        setIsSearching(true);
        try {
          const res = await seniorsAPI.getAll({ search: searchQuery, per_page: 100 });
          const items = res.data || res || [];
          setSearchResults(items);
        } catch (e) {
          console.error("Search failed", e);
        } finally {
          setIsSearching(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  // Reset active index when search changes
  useEffect(() => {
    setActiveResultIndex(-1);
  }, [searchQuery]);

  // Only bind outside-click listener while search popover is open.
  useEffect(() => {
    if (!isSearchFocused) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSearchFocused]);

  // Ctrl+K shortcut to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchFocused(true);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const matchedBarangays = useMemo(() => {
    if (searchQuery.length < 2) return [];
    const q = searchQuery.toLowerCase();
    return barangays.filter(b => b.toLowerCase().includes(q)).slice(0, 5);
  }, [searchQuery, barangays]);

  const allowedPages = useMemo(
    () => PAGE_DIRECTORY.filter(p => !p.adminOnly || userRole === 'Admin'),
    [userRole]
  );

  const allowedActions = useMemo(
    () => ACTION_DIRECTORY.filter(a => !a.adminOnly || userRole === 'Admin'),
    [userRole]
  );

  const filteredPages = useMemo(() => {
    if (searchQuery.length < 1) return allowedPages;
    const q = searchQuery.toLowerCase();
    return allowedPages.filter(p => p.label.toLowerCase().includes(q) || (p.sublabel || '').toLowerCase().includes(q));
  }, [searchQuery, allowedPages]);

  const filteredActions = useMemo(() => {
    if (searchQuery.length < 1) return allowedActions;
    const q = searchQuery.toLowerCase();
    return allowedActions.filter(a => a.label.toLowerCase().includes(q) || (a.sublabel || '').toLowerCase().includes(q));
  }, [searchQuery, allowedActions]);

  const { allFlatResults, indexById } = useMemo(() => {
    const results: SearchResultItem[] = [];
    const map = new Map<string, number>();

    searchResults.forEach(senior => {
      const id = `person-${senior.id}`;
      map.set(id, results.length);
      results.push({
        id,
        category: 'person',
        label: getSeniorDisplayName(senior),
        sublabel: `${senior.osca_id || senior.oscaId || 'Pending ID'} • Brgy. ${senior.barangay || 'N/A'}`,
        icon: <User size={14} />,
        iconBg: 'bg-slate-100 text-slate-600',
        data: senior,
      });
    });

    matchedBarangays.forEach(b => {
      const id = `barangay-${b}`;
      map.set(id, results.length);
      results.push({
        id,
        category: 'barangay',
        label: `Brgy. ${b}`,
        sublabel: 'View members in this barangay',
        icon: <MapPin size={14} />,
        iconBg: 'bg-orange-50 text-orange-600',
        data: b,
      });
    });

    filteredActions.forEach(a => {
      map.set(a.id, results.length);
      results.push(a);
    });

    filteredPages.forEach(p => {
      map.set(p.id, results.length);
      results.push(p);
    });

    return { allFlatResults: results, indexById: map };
  }, [searchResults, matchedBarangays, filteredActions, filteredPages]);

  const handleSelectResult = useCallback((item: SearchResultItem) => {
    setIsSearchFocused(false);
    setSearchQuery('');
    setSearchResults([]);

    switch (item.category) {
      case 'person':
        if (onSelectSenior) {
          onSelectSenior(item.data);
        } else if (setView) {
          setView(ViewType.MEMBER_REGISTRY);
        }
        break;
      case 'barangay':
        if (setView) {
          setView(ViewType.MEMBER_REGISTRY);
        }
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('header-search-barangay', { detail: item.data }));
        }, 100);
        break;
      case 'action':
      case 'page':
        if (setView) {
          setView(item.data as ViewType);
        }
        break;
    }
  }, [setView, onSelectSenior]);

  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!isSearchFocused || allFlatResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveResultIndex(prev => (prev < allFlatResults.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveResultIndex(prev => (prev > 0 ? prev - 1 : allFlatResults.length - 1));
    } else if (e.key === 'Enter' && activeResultIndex >= 0) {
      e.preventDefault();
      handleSelectResult(allFlatResults[activeResultIndex]);
    } else if (e.key === 'Escape') {
      setIsSearchFocused(false);
      searchInputRef.current?.blur();
    }
  }, [isSearchFocused, allFlatResults, activeResultIndex, handleSelectResult]);

  return (
    <div className="hidden lg:flex w-full max-w-[360px] xl:max-w-[420px] shrink-0" ref={searchRef}>
      <div className="relative w-full">
        <div
          className={`flex items-center w-full h-9 rounded-full border transition-[border-color,background-color,box-shadow] duration-200 overflow-hidden group ${
            isSearchFocused
              ? 'bg-surface dark:bg-surface-elevated border-systemBlue/50 ring-[3px] ring-systemBlue/12'
              : 'bg-slate-50 dark:bg-canvas/75 border-line dark:border-line/80 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-canvas/95'
          }`}
        >
          <div className={`pl-3.5 pr-2 transition-colors ${isSearchFocused ? 'text-primary' : 'text-slate-500 dark:text-slate-400 group-hover:text-fg'}`}>
            <Search size={14.5} strokeWidth={2.2} />
          </div>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search people, barangay, pages..."
            data-focus-ring="none"
            className="w-full bg-transparent border-none outline-none focus:outline-none focus-visible:outline-none py-1 text-[13px] font-medium text-fg placeholder:text-slate-500 dark:placeholder:text-slate-400"
            onFocus={() => setIsSearchFocused(true)}
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus();
              }}
              className="mr-2 w-5 h-5 rounded-full flex items-center justify-center text-muted hover:text-fg hover:bg-slate-200/70 dark:hover:bg-surface-elevated transition-colors shrink-0"
            >
              <X size={12} strokeWidth={2.4} />
            </button>
          ) : (
            <kbd className="hidden xl:inline-flex items-center h-5 px-2 mr-2 rounded-full bg-surface/90 dark:bg-surface-elevated border border-line/80 text-[10px] font-semibold tracking-tight text-muted shrink-0 select-none">
              Ctrl K
            </kbd>
          )}
        </div>

        {/* Search Directory / Command Palette */}
        <Popover
          open={isSearchFocused}
          origin="top center"
          className="absolute top-full left-0 right-0 mt-2.5 bg-surface border border-line rounded-2xl shadow-xl shadow-slate-900/10 py-2 z-50 overflow-hidden flex flex-col max-h-[460px]"
        >
          {searchQuery.length === 0 ? (
            <div className="flex flex-col">
              <div className="px-4 pt-3 pb-2 flex items-center gap-2 text-slate-500">
                <Command size={14} />
                <p className="text-[12px] font-medium">Search people, barangays, or navigate anywhere...</p>
              </div>

              <div className="overflow-y-auto no-scrollbar flex flex-col">
                <span className="px-4 py-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider bg-slate-50 border-y border-slate-100 sticky top-0 z-10">Quick Navigation</span>
                {allowedPages.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleSelectResult(item)}
                    className="flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors group"
                  >
                    <div className={`w-8 h-8 rounded-lg ${item.iconBg} flex items-center justify-center shrink-0`}>
                      {item.icon}
                    </div>
                    <div className="flex flex-col flex-1 min-w-0">
                      <span className="text-[13px] font-semibold text-slate-800 group-hover:text-systemBlue transition-colors">{item.label}</span>
                      <span className="text-[11px] font-medium text-slate-500 truncate">{item.sublabel}</span>
                    </div>
                    <ArrowRight size={14} className="text-slate-300 group-hover:text-systemBlue transition-colors shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="overflow-y-auto no-scrollbar flex flex-col">
              {isSearching && searchResults.length === 0 && (
                <div className="py-1 skeleton-pulse" aria-busy="true" aria-label="Searching records">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                      <SkeletonCircle className="w-8 h-8" />
                      <div className="flex-1 space-y-1.5">
                        <SkeletonText className="h-3.5 w-36" />
                        <SkeletonText className="h-2.5 w-24" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!isSearching && searchQuery.length > 1 && allFlatResults.length === 0 && (
                <div className="px-4 py-6 flex flex-col items-center justify-center gap-2 text-slate-500 motion-state-in">
                  <Search size={20} strokeWidth={2} />
                  <p className="text-[12px] font-semibold text-slate-700">No results for "{searchQuery}"</p>
                  <p className="text-[11px] font-medium text-slate-500">Try a different keyword or name</p>
                </div>
              )}

              {searchResults.length > 0 && (
                <div className="flex flex-col pb-1">
                  <span className="px-4 py-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider bg-slate-50 border-y border-slate-100 sticky top-0 z-10 flex items-center gap-1.5">
                    <User size={11} /> People
                    <span className="ml-auto text-[11px] font-semibold text-slate-500 normal-case">{searchResults.length} found</span>
                  </span>
                  {searchResults.map(senior => {
                    const itemId = `person-${senior.id}`;
                    const isActive = indexById.get(itemId) === activeResultIndex;
                    return (
                      <button
                        key={senior.id}
                        onClick={() => handleSelectResult({ id: itemId, category: 'person', label: '', icon: null, iconBg: '', data: senior })}
                        className={`flex items-center gap-3 px-4 py-2.5 text-left transition-colors group ${
                          isActive ? 'bg-systemBlue/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isActive ? 'bg-systemBlue/10 text-systemBlue' : 'bg-slate-100 group-hover:bg-systemBlue/10 group-hover:text-systemBlue'
                        }`}>
                          {senior.idPhoto ? (
                            <ProfilePhoto
                              src={senior.idPhoto}
                              name={getSeniorDisplayName(senior)}
                              className="w-full h-full rounded-full object-cover"
                              fallback={<User size={14} />}
                            />
                          ) : (
                            <User size={14} />
                          )}
                        </div>
                        <div className="flex flex-col flex-1 min-w-0">
                          <span className={`text-[13px] font-semibold truncate transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-800'}`}>
                            {getSeniorDisplayName(senior)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 truncate">
                            {senior.osca_id || senior.oscaId || 'Pending ID'} • Brgy. {senior.barangay || 'N/A'}
                          </span>
                        </div>
                        <ArrowRight size={14} className={`shrink-0 transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-300 group-hover:text-systemBlue'}`} />
                      </button>
                    );
                  })}
                </div>
              )}

              {matchedBarangays.length > 0 && (
                <div className="flex flex-col pb-1">
                  <span className="px-4 py-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider bg-slate-50 border-y border-slate-100 sticky top-0 z-10 flex items-center gap-1.5">
                    <MapPin size={11} /> Barangays
                    <span className="ml-auto text-[11px] font-semibold text-slate-500 normal-case">{matchedBarangays.length} match</span>
                  </span>
                  {matchedBarangays.map(b => {
                    const itemId = `barangay-${b}`;
                    const isActive = indexById.get(itemId) === activeResultIndex;
                    return (
                      <button
                        key={b}
                        onClick={() => handleSelectResult({ id: itemId, category: 'barangay', label: `Brgy. ${b}`, sublabel: '', icon: <MapPin size={14} />, iconBg: 'bg-orange-50 text-orange-600', data: b })}
                        className={`flex items-center gap-3 px-4 py-2.5 text-left transition-colors group ${
                          isActive ? 'bg-systemBlue/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isActive ? 'bg-orange-100 text-orange-600' : 'bg-orange-50 text-orange-600'
                        }`}>
                          <MapPin size={14} />
                        </div>
                        <div className="flex flex-col flex-1 min-w-0">
                          <span className={`text-[13px] font-semibold truncate transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-800'}`}>
                            Brgy. {b}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">View members in this barangay</span>
                        </div>
                        <ArrowRight size={14} className={`shrink-0 transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-300 group-hover:text-systemBlue'}`} />
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredActions.length > 0 && (
                <div className="flex flex-col pb-1">
                  <span className="px-4 py-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider bg-slate-50 border-y border-slate-100 sticky top-0 z-10 flex items-center gap-1.5">
                    <Plus size={11} /> Quick Actions
                  </span>
                  {filteredActions.map(action => {
                    const isActive = indexById.get(action.id) === activeResultIndex;
                    return (
                      <button
                        key={action.id}
                        onClick={() => handleSelectResult(action)}
                        className={`flex items-center gap-3 px-4 py-2.5 text-left transition-colors group ${
                          isActive ? 'bg-systemBlue/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg ${action.iconBg} flex items-center justify-center shrink-0`}>
                          {action.icon}
                        </div>
                        <div className="flex flex-col flex-1 min-w-0">
                          <span className={`text-[13px] font-semibold truncate transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-800 group-hover:text-systemBlue'}`}>{action.label}</span>
                          <span className="text-[11px] font-medium text-slate-500 truncate">{action.sublabel}</span>
                        </div>
                        <ArrowRight size={14} className={`shrink-0 transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-300 group-hover:text-systemBlue'}`} />
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredPages.length > 0 && (
                <div className="flex flex-col pb-1">
                  <span className="px-4 py-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider bg-slate-50 border-y border-slate-100 sticky top-0 z-10 flex items-center gap-1.5">
                    <LayoutDashboard size={11} /> Pages
                  </span>
                  {filteredPages.map(page => {
                    const isActive = indexById.get(page.id) === activeResultIndex;
                    return (
                      <button
                        key={page.id}
                        onClick={() => handleSelectResult(page)}
                        className={`flex items-center gap-3 px-4 py-2.5 text-left transition-colors group ${
                          isActive ? 'bg-systemBlue/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg ${page.iconBg} flex items-center justify-center shrink-0`}>
                          {page.icon}
                        </div>
                        <div className="flex flex-col flex-1 min-w-0">
                          <span className={`text-[13px] font-semibold truncate transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-800 group-hover:text-systemBlue'}`}>{page.label}</span>
                          <span className="text-[11px] font-medium text-slate-500 truncate">{page.sublabel}</span>
                        </div>
                        <ArrowRight size={14} className={`shrink-0 transition-colors ${isActive ? 'text-systemBlue' : 'text-slate-300 group-hover:text-systemBlue'}`} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="px-4 py-2 border-t border-slate-100 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-bold text-slate-600 border border-slate-200">↑↓</kbd> Navigate</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-bold text-slate-600 border border-slate-200">↵</kbd> Select</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-bold text-slate-600 border border-slate-200">Esc</kbd> Close</span>
          </div>
        </Popover>
      </div>
    </div>
  );
});

const HeaderSettingsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  currentUser: CurrentUser;
}> = React.memo(({ open, onClose, currentUser }) => {
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [saving, setSaving] = useState(false);

  const handleSettingsSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordForm.currentPassword.trim()) {
      emitToast('Please enter your current password.', 'error');
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      emitToast('New password must be at least 8 characters.', 'error');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      emitToast('New passwords do not match.', 'error');
      return;
    }

    setSaving(true);
    try {
      await authAPI.changePassword(
        passwordForm.currentPassword,
        passwordForm.newPassword,
        passwordForm.confirmPassword
      );
      emitToast('Account password updated successfully.', 'success');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      onClose();
    } catch (error: any) {
      console.error('Failed to update account password:', error);
      const message =
        error?.response?.data?.message ||
        'Unable to update password. Please verify your current password and try again.';
      emitToast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      closeOnBackdrop
      ariaLabel="Preferences"
      backdropClassName="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/45"
      panelClassName="bg-surface rounded-[24px] w-full max-w-lg p-6 md:p-8 shadow-2xl border border-line"
    >
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-systemBlue/10 rounded-2xl flex items-center justify-center">
            <Settings size={24} className="text-systemBlue" strokeWidth={2.5} />
          </div>
          <div>
            <h2 className="text-[20px] font-bold text-slate-900 tracking-tight leading-none mb-1">Preferences</h2>
            <p className="text-[13px] font-medium text-slate-600">Manage your system settings</p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close preferences"
          onClick={onClose}
          className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-500 hover:text-slate-700"
        >
          <X size={20} strokeWidth={2.5} />
        </button>
      </div>

      <div className="space-y-8">
        <div className="space-y-3">
          <h3 className="text-[11px] font-bold text-slate-600 uppercase tracking-wider pl-1">Professional Identity</h3>
          <div className="bg-slate-50/50 rounded-2xl p-5 border border-slate-200/60 space-y-3.5">
            <div className="flex justify-between items-center">
              <span className="text-[13px] font-medium text-slate-600">Legal Name</span>
              <span className="text-[13px] font-bold text-slate-900">{currentUser.name}</span>
            </div>
            <div className="h-[1px] bg-slate-200/60"></div>
            <div className="flex justify-between items-center">
              <span className="text-[13px] font-medium text-slate-600">System Identifier</span>
              <span className="text-[13px] font-bold text-slate-900 lowercase">{currentUser.email}</span>
            </div>
            <div className="h-[1px] bg-slate-200/60"></div>
            <div className="flex justify-between items-center">
              <span className="text-[13px] font-medium text-slate-600">Authorization Tier</span>
              <span className="px-2.5 py-1 bg-slate-100 rounded-md text-[11px] font-bold text-slate-700 uppercase tracking-wider">{currentUser.role}</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-[11px] font-bold text-slate-600 uppercase tracking-wider pl-1">Appearance</h3>
          <div className="bg-slate-50/50 rounded-2xl p-4 border border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-bold text-slate-900">Color Theme</p>
              <p className="text-[11px] font-medium text-slate-500">Syncs automatically across devices</p>
            </div>
            <ThemeToggle variant="segmented" />
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-[11px] font-bold text-slate-600 uppercase tracking-wider pl-1">Security Update</h3>
          <form onSubmit={handleSettingsSave} className="bg-slate-50/50 rounded-2xl p-5 border border-slate-200/60 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="pref-current-password" className="text-[11px] font-bold text-slate-600 uppercase tracking-wider ml-1 block">Current Password</label>
              <input
                id="pref-current-password"
                type="password"
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-systemBlue/20 focus:border-systemBlue transition-[border-color,box-shadow] duration-150 shadow-sm"
                placeholder="Required to authorize changes"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="pref-new-password" className="text-[11px] font-bold text-slate-600 uppercase tracking-wider ml-1 block">New Password</label>
                <input
                  id="pref-new-password"
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-systemBlue/20 focus:border-systemBlue transition-[border-color,box-shadow] duration-150 shadow-sm"
                  placeholder="Security minimum 8"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="pref-confirm-password" className="text-[11px] font-bold text-slate-600 uppercase tracking-wider ml-1 block">Confirm New</label>
                <input
                  id="pref-confirm-password"
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-[13px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-systemBlue/20 focus:border-systemBlue transition-[border-color,box-shadow] duration-150 shadow-sm"
                  placeholder="Match new password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 mt-2 flex items-center justify-center gap-2 bg-systemBlue hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed text-white text-[13px] font-bold rounded-xl transition-colors shadow-[0_2px_10px_rgba(0,122,255,0.2)]"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Saving Changes...
                </>
              ) : (
                <>
                  <Save size={16} strokeWidth={2.5} />
                  Commit Security Changes
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </ModalShell>
  );
});

const Header: React.FC<HeaderProps> = ({ viewTitle, toggleSidebar, currentUser, onLogout, setView, onSelectSenior }) => {
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const closeSettings = useCallback(() => setIsSettingsOpen(false), []);

  const handleQuickAction = (view: ViewType) => {
    setOpenDropdown(null);
    setView?.(view);
  };

  // Fetch real notifications data
  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const newNotifications: NotificationItem[] = [];

        if (currentUser?.role === 'Admin' || currentUser?.role === 'Staff') {
          try {
            const pendingData = await requestsAPI.getPending(1, 1);
            const totalPending = pendingData.total || pendingData.data?.length || 0;
            if (totalPending > 0) {
              newNotifications.push({
                id: 'pending-reqs',
                type: 'approval',
                title: `${totalPending} Pending Approvals`,
                message: 'New senior citizen registrations require your review.',
                time: 'Just now',
                isRead: false
              });
            }
          } catch (e) {
            console.error("Failed to fetch pending requests", e);
          }

          try {
            const logsData = await activityLogsAPI.getAll({ per_page: 3 });
            const logs = logsData.data || [];
            logs.forEach((log: any, index: number) => {
              newNotifications.push({
                id: `log-${log.id || index}`,
                type: (log.action === 'CREATE' || log.action === 'REGISTER') ? 'registration' : 'system',
                title: log.action === 'CREATE' ? 'New Record Added' : 'System Activity',
                message: log.description || `Performed ${log.action} action.`,
                time: new Date(log.created_at || Date.now()).toLocaleDateString(),
                isRead: true
              });
            });
          } catch (e) {
            console.error("Failed to fetch activity logs", e);
          }
        }

        setNotifications(newNotifications);
      } catch (error) {
        console.error('Failed to aggregate notifications', error);
      }
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 120000);
    return () => clearInterval(interval);
  }, [currentUser?.id, currentUser?.role]);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  const markAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
  };

  const title = getHeaderTitle(viewTitle);

  // Only bind outside-click & Escape listeners while a header dropdown is open.
  useEffect(() => {
    if (!openDropdown) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [openDropdown]);

  const toggleDropdown = (name: string) => {
    setOpenDropdown(prev => (prev === name ? null : name));
  };

  const homeView = currentUser.role === 'Senior' ? ViewType.USER_DASHBOARD : ViewType.DASHBOARD;

  const userInitials = getUserInitials(currentUser.name);

  return (
    <div className="px-3.5 sm:px-4 md:px-6 lg:px-8 pt-3 md:pt-3.5 lg:pt-4 pb-1 shrink-0 z-30 md:z-40 no-print">
      <header className="max-w-7xl mx-auto w-full h-[52px] rounded-full border floating-pill-surface flex items-center justify-between gap-2 md:gap-3 px-2 sm:px-2.5 relative no-print">

        {/* Left: Navigation context on one crisp baseline (balanced flex-1 for dead-center search) */}
        <div className="flex items-center gap-2 min-w-0 lg:flex-1">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Toggle navigation menu"
            className="w-9 h-9 flex items-center justify-center hover:bg-slate-100/90 dark:hover:bg-surface-elevated rounded-full transition-colors duration-fast text-muted hover:text-fg md:hidden shrink-0"
          >
            <Menu size={18} />
          </button>

          {/* Mobile page title */}
          <h1 className="md:hidden text-[14px] font-semibold text-fg tracking-tight truncate max-w-[165px] sm:max-w-[240px]">
            {title}
          </h1>

          {/* Desktop single-line breadcrumb + title */}
          <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-1.5 pl-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setView?.(homeView)}
              className="text-[13px] font-medium text-muted hover:text-fg cursor-pointer transition-colors shrink-0"
            >
              Home
            </button>
            <ChevronRight size={13} strokeWidth={2.2} aria-hidden="true" className="text-slate-400 dark:text-slate-600 shrink-0" />
            <h1 className="text-[14px] font-semibold text-fg tracking-tight leading-none truncate">
              {title}
            </h1>
          </nav>
        </div>

        {/* Center: Dead-center universal search pill */}
        <HeaderSearch setView={setView} onSelectSenior={onSelectSenior} userRole={currentUser.role} />

        {/* Right: Actions & Profile */}
        <div className="flex items-center justify-end gap-1 lg:flex-1 shrink-0" ref={menuRef}>
          {/* Quick Actions */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('quick')}
              aria-label="Quick actions"
              aria-expanded={openDropdown === 'quick'}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors duration-fast ${
                openDropdown === 'quick'
                  ? 'bg-systemBlue text-white'
                  : 'bg-systemBlue/10 text-primary hover:bg-systemBlue/15 dark:bg-systemBlue/15 dark:hover:bg-systemBlue/25'
              }`}
            >
              <Plus size={17} strokeWidth={2.4} />
            </button>
            <Popover
              open={openDropdown === 'quick'}
              origin="top right"
              className="absolute right-0 top-full mt-2.5 w-[min(224px,calc(100vw-2rem))] bg-surface border border-line rounded-2xl shadow-xl shadow-slate-900/10 p-1.5 z-50 space-y-0.5"
            >
              <button onClick={() => handleQuickAction(ViewType.ADD_MEMBER)} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors">
                <UserPlus size={15} /> Register Senior
              </button>
              <button onClick={() => handleQuickAction(ViewType.APPROVAL)} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors">
                <FileCheck size={15} /> Approve Applications
              </button>
              <button onClick={() => handleQuickAction(ViewType.FINAL_REPORT)} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors">
                <FileSpreadsheet size={15} /> Generate Report
              </button>
              <button onClick={() => handleQuickAction(ViewType.BATCH_PRINT)} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors">
                <Printer size={15} /> Print Batch IDs
              </button>
              <button onClick={() => handleQuickAction(ViewType.BACKUP)} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors">
                <DatabaseBackup size={15} /> Backup Database
              </button>
            </Popover>
          </div>

          {/* Theme switcher */}
          <ThemeToggle shape="pill" />

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('notifications')}
              aria-label="Notifications"
              aria-expanded={openDropdown === 'notifications'}
              className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-colors duration-fast ${
                openDropdown === 'notifications'
                  ? 'bg-systemBlue/10 text-primary'
                  : 'text-muted hover:bg-slate-100/90 dark:hover:bg-surface-elevated hover:text-fg'
              }`}
            >
              <Bell size={16.5} strokeWidth={2.2} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[15px] h-[15px] bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center rounded-full ring-2 ring-surface px-0.5 leading-none tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <Popover
              open={openDropdown === 'notifications'}
              origin="top right"
              className="absolute right-0 top-full mt-2.5 w-[min(330px,calc(100vw-2rem))] bg-surface border border-line rounded-2xl shadow-xl shadow-slate-900/10 py-1.5 z-50"
            >
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-fg">Notifications</span>
                {unreadCount > 0 && (
                  <button type="button" onClick={markAllAsRead} className="text-[11px] font-semibold text-primary cursor-pointer hover:underline">Mark all read</button>
                )}
              </div>

              <div className="max-h-[300px] overflow-y-auto no-scrollbar flex flex-col">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-muted text-sm motion-state-in">No notifications</div>
                ) : (
                  notifications.map(notification => (
                    <button
                      type="button"
                      key={notification.id}
                      onClick={() => markAsRead(notification.id)}
                      className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors relative ${notification.isRead ? 'opacity-75 hover:bg-slate-50' : 'bg-slate-50/50 hover:bg-slate-50'}`}
                    >
                      {!notification.isRead && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-systemBlue rounded-r-full"></div>}

                      <div className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        notification.type === 'approval' ? 'bg-systemBlue/10 text-systemBlue' :
                        notification.type === 'registration' ? 'bg-emerald-500/10 text-emerald-600' :
                        notification.type === 'alert' ? 'bg-amber-500/10 text-amber-600' :
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {notification.type === 'approval' && <FileCheck size={14} />}
                        {notification.type === 'registration' && <UserPlus size={14} />}
                        {notification.type === 'alert' && <ShieldAlert size={14} />}
                        {notification.type === 'system' && <CheckCircle2 size={14} />}
                      </div>

                      <div className="flex flex-col">
                        <span className={`text-[13px] text-fg ${notification.isRead ? 'font-medium' : 'font-semibold'}`}>{notification.title}</span>
                        <span className="text-[11px] font-medium text-muted mt-0.5">{notification.message}</span>
                        <span className={`text-[11px] mt-1 ${notification.isRead ? 'text-slate-500 font-medium' : 'text-primary font-semibold'}`}>{notification.time}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="px-4 py-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setOpenDropdown(null);
                    if (currentUser.role === 'Admin') {
                      setView?.(ViewType.HISTORY);
                    } else if (currentUser.role === 'Staff') {
                      setView?.(ViewType.APPROVAL);
                    } else {
                      markAllAsRead();
                    }
                  }}
                  className="w-full text-center text-[12px] font-semibold text-muted hover:text-primary transition-colors"
                >
                  View all
                </button>
              </div>
            </Popover>
          </div>

          <span aria-hidden="true" className="h-4 w-px bg-line/80 mx-1 hidden sm:block" />

          {/* Clean Profile Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('profile')}
              aria-expanded={openDropdown === 'profile'}
              className={`h-9 flex items-center gap-2 cursor-pointer p-1 md:pr-2.5 rounded-full transition-colors duration-fast text-left ${
                openDropdown === 'profile'
                  ? 'bg-slate-100/90 dark:bg-surface-elevated'
                  : 'hover:bg-slate-100/80 dark:hover:bg-surface-elevated/80'
              }`}
            >
              <div className="h-7 w-7 rounded-full bg-systemBlue/10 dark:bg-systemBlue/20 border border-systemBlue/20 dark:border-systemBlue/30 flex items-center justify-center overflow-hidden shrink-0">
                {currentUser.idPhoto ? (
                  <ProfilePhoto
                    src={currentUser.idPhoto}
                    name={currentUser.name}
                    fallback={
                      <span aria-hidden="true" className="text-[11px] font-bold tracking-tight text-primary">
                        {userInitials}
                      </span>
                    }
                  />
                ) : (
                  <span aria-hidden="true" className="text-[11px] font-bold tracking-tight text-primary">
                    {userInitials}
                  </span>
                )}
              </div>
              <span className="hidden md:inline text-[13px] font-semibold text-fg leading-none max-w-[136px] truncate">
                {currentUser.name}
              </span>
              <ChevronDown size={13} className={`text-muted transition-transform hidden md:block ${openDropdown === 'profile' ? 'rotate-180' : ''}`} />
            </button>

            <Popover
              open={openDropdown === 'profile'}
              origin="top right"
              className="absolute right-0 top-full mt-2.5 w-[min(248px,calc(100vw-2rem))] bg-surface border border-line rounded-2xl shadow-xl shadow-slate-900/10 p-1.5 z-50"
            >
              <div className="px-3 py-2 border-b border-slate-100 mb-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-fg truncate">{currentUser.name}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-primary bg-systemBlue/10 px-1.5 py-0.5 rounded-full shrink-0">
                    {currentUser.role}
                  </span>
                </div>
                <span className="text-[11px] text-muted block mt-0.5 truncate">
                  {currentUser.email || currentUser.barangay}
                </span>
              </div>

              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpenDropdown(null);
                    if (currentUser.role === 'Senior') {
                      setView?.(ViewType.USER_REVIEW);
                    } else {
                      setIsSettingsOpen(true);
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors"
                >
                  <UserCircle size={15} /> Profile
                </button>
                <button
                  type="button"
                  onClick={() => { setIsSettingsOpen(true); setOpenDropdown(null); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors"
                >
                  <Settings size={15} /> Preferences
                </button>
                {currentUser.role === 'Admin' && (
                  <button
                    type="button"
                    onClick={() => handleQuickAction(ViewType.HISTORY)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100/80 dark:hover:bg-surface-elevated hover:text-systemBlue transition-colors"
                  >
                    <Activity size={15} /> Activity Logs
                  </button>
                )}
              </div>

              <div className="my-1 border-t border-slate-100"></div>

              <button
                type="button"
                onClick={() => { onLogout(); setOpenDropdown(null); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <LogOut size={15} /> Logout
              </button>
            </Popover>
          </div>
        </div>

        {/* Settings Modal (isolated in React.memo) */}
        <HeaderSettingsModal open={isSettingsOpen} onClose={closeSettings} currentUser={currentUser} />
      </header>
    </div>
  );
};

export default React.memo(Header);
