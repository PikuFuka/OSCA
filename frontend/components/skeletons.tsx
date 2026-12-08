import React from 'react';
import Skeleton from './Skeleton';

/**
 * Per-view skeleton screens used by each view's own data-loading state,
 * so a consistent placeholder appears while data is fetched.
 */

const AREA_LINE = 'M0 34 L10 27 L20 30 L30 21 L40 25 L50 15 L60 20 L70 11 L80 15 L90 6 L100 11';
const AREA_FILL = `${AREA_LINE} L100 40 L0 40 Z`;

/**
 * Quiet chart placeholder: faint guides plus one simple silhouette.
 * The whole panel carries the wave so the pieces shimmer together.
 */
const ChartPlaceholder = ({
  variant = 'area',
  compact = false,
  className = '',
}: {
  variant?: 'area' | 'bar' | 'line';
  compact?: boolean;
  className?: string;
}) => (
  <div
    className={`relative w-full overflow-hidden rounded-xl ${
      compact ? 'h-10' : 'flex-1 min-h-0'
    } ${className}`}
    aria-hidden="true"
  >
    {!compact && (
      <div className="absolute inset-x-0 bottom-3 top-4 flex flex-col justify-between pointer-events-none">
        {[...Array(4)].map((_, i) => (
          <span key={i} className="h-px w-full bg-slate-200/50" />
        ))}
      </div>
    )}

    {variant === 'bar' ? (
      <div className="absolute inset-x-1 bottom-3 top-6 flex items-end gap-2.5">
        {[42, 66, 48, 80, 56, 72, 46, 88].map((height, i) => (
          <Skeleton.Primitive
            key={i}
            className="flex-1 rounded-t-[4px] bg-slate-200"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    ) : (
      <div className={compact ? 'absolute inset-x-1 inset-y-1.5' : 'absolute inset-x-0 bottom-3 top-4'}>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-full w-full overflow-visible">
          {variant === 'area' && <path d={AREA_FILL} fill="var(--skeleton-fill)" />}
          <path
            d={AREA_LINE}
            fill="none"
            stroke="var(--skeleton-stroke)"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    )}
  </div>
);

const BirthdayCelebrantsSkeleton = ({ count = 4 }: { count?: number }) => (
  <div
    className="grid grid-cols-1 lg:grid-cols-2 gap-3.5"
    aria-hidden="true"
  >
    {[...Array(count)].map((_, i) => (
      <div
        key={i}
        className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 flex items-center justify-between gap-4 min-w-0"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <Skeleton.Circle className="w-12 h-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <Skeleton.Text className="w-2/3 h-[17.875px] rounded-sm" />
            <Skeleton.Text className="mt-0.5 w-24 h-[16.5px] rounded-sm" />
            <Skeleton.Text className="mt-0.5 w-28 h-[16.5px] rounded-sm" />
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Skeleton.Rect className="w-[88px] h-[30.5px] rounded-full" />
          <Skeleton.Rect className="w-[62px] h-[30.5px] rounded-full" />
        </div>
      </div>
    ))}
  </div>
);

const TablePaginationSkeleton = () => (
  <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/30 flex items-center justify-between">
    <Skeleton.Text className="w-36 h-3" />
    <div className="flex items-center gap-1.5">
      <Skeleton.Rect className="w-8 h-8 rounded-lg" />
      <Skeleton.Rect className="w-8 h-8 rounded-lg" />
      <Skeleton.Rect className="w-8 h-8 rounded-lg" />
      <Skeleton.Rect className="w-8 h-8 rounded-lg" />
    </div>
  </div>
);

const DashboardSkeleton = () => {
  return (
    <div
      aria-hidden="true"
      className="space-y-5 pb-12 bg-canvas min-h-screen w-full"
    >
      {/* Filter Bar + Summary KPIs */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-h-[32px]" />
          <div className="flex items-center justify-end gap-2">
            <div className="flex items-center gap-2 bg-surface px-3 rounded-full border border-line h-9">
              <Skeleton.Rect className="w-3.5 h-3.5 rounded-full shrink-0" />
              <Skeleton.Text className="w-[62px] h-3" />
            </div>
            <div className="flex items-center gap-2 bg-surface px-3 rounded-full border border-line h-9">
              <Skeleton.Rect className="w-3.5 h-3.5 rounded-full shrink-0" />
              <Skeleton.Text className="w-[136px] h-3" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="bg-surface border border-line rounded-2xl p-4 flex flex-col gap-2 w-full min-w-0 min-h-[152px] relative overflow-hidden"
            >
              <div className="flex justify-between items-start w-full">
                <div className="space-y-1.5">
                  <Skeleton.Text className="w-24 h-3 rounded" />
                  <Skeleton.Text className="w-20 h-7 rounded-md" />
                </div>
                <Skeleton.Rect className="w-8 h-8 rounded-xl shrink-0" />
              </div>

              <div className="w-full h-9 mt-0.5">
                <ChartPlaceholder variant="line" compact className="h-9 rounded-md" />
              </div>

              <div className="flex items-center w-full pt-2 border-t border-slate-100">
                <Skeleton.Text className="w-20 h-2.5" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Primary Tier — Trends (directly on canvas) */}
      <div>
        <Skeleton.Text className="w-16 h-3 mb-2" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
          <div className="xl:col-span-8 bg-surface border border-line rounded-2xl p-4 flex flex-col h-[300px]">
            <div className="flex justify-between items-start mb-2.5 gap-4">
              <Skeleton.Text className="w-36 h-4 rounded" />
              <Skeleton.Text className="w-12 h-5 rounded shrink-0" />
            </div>
            <div className="flex-1 min-h-0">
              <ChartPlaceholder variant="area" className="h-full rounded-lg" />
            </div>
          </div>

          <div className="xl:col-span-4 bg-surface border border-line rounded-2xl p-4 flex flex-col h-[300px]">
            <div className="flex justify-between items-start mb-2.5 gap-3">
              <Skeleton.Text className="w-32 h-4 rounded" />
              <Skeleton.Text className="w-10 h-5 rounded shrink-0" />
            </div>
            <div className="flex-1 min-h-0">
              <ChartPlaceholder variant="line" className="h-full rounded-lg" />
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Tier — Demographics (directly on canvas) */}
      <div>
        <Skeleton.Text className="w-24 h-3 mb-2" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
          <div className="xl:col-span-5 bg-surface border border-line rounded-2xl p-4 flex flex-col h-[268px]">
            <div className="flex justify-between items-baseline mb-2.5">
              <Skeleton.Text className="w-24 h-4 rounded" />
              <Skeleton.Text className="w-16 h-3" />
            </div>
            <div className="flex-1 min-h-0">
              <ChartPlaceholder variant="bar" className="h-full rounded-lg" />
            </div>
          </div>

          <div className="xl:col-span-4 bg-surface border border-line rounded-2xl p-4 flex flex-col h-[268px]">
            <div className="flex justify-between items-baseline mb-2.5">
              <Skeleton.Text className="w-20 h-4 rounded" />
              <Skeleton.Text className="w-12 h-3" />
            </div>
            <div className="flex-1 flex flex-col justify-center gap-2.5">
              {[...Array(7)].map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton.Text className="w-7 h-2.5 shrink-0" />
                  <Skeleton.Primitive
                    className="h-3 rounded-r-md rounded-l-sm"
                    style={{ width: `${82 - i * 8}%` }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-3 bg-surface border border-line rounded-2xl p-4 flex flex-col h-[268px] dashboard-chart-card">
            <div className="flex justify-between items-baseline mb-3">
              <Skeleton.Text className="w-32 h-4 rounded" />
              <Skeleton.Text className="w-10 h-3" />
            </div>
            <Skeleton.Primitive className="w-full h-2 rounded-full mb-2" />
            <div className="flex-1 flex flex-col divide-y divide-line/70">
              {[...Array(2)].map((_, i) => (
                <div key={i} className="flex-1 flex flex-col justify-center space-y-2">
                  <div className="flex items-baseline justify-between">
                    <Skeleton.Text className="w-14 h-3" />
                    <Skeleton.Text className="w-16 h-6 rounded" />
                  </div>
                  <Skeleton.Primitive className="w-full h-2 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tertiary Tier — Geography (single direct card on canvas) */}
      <div>
        <Skeleton.Text className="w-20 h-3 mb-2" />
        <div className="bg-surface rounded-2xl border border-line overflow-hidden">
          <div className="px-5 py-4 border-b border-line/70 flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <Skeleton.Text className="w-36 h-4 rounded-sm" />
              <Skeleton.Text className="w-20 h-3 rounded-sm" />
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Skeleton.Text className="w-6 h-3 rounded-sm" />
              <Skeleton.Rect className="h-2 w-24 rounded-full" />
              <Skeleton.Text className="w-7 h-3 rounded-sm" />
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[...Array(16)].map((_, i) => {
                const twoLineName = i >= 6 && i < 12;

                return (
                  <div
                    key={i}
                    className="relative rounded-2xl border border-line bg-slate-50/60 p-4 flex flex-col justify-between text-left min-h-[126px] overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <Skeleton.Text className="w-6 h-3 rounded-sm" />
                      <Skeleton.Rect className="w-12 h-4 rounded-full" />
                    </div>

                    <div className="mt-3 w-full">
                      <div className="space-y-1">
                        <Skeleton.Text className="w-4/5 h-3.5 rounded-sm" />
                        {twoLineName && <Skeleton.Text className="w-3/5 h-3.5 rounded-sm" />}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <Skeleton.Text className="w-12 h-7 rounded-sm" />
                        <Skeleton.Text className="w-8 h-3 rounded-sm" />
                      </div>
                    </div>

                    <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-slate-100">
                      <Skeleton.Primitive
                        className="h-full rounded-none"
                        style={{ width: `${35 + (i % 6) * 10}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const RegistrySkeleton = ({
  rows = 15,
  withPagination = true,
}: {
  rows?: number;
  withPagination?: boolean;
}) => {
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left table-fixed">
          <thead className="bg-slate-50/70">
            <tr className="border-b border-slate-100">
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] w-[32%]">Member Identity</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] w-[14%] text-center">Age / Locality</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] w-[14%] text-center">Category</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] w-[12%] text-center">Status</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] w-[14%] text-center">Modified</th>
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] w-[14%] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {[...Array(rows)].map((_, i) => (
              <tr key={i} className="bg-white">
                {/* Identity */}
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <Skeleton.Rect className="w-9 h-9 rounded-xl shrink-0" />
                    <div className="min-w-0 flex flex-col gap-1 w-full max-w-[200px]">
                      <Skeleton.Text className="w-3/4 h-3.5" />
                      <Skeleton.Text className="w-1/2 h-2.5" />
                    </div>
                  </div>
                </td>
                {/* Age / Locality */}
                <td className="px-5 py-4 text-center">
                  <div className="flex flex-col items-center gap-1">
                    <Skeleton.Text className="w-8 h-3.5" />
                    <Skeleton.Text className="w-16 h-2.5" />
                  </div>
                </td>
                {/* Category */}
                <td className="px-5 py-4">
                  <div className="flex items-center justify-center">
                    <Skeleton.Rect className="w-20 h-5 rounded-lg" />
                  </div>
                </td>
                {/* Status */}
                <td className="px-5 py-4">
                  <div className="flex items-center justify-center">
                    <Skeleton.Rect className="w-16 h-5 rounded-full" />
                  </div>
                </td>
                {/* Modified */}
                <td className="px-5 py-4 text-center">
                  <Skeleton.Text className="w-24 h-3.5 mx-auto" />
                </td>
                {/* Actions */}
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-1">
                    {[...Array(4)].map((_, j) => (
                      <Skeleton.Rect key={j} className="w-7 h-7 rounded-lg shrink-0" />
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {withPagination && <TablePaginationSkeleton />}
    </>
  );
};

const ApprovalSkeleton = ({ rows = 8 }: { rows?: number }) => {
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50/70">
            <tr className="border-b border-slate-100">
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em]">Applicant</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] text-center">OSCA ID</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] text-center">Request Type</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] text-center">Reason</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] text-center">Submitted</th>
              <th className="px-5 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] text-center">Status</th>
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {[...Array(rows)].map((_, i) => (
              <tr key={i}>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <Skeleton.Rect className="w-9 h-9 rounded-xl shrink-0" />
                    <div className="min-w-0 flex flex-col gap-1">
                      <Skeleton.Text className="w-32 h-3.5" />
                      <Skeleton.Text className="w-16 h-2.5" />
                    </div>
                  </div>
                </td>
                <td className="px-5 py-4 text-center"><Skeleton.Text className="w-16 h-3.5 mx-auto" /></td>
                <td className="px-5 py-4"><div className="flex justify-center"><Skeleton.Rect className="w-24 h-6 rounded-lg" /></div></td>
                <td className="px-5 py-4"><div className="flex justify-center"><Skeleton.Rect className="w-20 h-6 rounded-lg" /></div></td>
                <td className="px-5 py-4 text-center"><Skeleton.Text className="w-20 h-3.5 mx-auto" /></td>
                <td className="px-5 py-4"><div className="flex justify-center"><Skeleton.Rect className="w-20 h-6 rounded-full" /></div></td>
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    {[...Array(2)].map((_, j) => (
                      <Skeleton.Rect key={j} className="w-8 h-8 rounded-lg shrink-0" />
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePaginationSkeleton />
    </>
  );
};

const BatchPrintSkeleton = () => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[...Array(6)].map((_, i) => (
        <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton.Text className="w-14 h-2.5" />
              <Skeleton.Text className="w-20 h-3" />
              <Skeleton.Text className="w-3/4 max-w-[220px] h-4 mt-1" />
              <Skeleton.Text className="w-24 h-3" />
            </div>
            <Skeleton.Rect className="w-[72px] h-9 rounded-lg shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
};

const BatchPrintViewSkeleton = () => {
  return (
    <div className="space-y-6">
      {/* Search + Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <Skeleton.Rect className="w-full md:w-[28rem] h-12 rounded-xl" />
          <div className="flex flex-col sm:flex-row items-center gap-3 md:gap-4 w-full md:w-auto">
            <Skeleton.Text className="w-28 h-3" />
            <Skeleton.Rect className="w-full sm:w-40 h-11 rounded-xl" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 md:p-6">
          <BatchPrintSkeleton />
        </div>
      </div>

      {/* Preview */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div className="space-y-2">
            <Skeleton.Text className="w-44 h-6" />
            <Skeleton.Text className="w-72 max-w-full h-3" />
          </div>
          <Skeleton.Rect className="w-56 h-8 rounded-full" />
        </div>

        <div className="space-y-6">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4 md:p-6">
              <div className="mb-4 flex items-center justify-between gap-4">
                <Skeleton.Text className="w-48 h-4" />
                <Skeleton.Rect className="w-28 h-7 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                <Skeleton.Rect className="w-full aspect-[480/300] rounded-lg border border-slate-200" />
                <Skeleton.Rect className="w-full aspect-[480/300] rounded-lg border border-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const HistoryLogSkeleton = () => {
  return (
    <div className="divide-y divide-slate-100">
      {[...Array(6)].map((_, i) => (
        <div key={i} className="p-5 flex items-start justify-between">
          <div className="flex items-start gap-4 w-full">
            <Skeleton.Circle className="w-5 h-5 shrink-0 mt-1" />
            <div className="w-full flex flex-col gap-1">
              <Skeleton.Text className="w-64 h-4" />
              <Skeleton.Text className="w-36 h-3" />
            </div>
          </div>
          <div className="text-right shrink-0 ml-4 flex flex-col items-end gap-1">
             <Skeleton.Text className="w-20 h-3" />
             <Skeleton.Rect className="w-16 h-5 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
};

const UserReviewSkeleton = () => {
  return (
    <div className="space-y-8 pb-12 w-full">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <Skeleton.Text className="w-48 h-8 mb-1.5" />
          <Skeleton.Text className="w-64 h-3.5" />
        </div>
        <Skeleton.Rect className="w-36 h-9 rounded-xl shrink-0" />
      </div>

      <div className="flex justify-center mb-8">
        <div className="flex flex-col items-center w-full max-w-[480px]">
            <Skeleton.Text className="w-48 h-4 mb-4 mx-auto" />
            <div className="w-[480px] max-w-full h-[300px] rounded-xl overflow-hidden shadow-sm">
              <Skeleton.Primitive className="w-full h-full rounded-xl" />
            </div>
            <Skeleton.Text className="w-32 h-3.5 mt-4 mx-auto" />
        </div>
      </div>

      <div className="flex justify-center mb-8">
        <Skeleton.Button className="w-64 h-14 rounded-2xl" />
      </div>
    </div>
  );
};

const FormSkeleton = () => {
  return (
    <div className="w-full space-y-4">
      {/* Compact Header Skeleton */}
      <div className="flex items-center justify-between gap-4 px-1">
        <div className="flex items-center gap-3">
          <div>
            <Skeleton.Text className="w-48 h-6 mb-1" />
            <Skeleton.Text className="w-32 h-3" />
          </div>
        </div>
        <Skeleton.Rect className="w-72 h-9 rounded-xl shrink-0" />
      </div>

      {/* Form Card Skeleton */}
      <div className="p-6 bg-white rounded-xl border border-slate-200 w-full min-h-[500px]">
        <div className="space-y-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Skeleton.Circle className="w-5 h-5" />
              <Skeleton.Text className="w-48 h-6" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mt-4">
            <div className="md:col-span-4 space-y-1">
               <Skeleton.Text className="w-20 h-3 mb-1" />
               <Skeleton.Rect className="w-full h-10 rounded-lg" />
            </div>
            <div className="md:col-span-4 space-y-1">
               <Skeleton.Text className="w-20 h-3 mb-1" />
               <Skeleton.Rect className="w-full h-10 rounded-lg" />
            </div>
            <div className="md:col-span-3 space-y-1">
               <Skeleton.Text className="w-20 h-3 mb-1" />
               <Skeleton.Rect className="w-full h-10 rounded-lg" />
            </div>
            <div className="md:col-span-1 space-y-1">
               <Skeleton.Text className="w-10 h-3 mb-1" />
               <Skeleton.Rect className="w-full h-10 rounded-lg" />
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 mt-6 grid grid-cols-1 md:grid-cols-4 gap-4">
             {[...Array(4)].map((_, i) => (
                <div key={i} className="space-y-1">
                   <Skeleton.Text className="w-20 h-3 mb-1" />
                   <Skeleton.Rect className="w-full h-10 rounded-lg" />
                </div>
             ))}
          </div>

          <div className="pt-5 border-t border-slate-100 mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
             {[...Array(3)].map((_, i) => (
                <div key={i} className="space-y-1">
                   <Skeleton.Text className="w-24 h-3 mb-1" />
                   <Skeleton.Rect className="w-full h-10 rounded-lg" />
                </div>
             ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const AccountTableSkeleton = ({ rows = 8 }: { rows?: number }) => (
  <>
    <div className="overflow-x-auto flex-1">
      <table className="w-full text-left table-fixed">
        <thead className="bg-slate-50/70">
          <tr className="border-b border-slate-100 text-[10px] font-bold tracking-[0.15em] text-slate-400 uppercase">
            <th className="px-6 py-4 w-[34%]">Account Identity</th>
            <th className="px-5 py-4 w-[14%] text-center">Access Role</th>
            <th className="px-5 py-4 w-[22%] text-center">Assigned Unit/Area</th>
            <th className="px-5 py-4 w-[14%] text-center">Status</th>
            <th className="px-6 py-4 w-[16%] text-right">Settings</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {[...Array(rows)].map((_, i) => (
            <tr key={i}>
              <td className="px-6 py-4">
                <div className="flex items-center gap-3">
                  <Skeleton.Rect className="w-9 h-9 rounded-xl shrink-0" />
                  <div className="w-full max-w-[180px]">
                    <Skeleton.Text className="w-3/4 h-3.5 mb-1" />
                    <Skeleton.Text className="w-1/2 h-2.5" />
                  </div>
                </div>
              </td>
              <td className="px-5 py-4"><div className="flex justify-center"><Skeleton.Rect className="w-16 h-5 rounded-lg" /></div></td>
              <td className="px-5 py-4"><Skeleton.Text className="w-20 h-3 mx-auto" /></td>
              <td className="px-5 py-4"><div className="flex justify-center"><Skeleton.Rect className="w-16 h-5 rounded-full" /></div></td>
              <td className="px-6 py-4"><div className="flex justify-end"><Skeleton.Rect className="w-7 h-7 rounded-lg" /></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <TablePaginationSkeleton />
  </>
);

const AccountSkeleton = ({ isAdmin = false }: { isAdmin?: boolean }) => {
  return (
    <div className="space-y-8">
      {isAdmin && (
        <div className="flex justify-end">
          <Skeleton.Button className="w-44 h-10 rounded-xl" />
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
        {/* Single compact Filters + Search bar matching Account.tsx */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex flex-nowrap overflow-x-auto gap-2 no-scrollbar shrink-0">
            {[...Array(4)].map((_, i) => (
              <Skeleton.Rect key={i} className="w-28 h-8 rounded-full" />
            ))}
          </div>
          <Skeleton.Rect className="w-full lg:w-[300px] lg:ml-auto h-[38px] rounded-full shrink-0" />
        </div>

        <AccountTableSkeleton rows={8} />
      </div>
    </div>
  );
};

const REPORT_COLUMNS = ['Full Name', 'Address', 'Sex', 'Birthday', 'Age', 'OSCA ID', 'RRN No', 'Pension'];

const ReportTableSkeleton = ({ rows = 10 }: { rows?: number }) => (
  <>
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
            {REPORT_COLUMNS.map((col, idx) => (
              <th key={idx} className="px-8 py-4">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {[...Array(rows)].map((_, i) => (
            <tr key={i}>
              {REPORT_COLUMNS.map((_, cIdx) => (
                <td key={cIdx} className="px-8 py-5">
                  <Skeleton.Text className={cIdx === 1 ? 'w-48 h-4' : 'w-24 h-4'} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <TablePaginationSkeleton />
  </>
);

const ReportSkeleton = () => {
  return (
    <div className="space-y-8 pb-12 relative">
      {/* Action Bar Skeleton — matches ReportView's right-aligned Export button */}
      <div className="flex items-center justify-end gap-4">
        <Skeleton.Button className="w-full sm:w-52 h-10 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 gap-8">
        <div className="w-full space-y-6">
          {/* Tabs Skeleton */}
          <div className="w-fit bg-white/90 rounded-xl border border-slate-200 p-2 flex gap-2">
            {[...Array(4)].map((_, i) => (
              <Skeleton.Rect key={i} className="w-32 h-8 rounded-lg" />
            ))}
          </div>

          {/* Table Card Skeleton */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/40">
              <div className="flex items-center gap-3">
                <Skeleton.Rect className="w-9 h-9 rounded-xl" />
                <div className="flex flex-col gap-1">
                  <Skeleton.Text className="w-32 h-4" />
                  <Skeleton.Text className="w-20 h-3" />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Skeleton.Rect className="w-40 h-10 rounded-xl" />
              </div>
            </div>

            <ReportTableSkeleton rows={15} />
          </div>
        </div>
      </div>
    </div>
  );
};

const UserDashboardSkeleton = () => {
  return (
    <div className="space-y-8 pb-12">
      {/* Welcome Section Skeleton */}
      <div className="bg-gradient-to-r from-systemBlue/15 to-blue-600/15 rounded-[2.5rem] p-8 md:p-12 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="w-full">
            <Skeleton.Text className="w-32 h-3.5 mb-2" />
            <Skeleton.Text className="w-64 md:w-80 h-9 mb-2" />
            <Skeleton.Text className="w-48 h-4" />
          </div>
          <Skeleton.Rect className="min-w-[120px] h-16 rounded-2xl shrink-0" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Application Status Card Skeleton */}
        <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col justify-between min-h-[300px]">
          <div>
            <div className="flex items-center gap-2 mb-6">
               <Skeleton.Circle className="w-6 h-6" />
               <Skeleton.Text className="w-40 h-6" />
            </div>
            
            {/* Progress Stepper Skeleton */}
            <div className="relative flex items-center justify-between mb-8 px-4">
              <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-100 z-0"></div>
              {[...Array(3)].map((_, i) => (
                <div key={i} className="relative z-10 flex flex-col items-center gap-2">
                  <Skeleton.Circle className="w-8 h-8" />
                  <Skeleton.Text className="w-12 h-3" />
                </div>
              ))}
            </div>
          </div>
          
          <Skeleton.Rect className="w-full h-16 rounded-2xl" />
        </div>

        {/* Pension Category Card Skeleton */}
        <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col justify-between min-h-[300px]">
          <div>
            <Skeleton.Text className="w-24 h-3 mb-2" />
            <div className="flex items-center gap-4 mb-4">
              <Skeleton.Rect className="w-14 h-14 rounded-2xl shrink-0" />
              <Skeleton.Text className="w-48 h-8" />
            </div>
          </div>
          <Skeleton.Rect className="w-full h-14 rounded-2xl" />
        </div>
      </div>

      {/* Full Width Requirements Section Skeleton */}
      <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2">
            <Skeleton.Circle className="w-6 h-6" />
            <Skeleton.Text className="w-40 h-6" />
          </div>
          <Skeleton.Rect className="w-24 h-6 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="p-6 rounded-[2rem] border-2 bg-slate-50 border-slate-100 flex flex-col gap-4">
               <div className="flex items-center justify-between">
                 <div className="flex items-center gap-3">
                   <Skeleton.Rect className="w-12 h-12 rounded-2xl shrink-0" />
                   <div className="flex flex-col gap-1">
                     <Skeleton.Text className="w-32 h-4" />
                     <Skeleton.Text className="w-16 h-3" />
                   </div>
                 </div>
               </div>
               <Skeleton.Rect className="w-full h-9 mt-auto rounded-xl" />
            </div>
          ))}
        </div>
        
        <Skeleton.Rect className="w-full h-14 rounded-2xl" />
      </div>
    </div>
  );
};

const BirthdayCalendarSkeleton = () => (
  <div aria-hidden="true" className="space-y-6 pb-16 bg-canvas min-h-screen w-full">
    {/* Utility / Control Bar — scope summary + Filters & Export dropdowns */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
      <Skeleton.Text className="w-48 h-3.5" />
      <div className="flex items-center justify-end gap-2.5">
        <Skeleton.Rect className="w-28 h-10 rounded-xl" />
        <Skeleton.Rect className="w-28 h-10 rounded-xl" />
      </div>
    </div>

    {/* 3 KPI Cards — exact min-h-[152px] matching KPICard */}
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      {[...Array(3)].map((_, i) => (
        <div
          key={i}
          className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-2 w-full min-w-0 min-h-[152px] relative overflow-hidden"
        >
          <div className="flex justify-between items-start w-full">
            <div className="space-y-1.5 flex-1 min-w-0">
              <Skeleton.Text className="w-24 h-3 rounded" />
              <Skeleton.Text className={i === 2 ? 'w-40 h-6 rounded-md' : 'w-20 h-7 rounded-md'} />
            </div>
            <Skeleton.Rect className="w-8 h-8 rounded-xl shrink-0" />
          </div>

          <div className="w-full h-9 mt-0.5">
            {i < 2 ? (
              <ChartPlaceholder variant="area" compact className="h-9 rounded-md" />
            ) : (
              <Skeleton.Text className="w-32 h-3.5 rounded mt-2" />
            )}
          </div>

          <div className="flex items-center justify-between w-full pt-2 border-t border-slate-100">
            <Skeleton.Text className="w-20 h-2.5" />
            {i === 2 && <Skeleton.Text className="w-16 h-2.5" />}
          </div>
        </div>
      ))}
    </div>

    {/* Main Split: Calendar (8 cols) + Upcoming Panel (4 cols) */}
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Skeleton.Rect className="w-10 h-10 rounded-xl" />
            <Skeleton.Rect className="w-32 h-10 rounded-xl" />
            <Skeleton.Rect className="w-24 h-10 rounded-xl" />
            <Skeleton.Rect className="w-10 h-10 rounded-xl" />
          </div>
          <Skeleton.Rect className="w-20 h-10 rounded-xl" />
        </div>

        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-7 gap-2 mb-2">
            {[...Array(7)].map((_, idx) => (
              <div key={idx} className="flex justify-center py-1.5">
                <Skeleton.Text className="w-7 h-3" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {[...Array(35)].map((_, idx) => (
              <div
                key={idx}
                className="min-h-[64px] sm:min-h-[78px] rounded-xl border border-slate-100 bg-slate-50/60 p-2 sm:p-2.5 flex flex-col justify-between"
              >
                <Skeleton.Text className="w-5 h-3.5" />
                <Skeleton.Text className="w-6 h-4 self-end" />
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton.Text className="w-7 h-3" />
            <Skeleton.Rect className="w-20 h-4 rounded" />
            <Skeleton.Text className="w-8 h-3" />
          </div>
          <Skeleton.Text className="w-14 h-3" />
        </div>
      </div>

      <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Skeleton.Text className="w-36 h-4" />
            <Skeleton.Text className="w-20 h-3" />
          </div>
          <Skeleton.Rect className="w-24 h-9 rounded-xl" />
        </div>

        <div className="divide-y divide-slate-100">
          {[...Array(2)].map((_, groupIdx) => (
            <div key={groupIdx}>
              <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                <Skeleton.Text className="w-16 h-3.5" />
                <Skeleton.Badge className="w-7 h-5" />
              </div>
              <div className="divide-y divide-slate-100">
                {[...Array(4)].map((__, rowIdx) => (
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
      </div>
    </div>

    {/* Selected Day Celebrants Panel Skeleton */}
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
        <Skeleton.Rect className="w-9 h-9 rounded-xl shrink-0" />
        <Skeleton.Text className="w-56 h-5" />
        <Skeleton.Badge className="w-24 h-6" />
      </div>
      <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Skeleton.Input className="w-full sm:w-80 h-10" />
        <Skeleton.Rect className="w-44 h-10 rounded-xl" />
      </div>
      <div className="p-6 bg-slate-50/40">
        <BirthdayCelebrantsSkeleton count={4} />
      </div>
    </div>
  </div>
);

export {
  BirthdayCelebrantsSkeleton,
  BirthdayCalendarSkeleton,
  TablePaginationSkeleton,
  DashboardSkeleton,
  RegistrySkeleton,
  ApprovalSkeleton,
  BatchPrintSkeleton,
  BatchPrintViewSkeleton,
  HistoryLogSkeleton,
  UserReviewSkeleton,
  FormSkeleton,
  AccountTableSkeleton,
  AccountSkeleton,
  ReportTableSkeleton,
  ReportSkeleton,
  UserDashboardSkeleton,
};
