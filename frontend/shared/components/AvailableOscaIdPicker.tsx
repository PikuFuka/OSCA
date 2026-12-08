import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  IdCard,
  RotateCcw,
  Search,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import { seniorsAPI } from '../../services/api';

export interface AvailableOscaIdItem {
  id: number;
  oscaId: string;
  reason: 'Deleted' | 'Deceased' | string;
  pastHolder: string;
  vacatedAt: string;
}

interface PreparedVacancyItem extends AvailableOscaIdItem {
  searchText: string;
  formattedDate: string;
  normalizedOscaId: string;
  isDeleted: boolean;
}

export interface AvailableOscaIdPickerProps {
  /** Whether the parent modal/section is currently visible (triggers fresh load). */
  open: boolean;
  /** Currently entered or selected OSCA ID value. */
  value: string;
  /** Called when the user selects a vacant ID from the pool. */
  onSelect: (oscaId: string, item: AvailableOscaIdItem) => void;
  /** Start collapsed behind a toggle button (ideal for Edit Member modal). */
  collapsible?: boolean;
  /** Accent theme matching the enclosing panel ('emerald' in approvals, 'blue' in registry). */
  accent?: 'emerald' | 'blue';
}

const INITIAL_VISIBLE_ROWS = 24;
const LOAD_MORE_STEP = 24;

const formatShortDate = (value: string): string => {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).toLocaleDateString(
    'en-US',
    { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
  );
};

/**
 * Deterministic FIFO reuse priority:
 * 1. Deleted records first (immediate safe reuse), oldest vacated first
 * 2. Deceased records next, oldest vacated first (natural grace buffer)
 * 3. Numeric/lexicographic OSCA ID tie-breaker
 */
export const sortVacanciesForReuse = (items: AvailableOscaIdItem[]): AvailableOscaIdItem[] =>
  [...items].sort((a, b) => {
    const aDeleted = a.reason.toLowerCase() === 'deleted' ? 0 : 1;
    const bDeleted = b.reason.toLowerCase() === 'deleted' ? 0 : 1;
    if (aDeleted !== bDeleted) return aDeleted - bDeleted;

    const aDate = a.vacatedAt || '9999-12-31';
    const bDate = b.vacatedAt || '9999-12-31';
    if (aDate !== bDate) return aDate.localeCompare(bDate);

    return a.oscaId.localeCompare(b.oscaId, undefined, { numeric: true });
  });

const prepareVacancies = (items: AvailableOscaIdItem[]): PreparedVacancyItem[] =>
  sortVacanciesForReuse(items).map((item) => ({
    ...item,
    normalizedOscaId: item.oscaId.trim().toLowerCase(),
    isDeleted: item.reason.toLowerCase() === 'deleted',
    formattedDate: formatShortDate(item.vacatedAt),
    searchText: `${item.oscaId} ${item.pastHolder} ${item.reason}`.toLowerCase(),
  }));

interface VacancyRowProps {
  item: PreparedVacancyItem;
  isSelected: boolean;
  isRecommended: boolean;
  isEmerald: boolean;
  onSelect: (oscaId: string, item: AvailableOscaIdItem) => void;
}

const VacancyRow: React.FC<VacancyRowProps> = React.memo(
  ({ item, isSelected, isRecommended, isEmerald, onSelect }) => (
    <button
      type="button"
      onClick={() => onSelect(item.oscaId, item)}
      className={`w-full px-3.5 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
        isSelected
          ? isEmerald
            ? 'bg-emerald-50/90'
            : 'bg-blue-50/90'
          : 'hover:bg-slate-50'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[16px] font-bold text-slate-950 tabular-nums tracking-wide">
            {item.oscaId}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-semibold ${
              item.isDeleted
                ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                : 'bg-amber-50 text-amber-800 border border-amber-200/70'
            }`}
          >
            {item.isDeleted ? (
              <Trash2 size={12} aria-hidden="true" />
            ) : (
              <UserX size={12} aria-hidden="true" />
            )}
            <span>{item.reason}</span>
          </span>
          {isRecommended && (
            <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[12px] font-semibold text-emerald-700">
              Recommended
            </span>
          )}
        </div>
        <p className="mt-1 text-[14px] text-slate-600 truncate">
          {item.pastHolder ? `Formerly ${item.pastHolder}` : 'Released ID'}
        </p>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {item.formattedDate && (
          <span className="text-[13.5px] font-medium text-slate-600 tabular-nums">
            {item.formattedDate}
          </span>
        )}
        <span
          className={`h-6 w-6 rounded-full grid place-items-center transition-colors ${
            isSelected
              ? isEmerald
                ? 'bg-emerald-600 text-white'
                : 'bg-systemBlue text-white'
              : 'border border-slate-300 text-transparent'
          }`}
        >
          <Check size={14} strokeWidth={3} aria-hidden="true" />
        </span>
      </div>
    </button>
  )
);

