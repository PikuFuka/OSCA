import React, { useId, useMemo } from 'react';
import { useCountUp } from '../utils/useCountUp';
import { useReducedMotion } from '../motion';
import { useTheme } from '../context/ThemeContext';
import { resolveSparklineColor } from '../theme/chartColors';
import Skeleton from './Skeleton';
import TransitionWrapper from './TransitionWrapper';

/**
 * Pure SVG monotone cubic sparkline (Fritsch-Carlson Hermite spline, matching
 * Recharts `type="monotone"`).
 * Replaces full Recharts `<AreaChart>` instances while drawing a crisp,
 * continuous solid stroke revealed via GPU `clip-path` sweep.
 */
const buildSparklinePaths = (values: number[]) => {
  const width = 120;
  const height = 40;
  const padX = 2;
  const padTop = 6;
  const padBottom = 5;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const fmt = (n: number) => Number(n.toFixed(2));

  if (values.length === 0) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);

  if (values.length === 1 || max === min) {
    const y = fmt(max > 0 ? padTop + innerH * 0.45 : padTop + innerH);
    const line = `M ${padX} ${y} L ${width - padX} ${y}`;
    const area = `${line} L ${width - padX} ${height} L ${padX} ${height} Z`;
    return { line, area };
  }

  const stepX = innerW / (values.length - 1);
  const pts = values.map((v, i) => ({
    x: padX + i * stepX,
    y: padTop + innerH - ((v - min) / (max - min)) * innerH,
  }));

  // Compute monotone tangents so curves pass smoothly through every point
  // without overshooting local minima or maxima.
  const n = pts.length;
  const slopes: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    slopes[i] = (pts[i + 1].y - pts[i].y) / stepX;
  }

  const tangents: number[] = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const prev = slopes[i - 1];
    const next = slopes[i];
    tangents[i] = prev * next <= 0 ? 0 : (2 * prev * next) / (prev + next);
  }

  const clampY = (y: number) => Math.max(padTop, Math.min(padTop + innerH, y));
  let line = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cp1x = fmt(p0.x + stepX / 3);
    const cp1y = fmt(clampY(p0.y + (tangents[i] * stepX) / 3));
    const cp2x = fmt(p1.x - stepX / 3);
    const cp2y = fmt(clampY(p1.y - (tangents[i + 1] * stepX) / 3));
    line += ` C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${fmt(p1.x)} ${fmt(p1.y)}`;
  }

  const last = pts[n - 1];
  const area = `${line} L ${fmt(last.x)} ${height} L ${fmt(pts[0].x)} ${height} Z`;
  return { line, area };
};

