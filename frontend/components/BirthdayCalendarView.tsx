import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Award,
  Cake,
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { CurrentUser } from '../types';
import { useBarangays } from '../hooks/useBarangays';
import { birthdaysAPI } from '../services/api';
import type {
  BirthdayAgeBracket,
  BirthdayDayResponse,
  BirthdayExportPreview,
  BirthdayMonthResponse,
  BirthdaySexFilter,
  BirthdaySortOption,
  BirthdayUpcomingResponse,
} from '../features/birthdays/api/birthdaysApi';
import {
  MONTH_NAMES,
  WEEKDAY_LABELS,
  buildMonthGrid,
  formatFullDate,
  formatMonthDay,
  getDaysInMonth,
  getManilaToday,
  isLeapYear,
  toDateKey,
} from '../features/birthdays/utils/manilaDate';
import {
  BirthdayCelebrant,
  BirthdayCelebrantsPanel,
  formatPersonName,
  getCelebrantDisplayName,
} from '../shared/components/BirthdayCelebrantsSection';
import { SeniorInfoModal } from '../shared/components/SeniorInfoModal';
import { KPICard } from './KPICard';
import Skeleton from './Skeleton';
import TransitionWrapper from './TransitionWrapper';
import { BirthdayCalendarSkeleton } from './skeletons';
import { ModalShell, Popover } from '../motion';

interface BirthdayCalendarViewProps {
  currentUser: CurrentUser;
  notify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
}

const PER_PAGE = 12;

/**
 * 4-tier density scale in semantic system blue with WCAG AA numeral contrast in both themes.
 */
const getDensityStyles = (count: number, maxCount: number): { cell: string; countText: string } => {
  if (count <= 0) {
    return {
      cell: 'bg-surface border-line/80 hover:bg-slate-50 hover:border-slate-300',
      countText: 'text-slate-400',
    };
  }
  const ratio = count / Math.max(1, maxCount);
  if (ratio <= 0.25) {
    return {
      cell: 'bg-systemBlue/[0.08] border-systemBlue/25 hover:bg-systemBlue/[0.14] hover:border-systemBlue/40',
      countText: 'text-blue-700',
    };
  }
  if (ratio <= 0.5) {
    return {
      cell: 'bg-systemBlue/[0.16] border-systemBlue/35 hover:bg-systemBlue/[0.22] hover:border-systemBlue/50',
      countText: 'text-blue-800',
    };
  }
  if (ratio <= 0.75) {
    return {
      cell: 'bg-systemBlue/[0.25] border-systemBlue/45 hover:bg-systemBlue/[0.32] hover:border-systemBlue/60',
      countText: 'text-blue-900',
    };
  }
  return {
    cell: 'bg-systemBlue/[0.36] border-systemBlue/60 hover:bg-systemBlue/[0.44] hover:border-systemBlue/75',
    countText: 'text-blue-950',
  };
};