export const AvailableOscaIdPicker: React.FC<AvailableOscaIdPickerProps> = ({
  open,
  value,
  onSelect,
  collapsible = false,
  accent = 'emerald',
}) => {
  const [vacancies, setVacancies] = useState<PreparedVacancyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(!collapsible);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ROWS);

  const shouldFetch = open && (!collapsible || expanded);

  useEffect(() => {
    if (!open) {
      setSearch('');
      setVacancies([]);
      setLoadFailed(false);
      setVisibleCount(INITIAL_VISIBLE_ROWS);
      if (collapsible) setExpanded(false);
      return;
    }

    if (!shouldFetch) return;
    if (typeof seniorsAPI?.getAvailableOscaIds !== 'function') return;

    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    setVisibleCount(INITIAL_VISIBLE_ROWS);

    seniorsAPI
      .getAvailableOscaIds(undefined, { sort: 'reuse' })
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setVacancies(prepareVacancies(rows));
      })
      .catch(() => {
        if (cancelled) return;
        setVacancies([]);
        setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, collapsible, shouldFetch]);

  // Reset rendered batch window whenever the filter changes.
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_ROWS);
  }, [search]);

  const normalizedValue = value.trim().toLowerCase();
  const recommended = vacancies[0] ?? null;

  const matchedVacancy = useMemo(() => {
    if (!normalizedValue) return null;
    return vacancies.find((v) => v.normalizedOscaId === normalizedValue) ?? null;
  }, [vacancies, normalizedValue]);

  const filteredVacancies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vacancies;
    return vacancies.filter((item) => item.searchText.includes(q));
  }, [vacancies, search]);

  const visibleVacancies = useMemo(
    () => filteredVacancies.slice(0, visibleCount),
    [filteredVacancies, visibleCount]
  );

  const handleListScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (
        visibleCount < filteredVacancies.length &&
        el.scrollTop + el.clientHeight >= el.scrollHeight - 120
      ) {
        setVisibleCount((prev) => Math.min(filteredVacancies.length, prev + LOAD_MORE_STEP));
      }
    },
    [visibleCount, filteredVacancies.length]
  );

  const isEmerald = accent === 'emerald';

  const handlePickRecommended = useCallback(() => {
    if (!recommended) return;
    onSelect(recommended.oscaId, recommended);
  }, [recommended, onSelect]);

  return (
    <div className="mt-3.5 space-y-3">
      {/* Live reuse confirmation banner when entered/picked ID comes from the vacancy pool */}
      {matchedVacancy && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium border ${
            isEmerald
              ? 'bg-white border-emerald-200 text-emerald-900'
              : 'bg-blue-50/70 border-blue-200 text-blue-900'
          }`}
        >
          <RotateCcw
            size={15}
            className={`shrink-0 mt-0.5 ${isEmerald ? 'text-emerald-600' : 'text-systemBlue'}`}
            aria-hidden="true"
          />
          <p className="leading-snug">
            Reusing <span className="font-bold">{matchedVacancy.reason}</span> ID{' '}
            <span className="font-bold tabular-nums">{matchedVacancy.oscaId}</span>
            {matchedVacancy.pastHolder ? ` · Formerly ${matchedVacancy.pastHolder}` : ''}
            {matchedVacancy.formattedDate ? ` (${matchedVacancy.formattedDate})` : ''}.
            It will be removed from Available IDs upon saving.
          </p>
        </div>
      )}

      {/* Header bar: count + 1-click Pick oldest available (+ toggle if collapsible) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {collapsible ? (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-systemBlue hover:text-blue-700 transition-colors"
            >
              <IdCard size={16} aria-hidden="true" />
              <span>
                Reuse Available ID{!loading && vacancies.length > 0 ? ` (${vacancies.length})` : ''}
              </span>
              {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <IdCard
                size={16}
                className={isEmerald ? 'text-emerald-700' : 'text-systemBlue'}
                aria-hidden="true"
              />
              <span className="text-[14px] font-bold text-slate-800">
                Available IDs
              </span>
              {!loading && (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-bold tabular-nums ${
                    isEmerald
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                      : 'bg-blue-50 text-blue-700 border border-blue-200/70'
                  }`}
                >
                  {vacancies.length}
                </span>
              )}
            </div>
          )}
        </div>

        {recommended && !loading && (
          <button
            type="button"
            onClick={handlePickRecommended}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold border transition-colors bg-white border-slate-200 text-slate-700 shadow-2xs ${
              isEmerald
                ? 'hover:bg-emerald-600 hover:text-white hover:border-emerald-600'
                : 'hover:bg-systemBlue hover:text-white hover:border-systemBlue'
            }`}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Pick oldest available</span>
          </button>
        )}
      </div>

      {/* Quick-pick list */}
      {expanded && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
          {loading ? (
            <div className="p-3.5 space-y-2.5" aria-label="Loading available IDs">
              <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          ) : loadFailed ? (
            <p className="px-4 py-3.5 text-[13.5px] text-slate-600 text-center">
              Could not load available IDs. You can still type an OSCA ID manually above.
            </p>
          ) : vacancies.length === 0 ? (
            <p className="px-4 py-3.5 text-[13.5px] text-slate-600 text-center">
              No released IDs in the vacancy pool &mdash; enter a new OSCA ID above.
            </p>
          ) : (
            <>
              {vacancies.length > 4 && (
                <div className="relative border-b border-slate-100 px-3 py-2.5 bg-slate-50/70">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter available IDs or past holder..."
                    aria-label="Filter available OSCA IDs"
                    className="w-full h-10 pl-8 pr-8 rounded-lg border border-slate-200 bg-white text-[14px] font-medium text-slate-800 placeholder:text-slate-500 focus:border-systemBlue outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear available ID filter"
                      className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              )}

              <div
                onScroll={handleListScroll}
                style={{ contain: 'content' }}
                className="max-h-[196px] overflow-y-auto no-scrollbar overscroll-contain divide-y divide-slate-100"
              >
                {filteredVacancies.length === 0 ? (
                  <p className="px-4 py-5 text-[13.5px] text-slate-600 text-center">
                    No matching available IDs for &ldquo;{search}&rdquo;.
                  </p>
                ) : (
                  visibleVacancies.map((item) => (
                    <VacancyRow
                      key={item.id}
                      item={item}
                      isSelected={normalizedValue === item.normalizedOscaId}
                      isRecommended={recommended?.id === item.id}
                      isEmerald={isEmerald}
                      onSelect={onSelect}
                    />
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default AvailableOscaIdPicker;
