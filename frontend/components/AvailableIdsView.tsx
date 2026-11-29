import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Copy,
  IdCard,
  Search,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import { seniorsAPI } from '../services/api';
import TransitionWrapper from './TransitionWrapper';
import Skeleton from './Skeleton';
import { KPICard } from './KPICard';
import { TableAvatar, EmptyTableRow, TableHeadCell, TablePagination, scrollMainToTop } from './Table';

interface AvailableIdVacancy {
  id: number;
  oscaId: string;
  reason: 'Deceased' | 'Deleted' | string;
  pastHolder: string;
  vacatedAt: string;
}

interface AvailableIdsViewProps {
  notify: (message: string, type: 'success' | 'error' | 'warning' | 'info') => void;
}

type VacancyFilter = 'all' | 'deleted' | 'deceased';

const PER_PAGE = 15;

const formatVacancyDate = (value: string) => {
  if (!value) return '-';
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;

  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
    .toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
};

const reasonKey = (reason: string) => reason.toLowerCase();

const AvailableIdsSkeleton = () => (
  <div className="flex flex-col min-h-[520px]">
    <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-3">
        <Skeleton.Rect className="h-10 w-10 rounded-xl" />
        <div className="space-y-2 min-w-0">
          <Skeleton.Text className="h-3.5 w-32" />
          <Skeleton.Text className="h-3 w-56" />
        </div>
      </div>
      <Skeleton.Input className="w-full md:w-[340px]" />
    </div>

    <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/40 px-4 py-3 sm:px-6">
      <div className="flex items-center gap-1.5">
        <Skeleton.Badge className="h-8 w-20 rounded-lg" />
        <Skeleton.Badge className="h-8 w-24 rounded-lg" />
        <Skeleton.Badge className="h-8 w-28 rounded-lg" />
      </div>
      <Skeleton.Text className="hidden h-3 w-24 sm:block" />
    </div>

    <div className="overflow-x-auto no-scrollbar flex-1">
      <table className="w-full min-w-[720px] text-left">
        <thead className="bg-slate-50/70">
          <tr className="text-[10px] font-bold tracking-widest text-slate-400 uppercase border-b border-slate-100">
            <th className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5"><Skeleton.Text className="w-16 h-3" /></th>
            <th className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5"><Skeleton.Text className="w-28 h-3" /></th>
            <th className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5"><Skeleton.Text className="w-24 h-3" /></th>
            <th className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5"><Skeleton.Text className="w-28 h-3" /></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {[...Array(8)].map((_, index) => (
            <tr key={index}>
              <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <Skeleton.Rect className="w-16 h-7 rounded-lg" />
                  <Skeleton.Rect className="w-7 h-7 rounded-md" />
                </div>
              </td>
              <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                <Skeleton.Badge className="h-7 w-28 rounded-lg" />
              </td>
              <td className="px-4 sm:px-6 py-4">
                <div className="flex items-center gap-3">
                  <Skeleton.Circle className="w-9 h-9" />
                  <Skeleton.Text className="w-40 h-4" />
                </div>
              </td>
              <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                <Skeleton.Text className="w-24 h-4" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/30 px-6 py-4">
      <Skeleton.Text className="h-3 w-24" />
      <div className="flex items-center gap-1.5">
        <Skeleton.Rect className="h-8 w-8 rounded-lg" />
        <Skeleton.Rect className="h-8 w-8 rounded-lg" />
        <Skeleton.Rect className="h-8 w-8 rounded-lg" />
      </div>
    </div>
  </div>
);

