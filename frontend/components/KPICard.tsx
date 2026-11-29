import React, { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer, YAxis } from 'recharts';
import { useCountUp } from '../utils/useCountUp';
import Skeleton from './Skeleton';
import TransitionWrapper from './TransitionWrapper';

// Recharts' ResponsiveContainer starts at -1x-1 until ResizeObserver reports
// the real size, which logs a noisy "width(-1) and height(-1)" warning on
// first paint. Seed a positive 1x1 box with low debounce (60ms) so sparklines
// draw immediately on mount.
const ChartContainer: React.FC<React.ComponentProps<typeof ResponsiveContainer>> = (props) => (
  <ResponsiveContainer initialDimension={{ width: 1, height: 1 }} debounce={60} {...props} />
);

const SPARKLINE_MARGIN = { top: 6, right: 6, bottom: 6, left: 6 };
const SPARKLINE_DURATION = 900;
const SPARKLINE_DOMAIN: [string, (dataMax: number) => number] = [
  'dataMin',
  (dataMax: number) => (dataMax > 0 ? dataMax : 1),
];

const KpiSparkline: React.FC<{
  data: Array<Record<string, any>>;
  dataKey: string;
  chartColor: string;
  animationDelay?: number;
}> = React.memo(({ data, dataKey, chartColor, animationDelay = 0 }) => {
  const rawId = useId();
  const cleanId = rawId.replace(/:/g, '');
  const gradientId = `kpi-spark-${cleanId}`;

  return (
    <ChartContainer width="100%" height="100%" minWidth={0} minHeight={0}>
      <AreaChart data={data} margin={SPARKLINE_MARGIN}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={chartColor} stopOpacity={0.3} />
            <stop offset="65%" stopColor={chartColor} stopOpacity={0.08} />
            <stop offset="100%" stopColor={chartColor} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={SPARKLINE_DOMAIN} />
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={chartColor}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={`url(#${gradientId})`}
          fillOpacity={1}
          dot={false}
          activeDot={{ r: 3.5, fill: chartColor, stroke: '#ffffff', strokeWidth: 2 }}
          isAnimationActive={true}
          animationBegin={animationDelay}
          animationDuration={SPARKLINE_DURATION}
          animationEasing="ease-out"
        />
      </AreaChart>
    </ChartContainer>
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
  const animatedValue = useCountUp(rawValue || 0, 900);
  const displayValue =
    rawValue !== undefined ? numberFormatter.format(animatedValue) : value;

  return (
    <h3
      data-testid={valueTestId}
      className="text-3xl font-bold text-slate-900 tabular-nums leading-none"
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
  iconClass = 'text-systemBlue',
  chartColor = '#007aff',
  animationDelay = 0,
  valueTestId,
  loading = false,
}: KPICardProps) => {

  const skeletonBody = (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex justify-between items-start w-full relative z-10">
        <div>
          <Skeleton.Text className="h-3.5 w-24" />
          <Skeleton.Text className="mt-2 h-8 w-24" />
        </div>
        <Skeleton.Rect className="h-10 w-10 rounded-lg shrink-0" />
      </div>
      <div className="w-full h-10 mt-2 relative z-10 min-w-0">
        <Skeleton.Rect className="h-full w-full rounded-lg" />
      </div>
      <div className="flex items-center justify-end w-full pt-4 border-t border-slate-100 mt-2">
        <Skeleton.Text className="h-3 w-16" />
      </div>
    </div>
  );

  const content = (
    <TransitionWrapper isLoading={loading} skeleton={skeletonBody} animateContent={false} subtleRise>
      <div className="flex flex-col gap-4 w-full">
        <div className="flex justify-between items-start w-full relative z-10">
          <div>
            <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">
              {title}
            </p>
            <AnimatedKpiValue
              value={value}
              rawValue={rawValue}
              valueTestId={valueTestId}
            />
          </div>
          <div className={`p-2 rounded-lg bg-slate-50 ${iconClass}`}>
            <Icon size={24} strokeWidth={2.5} />
          </div>
        </div>

        <div className="w-full h-10 mt-2 relative z-10 min-w-0" style={{ minWidth: 0 }}>
          {data && dataKey && (
            <KpiSparkline
              data={data}
              dataKey={dataKey}
              chartColor={chartColor}
              animationDelay={animationDelay}
            />
          )}
        </div>

        <div className="flex items-center justify-end w-full pt-4 border-t border-slate-100 mt-2">
          <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
            {statusLabel}
          </span>
        </div>
      </div>
    </TransitionWrapper>
  );

  const baseClassName =
    'bg-white border border-slate-200 p-5 flex flex-col gap-4 text-left w-full relative overflow-hidden min-w-0 min-h-[212px]';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClassName} cursor-pointer hover:border-systemBlue/50 hover:bg-slate-50/50 hover:-translate-y-0.5 hover:shadow-md transition-[transform,border-color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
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