const KpiSparkline: React.FC<{
  data: Array<Record<string, any>>;
  dataKey: string;
  chartColor: string;
  animationDelay?: number;
}> = React.memo(({ data, dataKey, chartColor, animationDelay = 0 }) => {
  const rawId = useId();
  const gradientId = `kpi-spark-${rawId.replace(/:/g, '')}`;
  const reducedMotion = useReducedMotion();
  const { resolvedTheme } = useTheme();
  const strokeColor = resolveSparklineColor(chartColor, resolvedTheme);

  const paths = useMemo(() => {
    const values = data.map((entry) => {
      const n = Number(entry?.[dataKey]);
      return Number.isFinite(n) ? n : 0;
    });
    return buildSparklinePaths(values);
  }, [data, dataKey]);

  if (!paths) return null;

  const topStopOpacity = resolvedTheme === 'light' ? 0.44 : 0.28;
  const midStopOpacity = resolvedTheme === 'light' ? 0.18 : 0.07;
  const bottomStopOpacity = resolvedTheme === 'light' ? 0.03 : 0;

  return (
    <div
      className={reducedMotion ? 'w-full h-full' : 'w-full h-full sparkline-reveal'}
      style={reducedMotion ? undefined : { animationDelay: `${animationDelay}ms` }}
    >
      <svg
        viewBox="0 0 120 40"
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor={strokeColor}
              stopOpacity={topStopOpacity}
              style={{ stopOpacity: 'var(--sparkline-fill-start)' as any }}
            />
            <stop
              offset="65%"
              stopColor={strokeColor}
              stopOpacity={midStopOpacity}
              style={{ stopOpacity: 'var(--sparkline-fill-mid)' as any }}
            />
            <stop
              offset="100%"
              stopColor={strokeColor}
              stopOpacity={bottomStopOpacity}
              style={{ stopOpacity: 'var(--sparkline-fill-end)' as any }}
            />
          </linearGradient>
        </defs>
        <path d={paths.area} fill={`url(#${gradientId})`} />
        <path
          d={paths.line}
          fill="none"
          stroke={strokeColor}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
});

export interface KPICardProps {
  title: string;
  value?: string | number;
  rawValue?: number;
  icon: React.ElementType;
  data?: Array<Record<string, any>>;
  dataKey?: string;
  statusLabel?: string;
  onClick?: () => void;
  iconClass?: string;
  iconBgClass?: string;
  chartColor?: string;
  animationDelay?: number;
  valueTestId?: string;
  loading?: boolean;
}

const numberFormatter = new Intl.NumberFormat();

const AnimatedKpiValue: React.FC<{
  value?: string | number;
  rawValue?: number;
  valueTestId?: string;
}> = React.memo(({ value, rawValue, valueTestId }) => {
  const animatedValue = useCountUp(rawValue || 0);
  const displayValue =
    rawValue !== undefined ? numberFormatter.format(animatedValue) : value;

  return (
    <h3
      data-testid={valueTestId}
      className="text-3xl font-bold text-fg tabular-nums leading-none"
    >
      {displayValue}
    </h3>
  );
});

/**
 * Shared enterprise KPI card used by the main dashboard and the Available IDs
 * summary so both views keep the same metric language and visual treatment.
 */
export const KPICard = React.memo(({
  title,
  value,
  rawValue,
  icon: Icon,
  data,
  dataKey,
  statusLabel,
  onClick,
  iconClass = 'text-primary',
  iconBgClass = 'bg-slate-50 dark:bg-surface-elevated',
  chartColor = 'var(--chart-brand)',
  animationDelay = 0,
  valueTestId,
  loading = false,
}: KPICardProps) => {
  const skeletonBody = (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex justify-between items-start w-full relative z-10">
        <div>
          <Skeleton.Text className="h-3 w-24" />
          <Skeleton.Text className="mt-1.5 h-7 w-20" />
        </div>
        <Skeleton.Rect className="h-8 w-8 rounded-xl shrink-0" />
      </div>
      <div className="w-full h-9 mt-0.5 relative z-10 min-w-0">
        <Skeleton.Rect className="h-full w-full rounded-lg" />
      </div>
      {statusLabel !== '' && (
        <div className="flex items-center justify-between w-full pt-2 border-t border-line/70">
          <Skeleton.Text className="h-3 w-20" />
        </div>
      )}
    </div>
  );

  const content = (
    <TransitionWrapper isLoading={loading} skeleton={skeletonBody} animateContent={false} subtleRise>
      <div className="flex flex-col gap-2 w-full">
        <div className="flex justify-between items-start w-full relative z-10">
          <div>
            <p className="text-muted text-[12px] font-medium mb-1">
              {title}
            </p>
            <AnimatedKpiValue
              value={value}
              rawValue={rawValue}
              valueTestId={valueTestId}
            />
          </div>
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass} ${iconClass}`}>
            <Icon size={17} strokeWidth={2.2} />
          </div>
        </div>

        <div className="w-full h-9 mt-0.5 relative z-10 min-w-0" style={{ minWidth: 0 }}>
          {data && dataKey && (
            <KpiSparkline
              data={data}
              dataKey={dataKey}
              chartColor={chartColor}
              animationDelay={animationDelay}
            />
          )}
        </div>

        {statusLabel && (
          <div className="flex items-center justify-between w-full pt-2 border-t border-line/70">
            <span className="text-[11px] text-muted font-medium">
              {statusLabel}
            </span>
          </div>
        )}
      </div>
    </TransitionWrapper>
  );

  const baseClassName =
    'bg-surface border border-line p-4 flex flex-col gap-2 text-left w-full relative overflow-hidden min-w-0 min-h-[152px] rounded-2xl dashboard-kpi-card';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClassName} motion-lift cursor-pointer hover:border-systemBlue/50 hover:bg-slate-50/50 transition-colors duration-base ease-out`}
        style={{ minWidth: 0 }}
        aria-busy={loading || undefined}
        data-testid={loading ? 'kpi-card-skeleton' : undefined}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={baseClassName}
      style={{ minWidth: 0 }}
      aria-busy={loading || undefined}
      data-testid={loading ? 'kpi-card-skeleton' : undefined}
    >
      {content}
    </div>
  );
});