const AvailableIdsView: React.FC<AvailableIdsViewProps> = ({ notify }) => {
  const [vacancies, setVacancies] = useState<AvailableIdVacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<VacancyFilter>('all');

  useEffect(() => {
    let cancelled = false;

    const fetchVacancies = async () => {
      setLoading(true);
      try {
        const response = await seniorsAPI.getAvailableOscaIds();
        if (!cancelled) {
          setVacancies(Array.isArray(response?.data) ? response.data : []);
        }
      } catch {
        if (!cancelled) {
          setVacancies([]);
          notify('Failed to fetch available OSCA IDs.', 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchVacancies();

    return () => {
      cancelled = true;
    };
  }, [notify]);

  useEffect(() => {
    scrollMainToTop();
  }, [page]);

  const summary = useMemo(() => {
    let deleted = 0;
    let deceased = 0;
    const monthly = new Map<
      string,
      { month: string; total: number; deleted: number; deceased: number }
    >();

    for (const vacancy of vacancies) {
      const reason = reasonKey(vacancy.reason);
      if (reason === 'deleted') deleted += 1;
      else if (reason === 'deceased') deceased += 1;

      const [year, month] = String(vacancy.vacatedAt ?? '').split('-');
      if (!year || !month) continue;

      const key = `${year}-${month}`;
      const entry = monthly.get(key) ?? {
        month: new Date(Date.UTC(Number(year), Number(month) - 1, 1)).toLocaleDateString(
          'en-US',
          { month: 'short', timeZone: 'UTC' }
        ),
        total: 0,
        deleted: 0,
        deceased: 0,
      };

      entry.total += 1;
      if (reason === 'deleted') entry.deleted += 1;
      else if (reason === 'deceased') entry.deceased += 1;
      monthly.set(key, entry);
    }

    const total = vacancies.length;
    const percent = (count: number) =>
      total > 0 ? Math.round((count / total) * 100) : 0;

    return {
      total,
      deleted,
      deceased,
      deletedPercent: percent(deleted),
      deceasedPercent: percent(deceased),
      monthly: [...monthly.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .slice(-6)
        .map(([, entry]) => entry),
    };
  }, [vacancies]);

  const filteredVacancies = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return vacancies.filter((vacancy) => {
      const reason = reasonKey(vacancy.reason);
      if (filter === 'deleted' && reason !== 'deleted') return false;
      if (filter === 'deceased' && reason !== 'deceased') return false;
      if (!query) return true;

      return [vacancy.oscaId, vacancy.reason, vacancy.pastHolder]
        .some((value) => String(value ?? '').toLowerCase().includes(query));
    });
  }, [vacancies, searchTerm, filter]);

  const filterOptions = useMemo(
    () => [
      { key: 'all' as const, label: 'All IDs', count: summary.total },
      { key: 'deleted' as const, label: 'Deleted IDs', count: summary.deleted },
      { key: 'deceased' as const, label: 'Deceased IDs', count: summary.deceased },
    ],
    [summary.total, summary.deleted, summary.deceased]
  );

  const hasActiveFilters = filter !== 'all' || searchTerm.trim() !== '';
  const totalPages = Math.max(1, Math.ceil(filteredVacancies.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const visibleVacancies = filteredVacancies.slice(
    (safePage - 1) * PER_PAGE,
    safePage * PER_PAGE
  );

  const copyOscaId = async (oscaId: string) => {
    try {
      await navigator.clipboard.writeText(oscaId);
      notify(`OSCA ID ${oscaId} copied to clipboard.`, 'success');
    } catch {
      notify('Could not copy the OSCA ID.', 'error');
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 overflow-hidden stagger-sequence">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 stagger-sequence">
        <KPICard
          title="Total Available"
          rawValue={summary.total}
          icon={IdCard}
          data={summary.monthly}
          dataKey="total"
          statusLabel="Live pool"
          valueTestId="available-summary-total"
          loading={loading}
        />
        <KPICard
          title="From Deleted"
          rawValue={summary.deleted}
          icon={Trash2}
          data={summary.monthly}
          dataKey="deleted"
          statusLabel={`${summary.deletedPercent}% of pool`}
          iconClass="text-rose-500"
          chartColor="#f43f5e"
          valueTestId="available-summary-deleted"
          loading={loading}
        />
        <KPICard
          title="From Deceased"
          rawValue={summary.deceased}
          icon={UserX}
          data={summary.monthly}
          dataKey="deceased"
          statusLabel={`${summary.deceasedPercent}% of pool`}
          iconClass="text-slate-500"
          chartColor="#94a3b8"
          valueTestId="available-summary-deceased"
          loading={loading}
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <TransitionWrapper
        isLoading={loading}
        animateContent={false}
        subtleRise
        skeleton={<AvailableIdsSkeleton />}
      >
        <div className="flex flex-col min-h-[520px]">
          <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-systemBlue/10 text-systemBlue shrink-0">
                <IdCard size={20} strokeWidth={2.5} />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-slate-900 leading-tight">Released ID Pool</h2>
                <p className="text-[11px] font-medium text-slate-400 mt-0.5">
                  IDs cleared for reassignment from deleted or deceased records.
                </p>
              </div>
            </div>
            <div className="relative w-full md:max-w-[340px] shrink-0">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search by ID, holder, or reason..."
                aria-label="Search released IDs"
                className={`w-full h-11 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-800 shadow-sm transition-[border-color,box-shadow] duration-200 focus:outline-none focus:border-systemBlue focus:ring-4 focus:ring-systemBlue/10 ${
                  searchTerm ? 'pr-10 pl-11' : 'pl-11 pr-4'
                }`}
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSearchTerm('');
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/40 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter released IDs by reason">
              {filterOptions.map((option) => {
                const isActive = filter === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setFilter(option.key);
                      setPage(1);
                    }}
                    className={`inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-[11px] font-bold transition-[background-color,color,border-color,box-shadow] duration-150 ${
                      isActive
                        ? 'border-systemBlue bg-systemBlue text-white shadow-sm shadow-blue-500/20'
                        : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'
                    }`}
                  >
                    {option.label}
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {option.count}
                    </span>
                  </button>
                );
              })}
            </div>
            <p aria-live="polite" className="text-[11px] font-semibold text-slate-400 shrink-0">
              {hasActiveFilters ? `${filteredVacancies.length} matching` : `${summary.total} ready to reassign`}
            </p>
          </div>

          <div className="overflow-x-auto no-scrollbar flex-1">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100">
                  <TableHeadCell className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5 whitespace-nowrap">OSCA ID</TableHeadCell>
                  <TableHeadCell className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5 whitespace-nowrap">Reason of Vacancy</TableHeadCell>
                  <TableHeadCell className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5">Past Holder</TableHeadCell>
                  <TableHeadCell className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5 whitespace-nowrap">Date of Vacancy</TableHeadCell>
                </tr>
              </thead>
              <tbody key={filter} className="stagger-sequence">
                {visibleVacancies.length > 0 ? (
                  visibleVacancies.map((vacancy) => {
                    const reason = reasonKey(vacancy.reason);
                    const isDeceased = reason === 'deceased';

                    return (
                      <tr key={vacancy.id} className="group hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 sm:px-6 lg:px-8 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-100 text-[12px] font-black text-systemBlue tracking-wider tabular-nums">
                              {vacancy.oscaId}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyOscaId(vacancy.oscaId)}
                              aria-label={`Copy OSCA ID ${vacancy.oscaId}`}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-300 transition-colors hover:border-systemBlue/50 hover:text-systemBlue focus-visible:border-systemBlue"
                            >
                              <Copy size={13} strokeWidth={2.4} />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 sm:px-6 lg:px-8 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide whitespace-nowrap border ${
                              isDeceased
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-rose-50 text-rose-600 border-rose-100'
                            }`}
                          >
                            {isDeceased ? (
                              <UserX size={11} strokeWidth={2.5} />
                            ) : (
                              <Trash2 size={11} strokeWidth={2.5} />
                            )}
                            {vacancy.reason}
                          </span>
                        </td>
                        <td className="px-4 sm:px-6 lg:px-8 py-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <TableAvatar name={vacancy.pastHolder} />
                            <span className="font-bold text-[13px] text-slate-800 uppercase truncate">
                              {vacancy.pastHolder}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 sm:px-6 lg:px-8 py-4 text-sm font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays size={13} strokeWidth={2.2} className="text-slate-300" />
                            {formatVacancyDate(vacancy.vacatedAt)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <EmptyTableRow
                    colSpan={4}
                    title={
                      hasActiveFilters
                        ? 'No matching available OSCA IDs'
                        : 'No available OSCA IDs'
                    }
                    message={
                      hasActiveFilters
                        ? 'Try a different OSCA ID, holder name, reason, or filter.'
                        : 'IDs released by deceased or deleted members will appear here.'
                    }
                  />
                )}
              </tbody>
            </table>
          </div>

          {!loading && filteredVacancies.length > 0 && (
            <TablePagination
              page={safePage}
              totalPages={totalPages}
              onPage={setPage}
              from={(safePage - 1) * PER_PAGE + 1}
              to={Math.min(safePage * PER_PAGE, filteredVacancies.length)}
              total={filteredVacancies.length}
              noun="available IDs"
            />
          )}
        </div>
      </TransitionWrapper>
      </div>
    </div>
  );
};

export default AvailableIdsView;