const formatUpcomingGroupTitle = (daysUntil: number, shortLabel: string): string => {
  if (daysUntil === 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  return shortLabel;
};

const CalendarGridSkeleton: React.FC<{ cellCount?: number }> = ({ cellCount = 35 }) => (
  <div className="grid grid-cols-7 gap-1.5 sm:gap-2" aria-hidden="true">
    {Array.from({ length: cellCount }).map((_, idx) => (
      <div
        key={idx}
        className="min-h-[64px] sm:min-h-[78px] rounded-xl border border-slate-100 bg-slate-50/70 p-2 sm:p-2.5 flex flex-col justify-between"
      >
        <Skeleton.Text className="w-5 h-3.5" />
        <Skeleton.Text className="w-6 h-4 self-end" />
      </div>
    ))}
  </div>
);

const UpcomingListSkeleton: React.FC = () => (
  <div className="divide-y divide-slate-100" aria-hidden="true">
    {Array.from({ length: 2 }).map((_, groupIdx) => (
      <div key={groupIdx}>
        <div className="px-5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
          <Skeleton.Text className="w-16 h-3.5" />
          <Skeleton.Badge className="w-7 h-5" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 4 }).map((__, rowIdx) => (
            <div key={rowIdx} className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="space-y-1.5 flex-1">
                <Skeleton.Text className="w-36 h-4" />
                <Skeleton.Text className="w-24 h-3" />
              </div>
              <Skeleton.Badge className="w-16 h-6" />
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

const OldestCelebrantKpiSkeleton: React.FC = () => (
  <div className="flex flex-col gap-2 w-full" aria-hidden="true">
    <div className="flex justify-between items-start w-full">
      <div className="space-y-1.5 flex-1 min-w-0">
        <Skeleton.Text className="h-3 w-28" />
        <Skeleton.Text className="h-6 w-40" />
      </div>
      <Skeleton.Rect className="h-8 w-8 rounded-xl shrink-0" />
    </div>
    <div className="w-full h-9 mt-0.5 flex items-center">
      <Skeleton.Text className="h-3.5 w-32" />
    </div>
    <div className="flex items-center justify-between w-full pt-2 border-t border-slate-100">
      <Skeleton.Text className="h-3 w-20" />
      <Skeleton.Text className="h-3 w-16" />
    </div>
  </div>
);

const BirthdayCalendarView: React.FC<BirthdayCalendarViewProps> = ({ currentUser, notify }) => {
  const barangays = useBarangays();
  const manilaToday = useMemo(() => getManilaToday(), []);

  // Calendar view state (Asia/Manila)
  const [viewYear, setViewYear] = useState<number>(manilaToday.year);
  const [viewMonth, setViewMonth] = useState<number>(manilaToday.month);
  const [selectedDate, setSelectedDate] = useState<{ year: number; month: number; day: number }>({
    year: manilaToday.year,
    month: manilaToday.month,
    day: manilaToday.day,
  });

  // Global filters (apply consistently to calendar, summary, upcoming, and exports)
  const [selectedBarangay, setSelectedBarangay] = useState<string>('All Barangays');
  const [ageBracket, setAgeBracket] = useState<BirthdayAgeBracket>('all');
  const [sexFilter, setSexFilter] = useState<BirthdaySexFilter>('all');

  // Day-panel search, sort, pagination
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<BirthdaySortOption>('name_asc');
  const [page, setPage] = useState<number>(1);

  // Upcoming panel window & edge-fade scroll indicators
  const [upcomingWindow, setUpcomingWindow] = useState<7 | 30>(7);
  const [upcomingFades, setUpcomingFades] = useState<{ top: boolean; bottom: boolean }>({
    top: false,
    bottom: false,
  });

  // Data states
  const [monthData, setMonthData] = useState<BirthdayMonthResponse | null>(null);
  const [monthLoading, setMonthLoading] = useState<boolean>(true);
  const [monthError, setMonthError] = useState<string | null>(null);

  const [dayData, setDayData] = useState<BirthdayDayResponse | null>(null);
  const [dayLoading, setDayLoading] = useState<boolean>(true);
  const [dayError, setDayError] = useState<string | null>(null);

  const [upcomingData, setUpcomingData] = useState<BirthdayUpcomingResponse | null>(null);
  const [upcomingLoading, setUpcomingLoading] = useState<boolean>(true);
  const [upcomingError, setUpcomingError] = useState<string | null>(null);

  // Inline Senior Info Modal (never redirects to Member Registry)
  const [activeSeniorForInfo, setActiveSeniorForInfo] = useState<BirthdayCelebrant | null>(null);

  // Filter & Export popovers + print state
  const [filterMenuOpen, setFilterMenuOpen] = useState<boolean>(false);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [printSheet, setPrintSheet] = useState<BirthdayExportPreview | null>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Responsive viewport & calendar height synchronization for sticky Upcoming panel
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );
  const [isXlViewport, setIsXlViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1280px)').matches
      : true
  );
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [calendarHeight, setCalendarHeight] = useState<number | null>(null);

  // Refs
  const calendarSectionRef = useRef<HTMLElement>(null);
  const upcomingScrollRef = useRef<HTMLDivElement>(null);
  const dayPanelRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const pendingFocusKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqXl = window.matchMedia('(min-width: 1280px)');
    const onMobileChange = (e: MediaQueryListEvent) => {
      setIsMobileViewport(e.matches);
      if (!e.matches) setMobileSheetOpen(false);
    };
    const onXlChange = (e: MediaQueryListEvent) => setIsXlViewport(e.matches);
    setIsMobileViewport(mqMobile.matches);
    setIsXlViewport(mqXl.matches);
    mqMobile.addEventListener('change', onMobileChange);
    mqXl.addEventListener('change', onXlChange);
    return () => {
      mqMobile.removeEventListener('change', onMobileChange);
      mqXl.removeEventListener('change', onXlChange);
    };
  }, []);

  const isInitialLoading = (!monthData && monthLoading && !monthError) || (!upcomingData && upcomingLoading && !upcomingError);

  // Keep Upcoming panel height aligned to Calendar card height on xl screens
  useEffect(() => {
    if (isInitialLoading) return;
    const el = calendarSectionRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateHeight = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setCalendarHeight(h);
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isInitialLoading, monthLoading, viewMonth, viewYear]);

  // Outside-click + Escape to close Filter and Export popovers
  useEffect(() => {
    if (!exportMenuOpen && !filterMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
      if (filterMenuOpen && filterMenuRef.current && !filterMenuRef.current.contains(target)) {
        setFilterMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExportMenuOpen(false);
        setFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportMenuOpen, filterMenuOpen]);

  // Debounce day search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Trigger browser print dialog once A4 portal mounts
  useEffect(() => {
    if (!printSheet) return;
    const handleAfterPrint = () => setPrintSheet(null);
    window.addEventListener('afterprint', handleAfterPrint);
    const timer = window.setTimeout(() => {
      window.print();
    }, 120);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printSheet]);

  const filterParams = useMemo(
    () => ({
      barangay: selectedBarangay,
      age_bracket: ageBracket,
      sex: sexFilter,
    }),
    [selectedBarangay, ageBracket, sexFilter]
  );

  const fetchMonth = useCallback(async () => {
    setMonthLoading(true);
    setMonthError(null);
    try {
      const data = await birthdaysAPI.getMonth(viewYear, viewMonth, filterParams);
      setMonthData(data);
    } catch (error: any) {
      if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') return;
      console.error('Failed to load birthday month data:', error);
      setMonthError('Unable to load the birthday calendar.');
    } finally {
      setMonthLoading(false);
    }
  }, [viewYear, viewMonth, filterParams]);

  useEffect(() => {
    void fetchMonth();
  }, [fetchMonth]);

  const fetchDay = useCallback(async () => {
    setDayLoading(true);
    setDayError(null);
    try {
      const data = await birthdaysAPI.getDay(
        selectedDate.year,
        selectedDate.month,
        selectedDate.day,
        {
          ...filterParams,
          search: debouncedSearch,
          sort: sortBy,
          page,
          per_page: PER_PAGE,
        }
      );
      setDayData(data);
    } catch (error: any) {
      if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') return;
      console.error('Failed to load day birthday celebrants:', error);
      setDayError('Unable to load birthday celebrants for this date.');
    } finally {
      setDayLoading(false);
    }
  }, [selectedDate.year, selectedDate.month, selectedDate.day, filterParams, debouncedSearch, sortBy, page]);

  useEffect(() => {
    void fetchDay();
  }, [fetchDay]);

  const fetchUpcoming = useCallback(async () => {
    setUpcomingLoading(true);
    setUpcomingError(null);
    try {
      const data = await birthdaysAPI.getUpcoming(upcomingWindow, filterParams);
      setUpcomingData(data);
    } catch (error: any) {
      if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') return;
      console.error('Failed to load upcoming birthdays:', error);
      setUpcomingError('Unable to load upcoming birthdays.');
    } finally {
      setUpcomingLoading(false);
    }
  }, [upcomingWindow, filterParams]);

  useEffect(() => {
    void fetchUpcoming();
  }, [fetchUpcoming]);

  // Update top/bottom scroll fade overlays on the Upcoming panel
  const syncUpcomingFades = useCallback(() => {
    const el = upcomingScrollRef.current;
    if (!el) return;
    const hasTop = el.scrollTop > 4;
    const hasBottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setUpcomingFades((prev) =>
      prev.top === hasTop && prev.bottom === hasBottom ? prev : { top: hasTop, bottom: hasBottom }
    );
  }, []);

  useEffect(() => {
    syncUpcomingFades();
  }, [upcomingData, upcomingLoading, calendarHeight, syncUpcomingFades]);

  useEffect(() => {
    const key = pendingFocusKeyRef.current;
    if (!key) return;
    const el = cellRefs.current[key];
    if (el) {
      el.focus();
      pendingFocusKeyRef.current = null;
    }
  }, [viewYear, viewMonth, monthLoading]);

  const calendarCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const todayKey = monthData?.today || manilaToday.key;
  const selectedKey = toDateKey(selectedDate.year, selectedDate.month, selectedDate.day);
  const isSelectedToday = selectedKey === todayKey;

  const maxDayCount = useMemo(() => {
    if (!monthData?.days) return 1;
    const values = Object.values(monthData.days);
    return values.length > 0 ? Math.max(...values, 1) : 1;
  }, [monthData]);

  // Daily count series across the month (powers KPICard sparklines)
  const dailySeries = useMemo(() => {
    const totalDays = monthData?.daysInMonth || getDaysInMonth(viewYear, viewMonth);
    const series: Array<{ day: number; count: number }> = [];
    for (let d = 1; d <= totalDays; d++) {
      series.push({ day: d, count: monthData?.days?.[String(d)] ?? 0 });
    }
    return series;
  }, [monthData, viewYear, viewMonth]);

  const yearOptions = useMemo(() => {
    const base = manilaToday.year;
    const list: number[] = [];
    for (let y = base - 2; y <= base + 5; y++) {
      list.push(y);
    }
    return list;
  }, [manilaToday.year]);

  const navigateMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
  };

  const scrollToDayPanel = () => {
    window.requestAnimationFrame(() => {
      dayPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const selectCalendarDate = (
    year: number,
    month: number,
    day: number,
    options?: { openSheetOnMobile?: boolean; scrollToList?: boolean }
  ) => {
    const openSheetOnMobile = options?.openSheetOnMobile ?? true;
    const shouldScroll = options?.scrollToList ?? false;
    const clampedDay = Math.max(1, Math.min(getDaysInMonth(year, month), day));

    if (year !== viewYear) setViewYear(year);
    if (month !== viewMonth) setViewMonth(month);
    setSelectedDate({ year, month, day: clampedDay });
    setPage(1);

    if (isMobileViewport) {
      if (openSheetOnMobile) setMobileSheetOpen(true);
    } else if (shouldScroll) {
      scrollToDayPanel();
    }
  };

  const handleGoToday = () => {
    const today = getManilaToday();
    selectCalendarDate(today.year, today.month, today.day, {
      openSheetOnMobile: false,
      scrollToList: false,
    });
  };

  const handleOpenSeniorInfo = useCallback((senior: BirthdayCelebrant) => {
    setActiveSeniorForInfo(senior);
  }, []);

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    cellYear: number,
    cellMonth: number,
    cellDay: number
  ) => {
    let offsetDays: number | null = null;

    if (e.key === 'ArrowRight') offsetDays = 1;
    else if (e.key === 'ArrowLeft') offsetDays = -1;
    else if (e.key === 'ArrowDown') offsetDays = 7;
    else if (e.key === 'ArrowUp') offsetDays = -7;
    else if (e.key === 'Home') {
      const dow = new Date(Date.UTC(cellYear, cellMonth - 1, cellDay)).getUTCDay();
      offsetDays = -dow;
    } else if (e.key === 'End') {
      const dow = new Date(Date.UTC(cellYear, cellMonth - 1, cellDay)).getUTCDay();
      offsetDays = 6 - dow;
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      const prevM = cellMonth === 1 ? 12 : cellMonth - 1;
      const prevY = cellMonth === 1 ? cellYear - 1 : cellYear;
      const nextD = Math.min(cellDay, getDaysInMonth(prevY, prevM));
      pendingFocusKeyRef.current = toDateKey(prevY, prevM, nextD);
      setViewYear(prevY);
      setViewMonth(prevM);
      return;
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      const nextM = cellMonth === 12 ? 1 : cellMonth + 1;
      const nextY = cellMonth === 12 ? cellYear + 1 : cellYear;
      const nextD = Math.min(cellDay, getDaysInMonth(nextY, nextM));
      pendingFocusKeyRef.current = toDateKey(nextY, nextM, nextD);
      setViewYear(nextY);
      setViewMonth(nextM);
      return;
    } else {
      return;
    }

    e.preventDefault();
    const targetUtc = new Date(Date.UTC(cellYear, cellMonth - 1, cellDay + offsetDays));
    const ty = targetUtc.getUTCFullYear();
    const tm = targetUtc.getUTCMonth() + 1;
    const td = targetUtc.getUTCDate();
    const targetKey = toDateKey(ty, tm, td);

    if (ty !== viewYear || tm !== viewMonth) {
      pendingFocusKeyRef.current = targetKey;
      setViewYear(ty);
      setViewMonth(tm);
    } else {
      cellRefs.current[targetKey]?.focus();
    }
  };

  const handleExportExcel = async (scope: 'day' | 'month') => {
    setExportMenuOpen(false);
    const key = `xlsx-${scope}`;
    setExportingKey(key);
    try {
      const targetYear = scope === 'day' ? selectedDate.year : viewYear;
      const targetMonth = scope === 'day' ? selectedDate.month : viewMonth;
      const { blob, filename } = await birthdaysAPI.exportExcel({
        scope,
        year: targetYear,
        month: targetMonth,
        day: scope === 'day' ? selectedDate.day : undefined,
        ...filterParams,
        search: scope === 'day' ? debouncedSearch : undefined,
        sort: sortBy,
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 10000);
      notify(`Exported ${filename}`, 'success');
    } catch (error) {
      console.error('Birthday Excel export failed:', error);
      notify('Export failed. Please try again.', 'error');
    } finally {
      setExportingKey(null);
    }
  };

  const handlePrintPdf = async (scope: 'day' | 'month') => {
    setExportMenuOpen(false);
    const key = `pdf-${scope}`;
    setExportingKey(key);
    try {
      const targetYear = scope === 'day' ? selectedDate.year : viewYear;
      const targetMonth = scope === 'day' ? selectedDate.month : viewMonth;
      const preview = await birthdaysAPI.getExportPreview({
        scope,
        year: targetYear,
        month: targetMonth,
        day: scope === 'day' ? selectedDate.day : undefined,
        ...filterParams,
        search: scope === 'day' ? debouncedSearch : undefined,
        sort: sortBy,
      });
      setPrintSheet(preview);
    } catch (error) {
      console.error('Failed to prepare printable birthday list:', error);
      notify('Unable to prepare print preview.', 'error');
    } finally {
      setExportingKey(null);
    }
  };

  const activeFilterCount =
    (selectedBarangay !== 'All Barangays' ? 1 : 0) +
    (ageBracket !== 'all' ? 1 : 0) +
    (sexFilter !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setSelectedBarangay('All Barangays');
    setAgeBracket('all');
    setSexFilter('all');
    setPage(1);
  };

  const dayPanelTitle = isSelectedToday
    ? "Today's Birthday Celebrants"
    : `Birthday Celebrants – ${formatMonthDay(selectedDate.month, selectedDate.day)}`;

  const showLeapDayBanner =
    selectedDate.month === 2 &&
    selectedDate.day === 28 &&
    !isLeapYear(selectedDate.year) &&
    Boolean(dayData?.seniors?.some((s) => s.isLeapDayObservedOnFeb28));

  const dayPanelToolbar = (
    <div className="space-y-4">
      {showLeapDayBanner && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-systemBlue/[0.08] border border-systemBlue/25 text-[13px] font-medium text-slate-700">
          <CalendarIcon size={15} className="text-systemBlue shrink-0" />
          <span>
            {selectedDate.year} is not a leap year. Seniors born on February 29 are shown on February 28.
          </span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or OSCA number"
            aria-label="Search celebrants on selected date"
            className="w-full h-10 pl-10 pr-9 text-[14px] font-normal bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-systemBlue transition-colors"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              aria-label="Clear day search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="relative shrink-0">
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as BirthdaySortOption);
              setPage(1);
            }}
            aria-label="Sort celebrants"
            className="h-10 appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-3.5 pr-9 text-[13px] font-medium text-slate-700 outline-none cursor-pointer transition-colors"
          >
            <option value="name_asc">Sort: Name (A–Z)</option>
            <option value="name_desc">Sort: Name (Z–A)</option>
            <option value="barangay_asc">Sort: Barangay</option>
            <option value="age_desc">Sort: Age (Oldest)</option>
            <option value="age_asc">Sort: Age (Youngest)</option>
          </select>
          <ChevronDown
            size={15}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
        </div>
      </div>
    </div>
  );

  const dayPagination = dayData?.pagination;
  const showDayPagination = Boolean(dayPagination && dayPagination.lastPage > 1);

  const dayPanelFooterLeft =
    dayData && dayData.filteredCount > 0 ? (
      <span className="text-[13px] font-medium text-slate-500 tabular-nums">
        Showing {dayData.pagination.from}–{dayData.pagination.to} of {dayData.pagination.total} celebrants
      </span>
    ) : null;

  const dayPanelFooterRight =
    showDayPagination && dayPagination ? (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={dayPagination.currentPage <= 1 || dayLoading}
          aria-label="Previous celebrants page"
          className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
        >
          <ChevronLeft size={15} /> Previous
        </button>
        <span className="px-2 text-[13px] font-medium text-slate-600 tabular-nums">
          Page {dayPagination.currentPage} of {dayPagination.lastPage}
        </span>
        <button
          type="button"
          onClick={() => setPage((p) => Math.min(dayPagination.lastPage, p + 1))}
          disabled={dayPagination.currentPage >= dayPagination.lastPage || dayLoading}
          aria-label="Next celebrants page"
          className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
        >
          Next <ChevronRight size={15} />
        </button>
      </div>
    ) : null;

  const renderSelectedDayContent = () => {
    if (dayError) {
      return (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <AlertCircle size={28} className="mx-auto text-slate-400 mb-3" />
          <p className="text-[15px] font-medium text-slate-800 mb-4">{dayError}</p>
          <button
            type="button"
            onClick={() => void fetchDay()}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700"
          >
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      );
    }

    return (
      <BirthdayCelebrantsPanel
        title={dayPanelTitle}
        count={dayData?.filteredCount ?? 0}
        countSuffix={selectedBarangay !== 'All Barangays' ? ` · ${selectedBarangay}` : ''}
        seniors={dayData?.seniors ?? []}
        loading={dayLoading}
        skeletonCount={4}
        isToday={isSelectedToday}
        toolbar={dayPanelToolbar}
        footerLeft={dayPanelFooterLeft}
        footerRight={dayPanelFooterRight}
        onSelectSenior={handleOpenSeniorInfo}
        emptyTitle={
          debouncedSearch
            ? `No matches for "${debouncedSearch}"`
            : isSelectedToday
            ? 'No birthdays today'
            : `No birthdays on ${formatMonthDay(selectedDate.month, selectedDate.day)}`
        }
        emptyDescription={
          debouncedSearch
            ? 'Try searching with a different name or OSCA number.'
            : 'Select another date on the calendar to view celebrants.'
        }
      />
    );
  };

  const summary = monthData?.summary;
  const oldestName = summary?.oldestCelebrant ? formatPersonName(summary.oldestCelebrant.fullName) : null;
  const daysWithBirthdays = summary?.daysWithBirthdays ?? Object.keys(monthData?.days || {}).length;

  return (
    <>
      <TransitionWrapper
        isLoading={isInitialLoading}
        skeleton={<BirthdayCalendarSkeleton />}
        animateContent={false}
      >
        {!isInitialLoading && (
          <div className="space-y-6 pb-16 min-w-0 w-full">
            {/* Utility / Control Bar — mirrors Dashboard (active filters on left, Filters + Export dropdowns on right) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
              <div className="flex flex-wrap items-center gap-2 min-h-[36px]">
                {activeFilterCount > 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-600">
                      <Filter size={13} className="text-systemBlue" />
                      <span>
                        {activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'} active
                      </span>
                    </span>

                    {selectedBarangay !== 'All Barangays' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBarangay('All Barangays');
                          setPage(1);
                        }}
                        aria-label={`Remove barangay filter ${selectedBarangay}`}
                        className="inline-flex items-center gap-1.5 bg-blue-50 text-systemBlue border border-blue-200 hover:bg-blue-100 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors"
                      >
                        <span>Brgy. {selectedBarangay}</span>
                        <X size={13} strokeWidth={2.5} />
                      </button>
                    )}

                    {ageBracket !== 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setAgeBracket('all');
                          setPage(1);
                        }}
                        aria-label={`Remove age filter ${ageBracket}`}
                        className="inline-flex items-center gap-1.5 bg-blue-50 text-systemBlue border border-blue-200 hover:bg-blue-100 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors"
                      >
                        <span>Ages {ageBracket}</span>
                        <X size={13} strokeWidth={2.5} />
                      </button>
                    )}

                    {sexFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSexFilter('all');
                          setPage(1);
                        }}
                        aria-label={`Remove sex filter ${sexFilter}`}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold border transition-colors ${
                          sexFilter === 'Female'
                            ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                            : 'bg-blue-50 text-systemBlue border-blue-200 hover:bg-blue-100'
                        }`}
                      >
                        <span>{sexFilter}</span>
                        <X size={13} strokeWidth={2.5} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="text-[12px] font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 px-1.5 py-1 transition-colors"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <span className="text-[13px] font-medium text-slate-600">
                    Showing all barangays · {MONTH_NAMES[viewMonth - 1]} {viewYear}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 shrink-0">
                {/* Filters Dropdown */}
                <div className="relative" ref={filterMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      setFilterMenuOpen((open) => !open);
                    }}
                    aria-expanded={filterMenuOpen}
                    aria-haspopup="true"
                    className={`h-10 px-4 rounded-xl border text-[13px] font-semibold inline-flex items-center gap-2 transition-colors ${
                      activeFilterCount > 0 || filterMenuOpen
                        ? 'bg-blue-50 border-systemBlue/50 text-systemBlue hover:bg-blue-100/70'
                        : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <Filter size={14} className={activeFilterCount > 0 || filterMenuOpen ? 'text-systemBlue' : 'text-slate-500'} />
                    <span>Filters</span>
                    {activeFilterCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-systemBlue text-white text-[12px] font-semibold tabular-nums">
                        {activeFilterCount}
                      </span>
                    )}
                    <ChevronDown
                      size={14}
                      className={`transition-transform ${
                        activeFilterCount > 0 || filterMenuOpen ? 'text-systemBlue' : 'text-slate-400'
                      } ${filterMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  <Popover
                    open={filterMenuOpen}
                    origin="top right"
                    className="absolute right-0 top-full mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-lg z-50 overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-slate-900">Filter Birthdays</span>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="text-[12px] font-semibold text-systemBlue hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="p-4 space-y-3.5">
                      <div>
                        <label
                          htmlFor="birthday-filter-barangay"
                          className="block text-[12px] font-semibold text-slate-600 mb-1.5"
                        >
                          Barangay
                        </label>
                        <div className="relative">
                          <select
                            id="birthday-filter-barangay"
                            value={selectedBarangay}
                            onChange={(e) => {
                              setSelectedBarangay(e.target.value);
                              setPage(1);
                            }}
                            aria-label="Filter by barangay"
                            className={`w-full h-10 appearance-none rounded-xl border pl-3.5 pr-9 text-[13px] font-medium outline-none cursor-pointer transition-colors ${
                              selectedBarangay !== 'All Barangays'
                                ? 'bg-blue-50/70 border-systemBlue/50 text-slate-900'
                                : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                            }`}
                          >
                            <option value="All Barangays">All Barangays</option>
                            {barangays.map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                          </select>
                          <ChevronDown
                            size={15}
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="birthday-filter-age"
                          className="block text-[12px] font-semibold text-slate-600 mb-1.5"
                        >
                          Age Bracket
                        </label>
                        <div className="relative">
                          <select
                            id="birthday-filter-age"
                            value={ageBracket}
                            onChange={(e) => {
                              setAgeBracket(e.target.value as BirthdayAgeBracket);
                              setPage(1);
                            }}
                            aria-label="Filter by age bracket"
                            className={`w-full h-10 appearance-none rounded-xl border pl-3.5 pr-9 text-[13px] font-medium outline-none cursor-pointer transition-colors ${
                              ageBracket !== 'all'
                                ? 'bg-blue-50/70 border-systemBlue/50 text-slate-900'
                                : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                            }`}
                          >
                            <option value="all">All Ages</option>
                            <option value="60-69">Ages 60–69</option>
                            <option value="70-79">Ages 70–79</option>
                            <option value="80+">Ages 80+</option>
                          </select>
                          <ChevronDown
                            size={15}
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="birthday-filter-sex"
                          className="block text-[12px] font-semibold text-slate-600 mb-1.5"
                        >
                          Sex
                        </label>
                        <div className="relative">
                          <select
                            id="birthday-filter-sex"
                            value={sexFilter}
                            onChange={(e) => {
                              setSexFilter(e.target.value as BirthdaySexFilter);
                              setPage(1);
                            }}
                            aria-label="Filter by sex"
                            className={`w-full h-10 appearance-none rounded-xl border pl-3.5 pr-9 text-[13px] font-medium outline-none cursor-pointer transition-colors ${
                              sexFilter !== 'all'
                                ? 'bg-blue-50/70 border-systemBlue/50 text-slate-900'
                                : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                            }`}
                          >
                            <option value="all">All Sexes</option>
                            <option value="Female">Female</option>
                            <option value="Male">Male</option>
                          </select>
                          <ChevronDown
                            size={15}
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                        </div>
                      </div>
                    </div>
                  </Popover>
                </div>

                {/* Export Dropdown */}
                <div className="relative" ref={exportMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMenuOpen(false);
                      setExportMenuOpen((open) => !open);
                    }}
                    disabled={exportingKey !== null}
                    aria-expanded={exportMenuOpen}
                    className="h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-primary-contrast text-[13px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {exportingKey ? (
                      <Loader2 size={14} className="animate-spin text-white" />
                    ) : (
                      <Download size={14} className="text-white" />
                    )}
                    <span>Export</span>
                    <ChevronDown
                      size={14}
                      className={`text-white/80 transition-transform ${exportMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  <Popover
                    open={exportMenuOpen}
                    origin="top right"
                    className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-lg py-2 z-50"
                  >
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-[12px] font-semibold text-slate-500">
                        Selected day ({formatMonthDay(selectedDate.month, selectedDate.day)})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleExportExcel('day')}
                      disabled={(dayData?.filteredCount ?? 0) === 0}
                      className="w-full px-4 py-2.5 text-left text-[14px] font-medium text-slate-700 hover:bg-blue-50/60 hover:text-systemBlue flex items-center gap-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <FileSpreadsheet size={15} className="text-emerald-600" />
                      <span>Export Day (Excel)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePrintPdf('day')}
                      disabled={(dayData?.filteredCount ?? 0) === 0}
                      className="w-full px-4 py-2.5 text-left text-[14px] font-medium text-slate-700 hover:bg-blue-50/60 hover:text-systemBlue flex items-center gap-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Printer size={15} className="text-systemBlue" />
                      <span>Print Day (PDF)</span>
                    </button>

                    <div className="my-1 border-t border-slate-100" />

                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-[12px] font-semibold text-slate-500">
                        Whole month ({MONTH_NAMES[viewMonth - 1]} {viewYear})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleExportExcel('month')}
                      disabled={(summary?.totalBirthdays ?? 0) === 0}
                      className="w-full px-4 py-2.5 text-left text-[14px] font-medium text-slate-700 hover:bg-blue-50/60 hover:text-systemBlue flex items-center gap-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <FileSpreadsheet size={15} className="text-emerald-600" />
                      <span>Export Month (Excel)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePrintPdf('month')}
                      disabled={(summary?.totalBirthdays ?? 0) === 0}
                      className="w-full px-4 py-2.5 text-left text-[14px] font-medium text-slate-700 hover:bg-blue-50/60 hover:text-systemBlue flex items-center gap-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Printer size={15} className="text-systemBlue" />
                      <span>Print Month (PDF)</span>
                    </button>
                  </Popover>
                </div>
              </div>
            </div>

            {/* Three KPI Cards using the shared Dashboard KPICard language */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <KPICard
                title={`${MONTH_NAMES[viewMonth - 1]} Birthdays`}
                rawValue={summary?.totalBirthdays ?? 0}
                icon={Cake}
                data={dailySeries}
                dataKey="count"
                statusLabel={
                  summary && summary.totalBirthdays > 0
                    ? `Across ${daysWithBirthdays} ${daysWithBirthdays === 1 ? 'Day' : 'Days'}`
                    : 'No Birthdays'
                }
                iconClass="text-systemBlue"
                chartColor="#007aff"
                animationDelay={120}
                loading={monthLoading}
              />

              <KPICard
                title="Busiest Day"
                value={summary?.busiestDay ? summary.busiestDay.label : '—'}
                icon={CalendarDays}
                data={dailySeries}
                dataKey="count"
                statusLabel={
                  summary?.busiestDay
                    ? `${summary.busiestDay.count} ${summary.busiestDay.count === 1 ? 'Birthday' : 'Birthdays'} · Jump to Day`
                    : 'No Birthdays'
                }
                onClick={
                  summary?.busiestDay
                    ? () =>
                        selectCalendarDate(viewYear, viewMonth, summary.busiestDay!.day, {
                          openSheetOnMobile: true,
                          scrollToList: true,
                        })
                    : undefined
                }
                iconClass="text-amber-500"
                chartColor="#f59e0b"
                animationDelay={180}
                loading={monthLoading}
              />

              {/* Oldest Celebrant — matches KPICard frame while preserving 2-line name + modal click */}
              <div className="bg-white border border-slate-200 p-4 flex flex-col gap-2 text-left w-full relative overflow-hidden min-w-0 min-h-[152px] rounded-2xl">
                <TransitionWrapper
                  isLoading={monthLoading}
                  skeleton={<OldestCelebrantKpiSkeleton />}
                  animateContent={false}
                  subtleRise
                >
                  <div className="flex flex-col gap-2 w-full h-full justify-between">
                    <div className="flex justify-between items-start gap-3 w-full">
                      <div className="min-w-0 flex-1">
                        <p className="text-muted text-[12px] font-medium mb-1">
                          Oldest Celebrant
                        </p>
                        {summary?.oldestCelebrant && oldestName ? (
                          <button
                            type="button"
                            title={oldestName}
                            onClick={() =>
                              handleOpenSeniorInfo({
                                id: summary.oldestCelebrant!.id,
                                oscaId: summary.oldestCelebrant!.oscaId,
                                fullName: summary.oldestCelebrant!.fullName,
                                barangay: summary.oldestCelebrant!.barangay,
                                turningAge: summary.oldestCelebrant!.turningAge,
                                isLeapDayObservedOnFeb28: summary.oldestCelebrant!.isLeapDayObservedOnFeb28,
                              })
                            }
                            className="text-left text-[17px] font-bold text-slate-900 hover:text-systemBlue transition-colors leading-snug line-clamp-2 cursor-pointer"
                          >
                            {oldestName}
                          </button>
                        ) : (
                          <p className="text-3xl font-bold text-slate-900 leading-none">—</p>
                        )}
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0">
                        <Award size={17} strokeWidth={2.2} />
                      </div>
                    </div>

                    <div className="h-9 mt-0.5 flex items-center">
                      {summary?.oldestCelebrant && (
                        <p className="text-[12.5px] font-medium text-slate-600 tabular-nums truncate">
                          <span className="font-semibold text-purple-600">
                            Turning {summary.oldestCelebrant.turningAge}
                          </span>
                          {summary.oldestCelebrant.barangay
                            ? ` · Brgy. ${summary.oldestCelebrant.barangay}`
                            : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 w-full pt-2 border-t border-slate-100 mt-auto text-[11px]">
                      <span className="text-slate-500 font-medium tabular-nums">
                        {summary?.oldestCelebrant ? summary.oldestCelebrant.dateLabel : 'No Birthdays'}
                      </span>
                      {summary?.oldestCelebrant && (
                        <button
                          type="button"
                          onClick={() =>
                            selectCalendarDate(viewYear, viewMonth, summary.oldestCelebrant!.day, {
                              openSheetOnMobile: true,
                              scrollToList: true,
                            })
                          }
                          className="font-semibold text-systemBlue hover:underline shrink-0"
                        >
                          Jump to day
                        </button>
                      )}
                    </div>
                  </div>
                </TransitionWrapper>
              </div>
            </div>

            {/* Main Split: Calendar (8 cols) + Sticky Height-Matched Upcoming Panel (4 cols) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Month-Grid Calendar */}
              <section
                ref={calendarSectionRef}
                aria-label="Senior birthday month calendar"
                className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden"
              >
                {/* Calendar Toolbar */}
                <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigateMonth(-1)}
                      aria-label="Previous month"
                      className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 hover:text-systemBlue text-slate-700 grid place-items-center transition-colors"
                    >
                      <ChevronLeft size={17} />
                    </button>

                    <div className="relative">
                      <select
                        value={viewMonth}
                        onChange={(e) => setViewMonth(Number(e.target.value))}
                        aria-label="Select month"
                        className="h-10 appearance-none pl-3.5 pr-9 rounded-xl border border-slate-200 bg-white hover:border-blue-300 text-[15px] font-semibold text-slate-900 outline-none cursor-pointer transition-colors"
                      >
                        {MONTH_NAMES.map((name, idx) => (
                          <option key={name} value={idx + 1}>{name}</option>
                        ))}
                      </select>
                      <ChevronDown
                        size={15}
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                    </div>

                    <div className="relative">
                      <select
                        value={viewYear}
                        onChange={(e) => setViewYear(Number(e.target.value))}
                        aria-label="Select year"
                        className="h-10 appearance-none pl-3.5 pr-9 rounded-xl border border-slate-200 bg-white hover:border-blue-300 text-[15px] font-semibold text-slate-900 outline-none cursor-pointer tabular-nums transition-colors"
                      >
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                      <ChevronDown
                        size={15}
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => navigateMonth(1)}
                      aria-label="Next month"
                      className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 hover:text-systemBlue text-slate-700 grid place-items-center transition-colors"
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleGoToday}
                    className="h-10 px-4 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[13px] font-semibold text-systemBlue transition-colors"
                  >
                    Today
                  </button>
                </div>

                <div className="p-4 sm:p-6">
                  {/* Weekday headers Sun–Sat */}
                  <div className="grid grid-cols-7 gap-2 mb-2" role="row">
                    {WEEKDAY_LABELS.map((dayName) => (
                      <div
                        key={dayName}
                        role="columnheader"
                        className="text-center text-[12px] font-semibold text-slate-500 py-1.5"
                      >
                        {dayName}
                      </div>
                    ))}
                  </div>

                  {monthError ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-12 text-center">
                      <AlertCircle size={28} className="mx-auto text-rose-500 mb-3" />
                      <p className="text-[15px] font-medium text-slate-800 mb-4">{monthError}</p>
                      <button
                        type="button"
                        onClick={() => void fetchMonth()}
                        className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700"
                      >
                        <RefreshCw size={14} /> Try again
                      </button>
                    </div>
                  ) : (
                    <TransitionWrapper
                      isLoading={monthLoading}
                      skeleton={<CalendarGridSkeleton cellCount={calendarCells.length} />}
                      animateContent={false}
                      subtleRise
                    >
                      <div
                        role="grid"
                        aria-label={`${MONTH_NAMES[viewMonth - 1]} ${viewYear} birthday calendar`}
                        className="grid grid-cols-7 gap-1.5 sm:gap-2"
                      >
                        {calendarCells.map((cell) => {
                          const count = cell.inCurrentMonth ? (monthData?.days?.[String(cell.day)] ?? 0) : 0;
                          const isToday = cell.inCurrentMonth && cell.key === todayKey;
                          const isSelected = cell.inCurrentMonth && cell.key === selectedKey;
                          const isLeapObservedCell =
                            cell.inCurrentMonth &&
                            cell.month === 2 &&
                            cell.day === 28 &&
                            !isLeapYear(cell.year) &&
                            (monthData?.leapDayObservedOnFeb28Count ?? 0) > 0;

                          // Adjacent-month cells are faded and non-clickable
                          if (!cell.inCurrentMonth) {
                            return (
                              <div
                                key={cell.key}
                                role="gridcell"
                                aria-disabled="true"
                                className="min-h-[64px] sm:min-h-[78px] rounded-xl border border-transparent bg-slate-50/50 p-2 sm:p-2.5 flex flex-col justify-between select-none"
                              >
                                <span className="text-[13px] font-medium text-slate-300 tabular-nums">
                                  {cell.day}
                                </span>
                              </div>
                            );
                          }

                          const density = getDensityStyles(count, maxDayCount);
                          const dateLabel = formatFullDate(cell.year, cell.month, cell.day);
                          const countPhrase =
                            count === 0
                              ? 'no birthdays'
                              : count === 1
                              ? '1 birthday'
                              : `${count} birthdays`;
                          const ariaLabel = [
                            dateLabel,
                            countPhrase,
                            isToday ? 'Today' : null,
                            isLeapObservedCell ? 'includes Feb 29 birthdays' : null,
                          ]
                            .filter(Boolean)
                            .join(', ');

                          return (
                            <button
                              key={cell.key}
                              ref={(el) => {
                                cellRefs.current[cell.key] = el;
                              }}
                              type="button"
                              role="gridcell"
                              aria-label={ariaLabel}
                              aria-pressed={isSelected}
                              aria-current={isToday ? 'date' : undefined}
                              onClick={() =>
                                selectCalendarDate(cell.year, cell.month, cell.day, {
                                  openSheetOnMobile: true,
                                  scrollToList: false,
                                })
                              }
                              onKeyDown={(e) => handleCellKeyDown(e, cell.year, cell.month, cell.day)}
                              className={`relative min-h-[64px] sm:min-h-[78px] rounded-xl border p-2 sm:p-2.5 flex flex-col justify-between text-left transition-[background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue focus-visible:ring-offset-1 cursor-pointer ${
                                density.cell
                              } ${isSelected ? 'ring-2 ring-systemBlue ring-offset-1 !border-systemBlue' : ''}`}
                            >
                              <div className="flex items-center justify-between gap-1 w-full">
                                {isToday ? (
                                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-systemBlue text-white text-[12px] font-bold tabular-nums leading-none">
                                    {cell.day}
                                  </span>
                                ) : (
                                  <span className="text-[13px] font-semibold text-slate-700 tabular-nums leading-none">
                                    {cell.day}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-end justify-between gap-1 w-full">
                                {isLeapObservedCell ? (
                                  <span
                                    title="Includes Feb 29 birthdays"
                                    className="hidden sm:inline px-1.5 py-0.5 rounded bg-blue-100/90 text-[12px] font-semibold text-systemBlue leading-none"
                                  >
                                    +29
                                  </span>
                                ) : (
                                  <span />
                                )}
                                {count > 0 && (
                                  <span className={`text-[15px] font-bold tabular-nums leading-none ${density.countText}`}>
                                    {count}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </TransitionWrapper>
                  )}
                </div>

                {/* Density Scale Legend + Today Marker */}
                <div className="px-6 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-[12px] font-medium text-slate-600">
                  <div className="flex items-center gap-2">
                    <span>Low</span>
                    <div className="flex items-center gap-1" aria-hidden="true">
                      <span className="w-4 h-4 rounded bg-systemBlue/[0.08] border border-systemBlue/25" />
                      <span className="w-4 h-4 rounded bg-systemBlue/[0.16] border border-systemBlue/35" />
                      <span className="w-4 h-4 rounded bg-systemBlue/[0.25] border border-systemBlue/45" />
                      <span className="w-4 h-4 rounded bg-systemBlue/[0.36] border border-systemBlue/60" />
                    </div>
                    <span>High</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-systemBlue inline-block" aria-hidden="true" />
                    <span>Today</span>
                  </div>
                </div>
              </section>

              {/* Upcoming Birthdays Panel (Sticky, Height-Matched to Calendar, Hidden Scrollbar + Edge Fades) */}
              <aside
                aria-label="Upcoming birthdays"
                style={isXlViewport && calendarHeight ? { height: `${calendarHeight}px` } : undefined}
                className="xl:col-span-4 xl:sticky xl:top-24 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col max-h-[540px] xl:max-h-none"
              >
                {/* Fixed Header */}
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-white">
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-bold text-slate-900 leading-snug truncate">
                      Upcoming Birthdays
                    </h3>
                    <p className="text-[13px] text-slate-500 leading-snug">From today</p>
                  </div>

                  <div
                    className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80 shrink-0"
                    role="group"
                    aria-label="Upcoming timeframe"
                  >
                    {([7, 30] as const).map((days) => (
                      <button
                        key={days}
                        type="button"
                        aria-pressed={upcomingWindow === days}
                        onClick={() => setUpcomingWindow(days)}
                        className={`px-3 py-1 rounded-lg text-[13px] font-semibold tabular-nums transition-colors ${
                          upcomingWindow === days
                            ? 'bg-systemBlue text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {days}d
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scrollable List with Hidden Scrollbar + Subtle Top/Bottom Edge Fades */}
                <div className="relative flex-1 min-h-0">
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-white to-transparent z-10 transition-opacity duration-200 ${
                      upcomingFades.top ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  <div
                    ref={upcomingScrollRef}
                    tabIndex={0}
                    onScroll={syncUpcomingFades}
                    aria-label="Upcoming birthdays list"
                    className="h-full overflow-y-auto no-scrollbar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-systemBlue"
                  >
                    {upcomingError ? (
                      <div className="p-8 text-center">
                        <AlertCircle size={24} className="mx-auto text-rose-500 mb-2" />
                        <p className="text-[14px] font-medium text-slate-700 mb-3">{upcomingError}</p>
                        <button
                          type="button"
                          onClick={() => void fetchUpcoming()}
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <RefreshCw size={13} /> Try again
                        </button>
                      </div>
                    ) : (
                      <TransitionWrapper
                        isLoading={upcomingLoading}
                        skeleton={<UpcomingListSkeleton />}
                        animateContent={false}
                        subtleRise
                      >
                        {!upcomingData || upcomingData.groups.length === 0 ? (
                          <div className="p-10 text-center">
                            <p className="text-[15px] font-medium text-slate-800">No upcoming birthdays</p>
                            <p className="text-[13px] text-slate-500 mt-1">
                              No active seniors have birthdays in the next {upcomingWindow} days.
                            </p>
                          </div>
                        ) : (
                          <div>
                            {upcomingData.groups.map((group) => {
                              const isTodayGroup = group.daysUntil === 0;

                              return (
                                <div key={group.date} className="border-b border-slate-100 last:border-b-0">
                                  <div className="px-5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                                    <span
                                      className={`text-[14px] font-semibold ${
                                        isTodayGroup ? 'text-systemBlue' : 'text-slate-800'
                                      }`}
                                    >
                                      {formatUpcomingGroupTitle(group.daysUntil, group.shortLabel)}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[12px] font-semibold tabular-nums ${
                                        isTodayGroup
                                          ? 'bg-blue-100 text-systemBlue'
                                          : 'bg-slate-200/80 text-slate-700'
                                      }`}
                                    >
                                      {group.count}
                                    </span>
                                  </div>

                                  <div className="divide-y divide-slate-100">
                                    {group.seniors.slice(0, 4).map((senior) => {
                                      const displayName = getCelebrantDisplayName(senior);
                                      const age = senior.turningAge ?? senior.age;
                                      return (
                                        <button
                                          key={senior.id}
                                          type="button"
                                          onClick={() =>
                                            selectCalendarDate(group.year, group.month, group.day, {
                                              openSheetOnMobile: true,
                                              scrollToList: true,
                                            })
                                          }
                                          className="w-full min-h-[56px] px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-blue-50/40 transition-colors cursor-pointer"
                                        >
                                          <div className="min-w-0 flex-1">
                                            <p
                                              title={displayName}
                                              className="text-[15px] font-medium text-slate-900 leading-snug truncate"
                                            >
                                              {displayName}
                                            </p>
                                            <p className="text-[13px] text-slate-500 leading-snug truncate mt-0.5">
                                              Brgy. {senior.barangay || 'N/A'}
                                            </p>
                                          </div>
                                          <span
                                            className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold tabular-nums whitespace-nowrap shrink-0 border ${
                                              group.isToday
                                                ? 'bg-amber-50 border-amber-200/80 text-amber-800'
                                                : 'bg-blue-50 border-blue-200/70 text-blue-700'
                                            }`}
                                          >
                                            {group.isToday ? `${age} yrs` : `Turning ${age}`}
                                          </span>
                                        </button>
                                      );
                                    })}

                                    {group.count > 4 && (
                                      <div className="px-5 py-3">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            selectCalendarDate(group.year, group.month, group.day, {
                                              openSheetOnMobile: true,
                                              scrollToList: true,
                                            })
                                          }
                                          className="text-[13px] font-semibold text-systemBlue hover:underline"
                                        >
                                          View all {group.count} celebrants
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </TransitionWrapper>
                    )}
                  </div>

                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent z-10 transition-opacity duration-200 ${
                      upcomingFades.bottom ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </div>
              </aside>
            </div>

            {/* Mobile trigger button */}
            {isMobileViewport && (
              <div className="md:hidden">
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(true)}
                  className="w-full py-3.5 px-5 rounded-2xl bg-systemBlue text-white font-medium text-[15px] flex items-center justify-between"
                >
                  <span>{dayPanelTitle}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ffffff]/20 text-[13px] font-semibold tabular-nums">
                    {dayLoading ? '…' : (dayData?.filteredCount ?? 0)}
                  </span>
                </button>
              </div>
            )}

            {/* Desktop & Tablet Selected Day Celebrants List */}
            {!isMobileViewport && (
              <div ref={dayPanelRef} id="birthday-day-panel" className="scroll-mt-24">
                {renderSelectedDayContent()}
              </div>
            )}
          </div>
        )}
      </TransitionWrapper>

      {/* Mobile Bottom Sheet */}
      <ModalShell
        open={isMobileViewport && mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        closeOnBackdrop
        ariaLabel={dayPanelTitle}
        backdropClassName="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/45 md:hidden"
        panelClassName="bg-white rounded-t-[24px] w-full max-h-[86vh] flex flex-col shadow-xl overflow-hidden"
      >
        <div className="pt-3 pb-2.5 px-5 border-b border-slate-100 flex flex-col items-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 mb-2.5" aria-hidden="true" />
          <div className="w-full flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-slate-800">
              {formatFullDate(selectedDate.year, selectedDate.month, selectedDate.day)}
            </span>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              aria-label="Close day celebrants sheet"
              className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto flex-1 p-4 bg-slate-50/40">
          {renderSelectedDayContent()}
        </div>
      </ModalShell>

      {/* Inline Senior Profile Modal (no redirect to Member Registry) */}
      <SeniorInfoModal
        senior={activeSeniorForInfo}
        onClose={() => setActiveSeniorForInfo(null)}
      />

      {/* Print / PDF A4 Sheet Portal — exact existing ReportView/Masterlist header & 9-column table */}
      {printSheet &&
        createPortal(
          <div className="hidden print:block report-a4-sheet w-full">
            <style>{`
              @page birthday-report-a4 {
                size: A4;
                margin: 0.35in 0.3in 0.55in 0.3in;
                @bottom-left {
                  content: 'Generated by ${String(printSheet.generatedBy || currentUser.name || 'Administrator').replace(/'/g, '')} · ${String(printSheet.generatedAt || '').replace(/'/g, '')} (Asia/Manila)';
                  font-size: 9px;
                  color: #475569;
                  font-weight: 500;
                }
                @bottom-right {
                  content: 'Page ' counter(page) ' of ' counter(pages);
                  font-size: 9px;
                  color: #475569;
                  font-weight: 600;
                }
              }
              .report-a4-sheet { page: birthday-report-a4; }
            `}</style>

            {/* Official Header matching MasterlistSheet & ReportView */}
            <div className="px-4 pt-2 pb-4 border-b-2 border-[#1e3a8a]">
              <div className="flex items-center justify-between gap-4">
                <img
                  src="img/pjn_logo.png"
                  alt="Municipality of Pagsanjan Seal"
                  className="w-16 h-16 object-contain shrink-0"
                />
                <div className="text-center flex-1">
                  <p className="text-[11px] font-medium text-slate-700">
                    Republic of the Philippines
                  </p>
                  <p className="text-[11px] font-medium text-slate-700">
                    Municipality of Pagsanjan, Province of Laguna
                  </p>
                  <p className="text-[12px] font-bold text-[#0b2a5b] mt-0.5">
                    Office of Senior Citizens Affairs (OSCA)
                  </p>
                  <h2 className="text-[18px] font-bold uppercase tracking-tight text-[#0b2a5b] mt-2">
                    {printSheet.title}
                  </h2>
                  <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                    {printSheet.filterSummary} · Total: {printSheet.total} {printSheet.total === 1 ? 'member' : 'members'}
                  </p>
                </div>
                <img
                  src="img/osca_logo.png"
                  alt="OSCA Logo"
                  className="w-16 h-16 object-contain shrink-0"
                />
              </div>
            </div>

            {/* Report table matching ReportView.tsx + Signature column */}
            <div className="mt-4">
              <table className="w-full text-left border-collapse">
                <thead className="print:table-header-group">
                  <tr className="bg-[#1e3a8a] text-[10px] font-bold tracking-wider text-white uppercase">
                    <th className="px-2 py-2.5 text-right w-8 border border-[#1e3a8a]">#</th>
                    <th className="px-2.5 py-2.5 text-left border border-[#1e3a8a]">Full Name</th>
                    <th className="px-2.5 py-2.5 text-left w-[18%] border border-[#1e3a8a]">Address</th>
                    <th className="px-2 py-2.5 text-center border border-[#1e3a8a]">Sex</th>
                    <th className="px-2 py-2.5 text-center border border-[#1e3a8a]">Birthday</th>
                    <th className="px-2 py-2.5 text-right border border-[#1e3a8a]">Age</th>
                    <th className="px-2 py-2.5 text-center border border-[#1e3a8a]">OSCA ID</th>
                    <th className="px-2 py-2.5 text-center border border-[#1e3a8a]">RRN No</th>
                    <th className="px-2 py-2.5 text-center border border-[#1e3a8a]">Pension</th>
                    <th className="px-2.5 py-2.5 text-center w-[15%] border border-[#1e3a8a]">Signature</th>
                  </tr>
                </thead>
                <tbody>
                  {printSheet.records.length > 0 ? (
                    printSheet.records.map((item, idx) => {
                      const rowNo = idx + 1;
                      const zebra = rowNo % 2 === 0 ? 'bg-slate-50' : 'bg-white';
                      return (
                        <tr key={`print-bday-${item.id}`} className={`${zebra} break-inside-avoid`}>
                          <td className="px-2 py-2.5 text-right text-[10px] font-medium text-slate-700 tabular-nums border border-slate-200">
                            {rowNo}
                          </td>
                          <td className="px-2.5 py-2.5 border border-slate-200">
                            <p className="text-[10px] font-semibold text-slate-900 leading-snug break-words">
                              {formatPersonName(item.fullName)}
                            </p>
                            <p className="text-[9px] font-normal text-slate-500">
                              {item.barangay || '—'}
                            </p>
                          </td>
                          <td className="px-2.5 py-2.5 text-[10px] text-slate-700 leading-snug break-words border border-slate-200">
                            {item.maskedAddress || '—'}
                          </td>
                          <td className="px-2 py-2.5 text-center text-[10px] text-slate-700 border border-slate-200">
                            {item.sex || '—'}
                          </td>
                          <td className="px-2 py-2.5 text-center text-[10px] text-slate-700 tabular-nums whitespace-nowrap border border-slate-200">
                            {item.dateOfBirthFormatted || item.dateOfBirth || '—'}
                          </td>
                          <td className="px-2 py-2.5 text-right text-[10px] font-semibold text-slate-900 tabular-nums border border-slate-200">
                            {item.turningAge ?? '—'}
                          </td>
                          <td className="px-2 py-2.5 text-center text-[10px] font-mono text-slate-700 tabular-nums whitespace-nowrap border border-slate-200">
                            {item.oscaId || '—'}
                          </td>
                          <td className="px-2 py-2.5 text-center text-[10px] font-mono text-slate-600 tabular-nums whitespace-nowrap border border-slate-200">
                            {item.maskedRrn || '—'}
                          </td>
                          <td className="px-2 py-2.5 text-center text-[10px] font-medium text-slate-700 border border-slate-200">
                            {item.pensionStatus || 'None'}
                          </td>
                          <td className="px-2.5 py-2.5 border border-slate-200" aria-label="Signature space" />
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-[11px] font-medium text-slate-500 border border-slate-200">
                        No birthday records found for this selection.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="mt-6 flex items-end justify-between text-[10px] font-medium text-slate-600 break-inside-avoid">
                <div>
                  <p className="font-semibold text-slate-900">
                    Total: {printSheet.total} {printSheet.total === 1 ? 'member' : 'members'}
                  </p>
                  <p className="mt-0.5">
                    Generated by {printSheet.generatedBy || currentUser.name} · {printSheet.generatedAt} (Asia/Manila)
                  </p>
                </div>
                <div className="text-right">
                  <div className="border-t border-slate-900 w-48 ml-auto mb-1" />
                  <p>Authorized Signature</p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default BirthdayCalendarView;
