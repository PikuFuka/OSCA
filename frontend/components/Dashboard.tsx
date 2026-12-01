import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback, useImperativeHandle } from 'react';
import TransitionWrapper from './TransitionWrapper';
import Skeleton from './Skeleton';
import { BirthdayCelebrantsSkeleton, DashboardSkeleton } from './skeletons';
import { ProfilePhoto } from '../shared/components/ProfilePhoto';
import { KPICard } from './KPICard';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip as RechartsTooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  LineChart,
  ReferenceLine,
  Cell
} from 'recharts';
import { 
  Users, UserX, MapPin, ClipboardList, Award, 
  Calendar as CalendarIcon, CheckCircle2, AlertCircle, RefreshCw,
  Cake
} from 'lucide-react';
import { ViewType } from '../types';
import { seniorsAPI, requestsAPI } from '../services/api';
import { useBarangays } from '../hooks/useBarangays';
import { useCountUp } from '../utils/useCountUp';
import { DURATION, Reveal } from '../motion';

// Measure container size synchronously before first paint (avoiding a throwaway
// 1x1 Recharts mount) and IGNORE 0x0 measurements when kept alive under
// `display: none`. Falls back to Recharts' ResponsiveContainer only when layout
// cannot be measured (e.g. jsdom tests).
const ChartContainer: React.FC<React.ComponentProps<typeof ResponsiveContainer>> = ({ children, ...rest }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ width: number; height: number } | 'fallback' | null>(null);
  const hasRealSizeRef = useRef(false);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const commit = (w: number, h: number) => {
      const rw = Math.floor(w);
      const rh = Math.floor(h);
      if (rw <= 0 || rh <= 0) return;
      hasRealSizeRef.current = true;
      setMeasured((prev) =>
        prev && prev !== 'fallback' && prev.width === rw && prev.height === rh
          ? prev
          : { width: rw, height: rh }
      );
    };

    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      commit(rect.width, rect.height);
    } else {
      // Unmeasurable environment (jsdom) or initially hidden container.
      setMeasured((prev) => prev ?? 'fallback');
    }

    if (typeof ResizeObserver === 'undefined') return;

    let timer: number | null = null;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      // Ignore 0x0 when the kept-alive Dashboard is hidden via display: none.
      if (width <= 0 || height <= 0) return;
      if (!hasRealSizeRef.current) {
        commit(width, height);
        return;
      }
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        commit(width, height);
      }, 180);
    });

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={hostRef} className="w-full h-full min-w-0 min-h-0">
      {measured && measured !== 'fallback' && React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<any>, {
            width: measured.width,
            height: measured.height,
          })
        : measured === 'fallback'
        ? (
          <ResponsiveContainer initialDimension={{ width: 1, height: 1 }} debounce={180} {...rest}>
            {children}
          </ResponsiveContainer>
        )
        : null}
    </div>
  );
};

const CHART_PALETTE = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444'] as const;
const VELOCITY_MARGIN = { top: 10, right: 12, left: -16, bottom: 0 };
const PEAK_AGES_MARGIN = { top: 0, right: 10, left: 0, bottom: 0 };
const AGE_BRACKETS_MARGIN = { top: 0, right: 0, left: -18, bottom: 0 };
const MORTALITY_MARGIN = { top: 10, right: 12, left: -16, bottom: 0 };
const AXIS_TICK = { fill: '#64748b', fontSize: 11 };
const AXIS_TICK_SM = { fill: '#64748b', fontSize: 10 };
const AXIS_TICK_BOLD_SM = { fill: '#64748b', fontSize: 10, fontWeight: 600 };
const TOOLTIP_LINE_CURSOR = { stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 4' };
const TOOLTIP_BAR_CURSOR = { fill: '#f8fafc' };
const AVG_REF_LABEL = { position: 'insideTopLeft' as const, value: 'AVG', fill: '#94a3b8', fontSize: 10, fontWeight: 'bold' };
const VELOCITY_DOT = { r: 3, fill: '#ffffff', stroke: '#007aff', strokeWidth: 2 };
const VELOCITY_ACTIVE_DOT = { r: 6, fill: '#007aff', stroke: '#ffffff', strokeWidth: 2.5 };
const MORTALITY_DOT = { r: 3.5, fill: '#ffffff', stroke: '#f43f5e', strokeWidth: 2 };
const MORTALITY_ACTIVE_DOT = { r: 6, fill: '#f43f5e', stroke: '#ffffff', strokeWidth: 2.5 };

interface DashboardProps {
  setView?: (view: ViewType) => void;
  onCardNavigate?: (view: ViewType, reportSection?: 'masterlist' | 'centenarians' | 'deceased' | 'newly-registered') => void;
}

export interface DashboardHandle {
  /** Revalidate in the background without swapping in the skeleton. */
  refresh: () => void;
}

const formatNumber = (num: number) => num.toLocaleString();

const CELEBRANT_AVATAR_COLORS = [
  'bg-[#EAF8F1] text-[#1E7E52] border-[#D1F2E2]',
  'bg-[#FDF0E9] text-[#C25828] border-[#FBDBCB]',
  'bg-[#EEF0FD] text-[#4F58C8] border-[#DCE0FB]',
  'bg-[#FEF6E6] text-[#A26C16] border-[#FDEBC5]',
  'bg-[#EFF6FF] text-[#2563EB] border-[#DBEAFE]',
  'bg-[#FDF2F8] text-[#DB2777] border-[#FCE7F3]',
];

const getCelebrantInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const getCelebrantColor = (name: string, index: number) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return CELEBRANT_AVATAR_COLORS[(hash + index) % CELEBRANT_AVATAR_COLORS.length];
};

const SimpleTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const firstPayload = payload[0]?.payload;
    const isVelocity = payload[0]?.dataKey === 'total' && firstPayload?.male !== undefined && firstPayload?.female !== undefined;
    return (
      <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-md text-xs">
        <p className="font-bold text-slate-800 mb-1.5">{label}</p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color || entry.stroke || '#007aff' }} />
              {entry.name}
            </span>
            <span className="font-bold text-slate-900 tabular-nums">{formatNumber(Number(entry.value) || 0)}</span>
          </div>
        ))}
        {isVelocity && (
          <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-4 text-[11px] text-slate-500 tabular-nums">
            <span>Female: <strong className="text-rose-600">{formatNumber(firstPayload.female || 0)}</strong></span>
            <span>Male: <strong className="text-blue-600">{formatNumber(firstPayload.male || 0)}</strong></span>
          </div>
        )}
      </div>
    );
  }
  return null;
};

const AnimatedCount: React.FC<{ value: number }> = React.memo(({ value }) => {
  const animated = useCountUp(value || 0);
  return <>{formatNumber(animated)}</>;
});

// Memoized chart sections so asynchronous pending/birthday/bar updates never
// force Recharts SVG trees to re-diff or re-layout mid-animation.
const RegistrationVelocityCard = React.memo<{
  monthlyStats: any[];
  insights: { totalRegistrations: number; avgReg: number; peakMonth: { name: string; total: number } | null } | null;
}>(({ monthlyStats, insights }) => (
  <div
    className="xl:col-span-8 bg-white border border-slate-200 p-6 flex flex-col h-[400px] dashboard-chart-card chart-enter"
    style={{ contain: 'layout paint style' }}
  >
    <div className="flex justify-between items-start mb-6">
      <div>
        <h3 className="text-base font-bold text-slate-900">Registration Velocity</h3>
        <p className="text-xs text-slate-500 mt-1">
          {insights?.peakMonth
            ? `Peak registration in ${insights.peakMonth.name} with ${formatNumber(insights.peakMonth.total)} new ${insights.peakMonth.total === 1 ? 'record' : 'records'} · Avg ${formatNumber(insights.avgReg)}/mo.`
            : 'No registrations recorded for the selected period.'}
        </p>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5"><div className="w-3 h-[2px] rounded-full bg-systemBlue"></div><span className="text-[10px] font-semibold text-slate-600 uppercase">Total Registrations</span></div>
      </div>
    </div>

    <div className="flex-1 w-full min-h-0 min-w-0 chart-anim-area" style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}>
      {(insights?.totalRegistrations ?? 0) === 0 ? (
        <div className="h-full w-full flex flex-col items-center justify-center bg-slate-50 border border-slate-100 text-slate-400 motion-state-in">
          <Users size={24} className="mb-2" />
          <span className="text-xs font-semibold">No registration activity yet</span>
        </div>
      ) : (
        <ChartContainer width="100%" height="100%" minWidth={0} minHeight={0}>
          <AreaChart data={monthlyStats} margin={VELOCITY_MARGIN}>
            <defs>
              <linearGradient id="registrationVelocityGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#007aff" stopOpacity={0.28} />
                <stop offset="65%" stopColor="#007aff" stopOpacity={0.07} />
                <stop offset="100%" stopColor="#007aff" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={AXIS_TICK} dy={10} />
            <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} allowDecimals={false} />
            <RechartsTooltip content={<SimpleTooltip />} cursor={TOOLTIP_LINE_CURSOR} animationDuration={120} animationEasing="ease-out" />
            {(insights?.avgReg ?? 0) > 0 && (
              <ReferenceLine y={insights?.avgReg} stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1.25} label={AVG_REF_LABEL} />
            )}
            <Area
              type="monotone"
              dataKey="total"
              name="Registrations"
              stroke="#007aff"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="url(#registrationVelocityGradient)"
              fillOpacity={1}
              dot={VELOCITY_DOT}
              activeDot={VELOCITY_ACTIVE_DOT}
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartContainer>
      )}
    </div>
  </div>
));

const PeakAgesCard = React.memo<{ peakAges: any[] }>(({ peakAges }) => (
  <div
    className="xl:col-span-4 bg-white border border-slate-200 p-6 flex flex-col h-[400px] dashboard-chart-card chart-enter"
    style={{ contain: 'layout paint style', animationDelay: '60ms' }}
  >
    <h3 className="text-base font-bold text-slate-900">Peak Ages</h3>
    <p className="text-xs text-slate-500 mt-1 mb-6">Most common ages in the registry.</p>

    <div className="flex-1 w-full min-h-0 min-w-0 chart-anim-bars-x" style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}>
      {peakAges.length === 0 ? (
        <div className="h-full w-full flex flex-col items-center justify-center bg-slate-50 border border-slate-100 text-slate-400 motion-state-in">
          <Users size={24} className="mb-2" />
          <span className="text-xs font-semibold">No age data yet</span>
        </div>
      ) : (
        <ChartContainer width="100%" height="100%" minWidth={0} minHeight={0}>
          <BarChart data={peakAges} layout="vertical" margin={PEAK_AGES_MARGIN}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
            <XAxis type="number" axisLine={false} tickLine={false} tick={AXIS_TICK_SM} allowDecimals={false} />
            <YAxis type="category" dataKey="age" axisLine={false} tickLine={false} tick={AXIS_TICK_BOLD_SM} width={30} />
            <RechartsTooltip content={<SimpleTooltip />} cursor={TOOLTIP_BAR_CURSOR} animationDuration={120} animationEasing="ease-out" />
            <Bar dataKey="count" name="Members" barSize={16} radius={[0, 8, 8, 0]} isAnimationActive={false}>
              {peakAges.map((entry: any, index: number) => (
                <Cell key={`peak-${entry.age}`} fill={CHART_PALETTE[index % CHART_PALETTE.length]} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      )}
    </div>
  </div>
));

const AgeBracketsCard = React.memo<{ ageRanges: any[]; hasData: boolean; chartReady: boolean }>(({ ageRanges, hasData, chartReady }) => (
  <div
    className="xl:col-span-5 bg-white border border-slate-200 p-6 flex flex-col h-[320px] dashboard-chart-card chart-enter"
    style={{ contain: 'layout paint style' }}
  >
    <h3 className="text-base font-bold text-slate-900">Demographic Age Brackets</h3>
    <p className="text-xs text-slate-500 mt-1 mb-6">Population sorted by age groups.</p>

    <div className="flex-1 w-full min-h-0 min-w-0 chart-anim-bars-y" style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}>
      {!hasData ? (
        <div className="h-full w-full flex flex-col items-center justify-center bg-slate-50 border border-slate-100 text-slate-400 motion-state-in">
          <Users size={24} className="mb-2" />
          <span className="text-xs font-semibold">No age bracket data yet</span>
        </div>
      ) : !chartReady ? null : (
        <ChartContainer width="100%" height="100%" minWidth={0} minHeight={0}>
          <BarChart data={ageRanges} margin={AGE_BRACKETS_MARGIN}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="range" axisLine={false} tickLine={false} tick={AXIS_TICK_BOLD_SM} dy={10} />
            <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK_SM} allowDecimals={false} />
            <RechartsTooltip content={<SimpleTooltip />} cursor={TOOLTIP_BAR_CURSOR} animationDuration={120} animationEasing="ease-out" />
            <Bar dataKey="count" name="Population" fill="#007aff" barSize={26} radius={[8, 8, 0, 0]} isAnimationActive={false}>
              {ageRanges.map((entry: any, index: number) => (
                <Cell key={`cell-${index}`} fill={CHART_PALETTE[index % CHART_PALETTE.length]} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      )}
    </div>
  </div>
));

const MortalityCard = React.memo<{ monthlyStats: any[]; hasData: boolean; chartReady: boolean }>(({ monthlyStats, hasData, chartReady }) => (
  <div
    className="xl:col-span-4 bg-white border border-slate-200 p-6 flex flex-col h-[320px] min-w-0 dashboard-chart-card chart-enter"
    style={{ minWidth: 0, contain: 'layout paint style', animationDelay: '60ms' }}
  >
    <h3 className="text-base font-bold text-slate-900">Mortality Variance</h3>
    <p className="text-xs text-slate-500 mt-1 mb-6">Historical mortality tracking.</p>

    <div className="flex-1 w-full min-h-0 min-w-0 chart-anim-line" style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}>
      {!hasData ? (
        <div className="h-full w-full flex flex-col items-center justify-center bg-slate-50 border border-slate-100 text-slate-400 motion-state-in">
          <CheckCircle2 size={24} className="mb-2" />
          <span className="text-xs font-semibold">Zero Variance</span>
        </div>
      ) : !chartReady ? null : (
        <ChartContainer width="100%" height="100%" minWidth={0} minHeight={0}>
          <LineChart data={monthlyStats} margin={MORTALITY_MARGIN}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={AXIS_TICK_SM} dy={10} />
            <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK_SM} allowDecimals={false} />
            <RechartsTooltip content={<SimpleTooltip />} cursor={TOOLTIP_LINE_CURSOR} animationDuration={120} animationEasing="ease-out" />
            <Line
              type="monotone"
              dataKey="deceased"
              name="Deceased"
              stroke="#f43f5e"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={MORTALITY_DOT}
              activeDot={MORTALITY_ACTIVE_DOT}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
      )}
    </div>
  </div>
));

const GenderDistributionCard = React.memo<{
  female: number;
  male: number;
  femalePct: number;
  malePct: number;
  barsReady: boolean;
}>(({ female, male, femalePct, malePct, barsReady }) => (
  <div
    className="xl:col-span-3 bg-white border border-slate-200 p-6 flex flex-col h-[320px] dashboard-chart-card"
    style={{ contain: 'layout paint style' }}
  >
    <h3 className="text-base font-bold text-slate-900">Gender Distribution</h3>
    <p className="text-xs text-slate-500 mt-1 mb-6">Absolute count and relative share.</p>

    <div className="flex-1 flex flex-col justify-center">
      <div className="w-full flex flex-col gap-5">
        <div className="flex flex-col">
          <div className="flex justify-between items-end mb-1">
            <span className="text-xs font-semibold text-rose-500 uppercase">Female</span>
            <span className="text-xl font-bold text-slate-900 tabular-nums"><AnimatedCount value={female} /></span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              style={{ transform: `scaleX(${barsReady ? femalePct / 100 : 0})` }}
              className="h-full w-full bg-rose-500 rounded-full dashboard-gender-bar"
            ></div>
          </div>
          <span className="text-[10px] text-slate-400 font-semibold mt-1 text-right">{femalePct.toFixed(1)}%</span>
        </div>

        <div className="flex flex-col mt-2">
          <div className="flex justify-between items-end mb-1">
            <span className="text-xs font-semibold text-systemBlue uppercase">Male</span>
            <span className="text-xl font-bold text-slate-900 tabular-nums"><AnimatedCount value={male} /></span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              style={{ transform: `scaleX(${barsReady ? malePct / 100 : 0})` }}
              className="h-full w-full bg-systemBlue rounded-full dashboard-gender-bar"
            ></div>
          </div>
          <span className="text-[10px] text-slate-400 font-semibold mt-1 text-right">{malePct.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  </div>
));

const GeographicHeatmapCard = React.memo<{
  allBarangayStats: any[];
  selectedBarangay: string;
  barsReady: boolean;
  onToggleBarangay: (name: string) => void;
}>(({ allBarangayStats, selectedBarangay, barsReady, onToggleBarangay }) => (
  <Reveal className="grid grid-cols-1" style={{ contain: 'layout style' }}>
    <div className="bg-white rounded-[24px] border border-slate-200/70 shadow-sm overflow-hidden">
      <div className="px-6 sm:px-8 py-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-xl bg-blue-600 text-white grid place-items-center shadow-sm">
              <MapPin size={16} strokeWidth={2.5} />
            </div>
            <h3 className="text-[15px] font-extrabold tracking-tight text-slate-900">Geographic Heatmap</h3>
            <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[10px] font-bold tracking-widest text-slate-600 uppercase">
              {allBarangayStats.length} Barangays
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0 bg-slate-50 border border-slate-200 rounded-full px-3 py-1.5">
          <span className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">Low</span>
          <div className="h-2 w-28 rounded-full bg-gradient-to-r from-slate-100 via-blue-200 to-blue-600 border border-white shadow-inner" />
          <span className="text-[10px] font-bold tracking-widest text-slate-900 uppercase">High</span>
        </div>
      </div>

      <div className="p-4 sm:p-6 bg-slate-50/40">
        {allBarangayStats.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-slate-500">No barangay data yet.</p>
            <p className="text-xs text-slate-400 mt-1">Records will appear here once registrations are approved.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {allBarangayStats.map((brgy: any, idx: number) => {
              const intensity = Math.max(0, Math.min(1, brgy.intensity || 0));
              const tier = intensity > 0.66 ? 'high' : intensity > 0.32 ? 'mid' : 'low';
              const tierLabel = tier === 'high' ? 'Dense' : tier === 'mid' ? 'Mid' : 'Sparse';
              const isFiltered = selectedBarangay === brgy.name;
              return (
                <button
                  type="button"
                  key={brgy.name}
                  onClick={() => onToggleBarangay(brgy.name)}
                  aria-pressed={isFiltered}
                  title={isFiltered ? `Clear ${brgy.name} filter` : `Filter dashboard by ${brgy.name}`}
                  className={`group relative rounded-2xl border p-4 flex flex-col justify-between text-left min-h-[116px] overflow-hidden transition-[transform,border-color] duration-200 hover:shadow-md hover:-translate-y-0.5 cursor-pointer ${
                    isFiltered ? 'ring-2 ring-offset-2 ring-systemBlue ' : ''
                  }${
                    tier === 'high'
                      ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                      : tier === 'mid'
                      ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                      : 'bg-white border-slate-200 text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <span className={`inline-flex items-center rounded-md border px-1.5 py-1 text-[10px] font-black tracking-widest leading-none ${
                      tier === 'low' ? 'bg-slate-100 border-slate-200 text-slate-500' : 'bg-white/15 border-white/20 text-white'
                    }`}>
                      #{idx + 1}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-1 rounded-md ${tier === 'low' ? 'bg-slate-50 text-slate-400 border border-slate-200' : 'bg-white/10 text-white/80 border border-white/15'}`}>
                      {tierLabel}
                    </span>
                  </div>

                  <div className="mt-3 w-full">
                    <p className={`text-[11px] font-extrabold leading-tight line-clamp-2 uppercase tracking-wide ${tier === 'low' ? 'text-slate-600' : 'text-white/90'}`}>
                      {brgy.name}
                    </p>
                    <p className={`mt-2 text-[22px] font-black tracking-tight leading-none tabular-nums ${tier === 'low' ? 'text-slate-900' : 'text-white'}`}>
                      {formatNumber(brgy.count || 0)}
                    </p>
                    <p className={`text-[10px] font-semibold mt-0.5 ${tier === 'low' ? 'text-slate-400' : 'text-white/65'}`}>
                      {(intensity * 100).toFixed(0)}% density
                    </p>
                  </div>

                  <div className={`absolute bottom-0 left-0 right-0 h-1 overflow-hidden ${tier === 'low' ? 'bg-slate-100' : 'bg-white/15'}`}>
                    <div
                      className={`h-full w-full origin-left transition-transform duration-emphasis ease-out ${tier === 'high' ? 'bg-white' : tier === 'mid' ? 'bg-white/85' : 'bg-blue-500'}`}
                      style={{ transform: `scaleX(${barsReady ? Math.max(0.08, intensity) : 0})` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-6 sm:px-8 py-3 bg-white border-t border-slate-100 flex items-center justify-end text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
          <span className="h-2 w-2 rounded-full bg-blue-600" /> Most dense: {(allBarangayStats[0]?.name || '—')} ({formatNumber(allBarangayStats[0]?.count || 0)})
        </span>
      </div>
    </div>
  </Reveal>
));

const Dashboard = React.forwardRef<DashboardHandle, DashboardProps>(({ setView, onCardNavigate }, ref) => {
  const [selectedBarangay, setSelectedBarangay] = useState('All Barangays');
  const [selectedYear, setSelectedYear] = useState('All Years');
  const barangays = useBarangays();
  const [stats, setStats] = useState<any>(null);
  const [pendingOverride, setPendingOverride] = useState<number | null>(null);
  const [birthdaysData, setBirthdaysData] = useState<{ count: number; date: string; seniors: any[] } | null>(null);
  const [birthdaysLoading, setBirthdaysLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [genderBarsReady, setGenderBarsReady] = useState(false);
  const [tier2Ready, setTier2Ready] = useState(false);
  const fetchIdRef = useRef(0);
  const lastStatsJsonRef = useRef<string | null>(null);

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const startYear = 2024;
    const yearList = ['All Years'];
    for (let y = currentYear; y >= startYear; y--) {
      yearList.push(y.toString());
    }
    return yearList;
  }, []);

  const loadStats = async (silent = false) => {
    // Generation guard: rapid refreshes / filter changes must not let a
    // stale flight overwrite fresh data or clear a newer skeleton.
    const fetchId = ++fetchIdRef.current;
    setError(null);
    if (!silent) {
      setLoading(true);
      setBirthdaysLoading(true);
      setPendingOverride(null);
    }

    // Statistics are the primary view. Show their cards and charts as soon as
    // this request completes instead of waiting for pending/birthday requests.
    seniorsAPI.getStatistics(selectedBarangay, selectedYear)
      .then((data) => {
        if (fetchId !== fetchIdRef.current) return;
        const nextJson = JSON.stringify(data);
        if (!silent || nextJson !== lastStatsJsonRef.current) {
          lastStatsJsonRef.current = nextJson;
          setStats(data);
        }
        setLoading(false);
      })
      .catch((err: any) => {
        if (fetchId !== fetchIdRef.current) return;
        if (err.status !== 401) {
          setError('Failed to load analytical data.');
        }
        setLoading(false);
      });

    // Keep pending count isolated in its own state so resolving it later
    // never clones `stats` or restarts active chart animations mid-flight.
    requestsAPI.getPending(1, 15, { fresh: true })
      .then((pendingData) => {
        if (fetchId !== fetchIdRef.current) return;
        const accuratePendingCount = pendingData.total ?? pendingData.data?.length ?? 0;
        setPendingOverride(accuratePendingCount);
      })
      .catch(() => {
        // The main statistics response remains usable; pending is retried from
        // the dashboard refresh action rather than blocking the whole view.
      });

    seniorsAPI.getBirthdays()
      .then((birthdayRes) => {
        if (fetchId !== fetchIdRef.current) return;
        setBirthdaysData(birthdayRes);
      })
      .catch(() => {
        if (fetchId === fetchIdRef.current) setBirthdaysData(null);
      })
      .finally(() => {
        if (fetchId === fetchIdRef.current) setBirthdaysLoading(false);
      });
  };

  // Filter changes and the retry action keep the original skeleton behavior.
  const fetchStats = () => {
    void loadStats(false);
  };

  useEffect(() => {
    fetchStats();
  }, [selectedBarangay, selectedYear]);

  // App calls this after the crossfade finishes so returning to a kept-alive
  // dashboard revalidates without replacing visible content with a skeleton.
  useImperativeHandle(ref, () => ({
    refresh: () => {
      void loadStats(Boolean(stats));
    },
  }));

  useEffect(() => {
    setGenderBarsReady(false);
  }, [selectedBarangay, selectedYear]);

  useEffect(() => {
    if (!stats || genderBarsReady) return;
    // Start bar sweeps right as the skeleton dissolves so progress fills are
    // visibly smooth instead of completing behind the outgoing skeleton.
    const timer = window.setTimeout(() => setGenderBarsReady(true), DURATION.base);
    return () => window.clearTimeout(timer);
  }, [stats, genderBarsReady]);

  // Spread the 4 Recharts mounts across two animation frames (Tier 1 first,
  // Tier 2 next frame) so initial load doesn't block a single frame building
  // all 4 SVG/Redux chart trees simultaneously.
  useEffect(() => {
    if (!stats || tier2Ready) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setTier2Ready(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [stats, tier2Ready]);

  const celebrants = useMemo(() => {
    if (!birthdaysData?.seniors) return [];
    if (selectedBarangay === 'All Barangays') return birthdaysData.seniors;
    return birthdaysData.seniors.filter((s: any) => s.barangay === selectedBarangay);
  }, [birthdaysData, selectedBarangay]);

  const data = useMemo(() => {
    if (!stats) return null;
    const fallbackCentenarians = stats.centenarians || 0;
    return {
      // "Active Registry" counts living/active member seniors only (excludes
      // deceased, deleted/archived, and pending/non-active records). Admin/staff
      // accounts are not part of the seniors registry.
      totalMembers: stats.active || 0,
      totalDeceased: stats.deceased || 0,
      pendingApps: stats.pending || 0,
      centenarians: stats.centenarians || 0,
      monthlyStats: Array.isArray(stats.monthlyStats) ? stats.monthlyStats.map((item: any) => ({
        name: item.name || '',
        total: (Number(item.male) || 0) + (Number(item.female) || 0),
        male: Number(item.male) || 0,
        female: Number(item.female) || 0,
        deceased: Number(item.deceased) || 0,
        pending: Number(item.pending) || 0,
        centenarians: item.centenarians !== undefined ? Number(item.centenarians) || 0 : fallbackCentenarians,
      })) : [],
      ageRanges: Array.isArray(stats.ageRanges) ? stats.ageRanges : [],
      genders: Array.isArray(stats.genders) ? stats.genders : [],
      topBarangays: Array.isArray(stats.topBarangays) ? stats.topBarangays : [],
      topAges: Array.isArray(stats.topAges) ? stats.topAges : [],
      allBarangayStats: Array.isArray(stats.allBarangayStats) ? stats.allBarangayStats : []
    };
  }, [stats]);

  const insights = useMemo(() => {
    if (!data) return null;
    const totalRegistrations = data.monthlyStats.reduce((sum: number, m: any) => sum + m.total, 0);
    const currentYearStr = String(new Date().getFullYear());
    const denominator =
      selectedYear === currentYearStr
        ? Math.max(1, new Date().getMonth() + 1)
        : Math.max(1, data.monthlyStats.length);
    const avgReg = totalRegistrations > 0 ? Math.round(totalRegistrations / denominator) : 0;

    let peakMonth: { name: string; total: number } | null = null;
    data.monthlyStats.forEach((m: any) => {
      if (m.total > (peakMonth?.total ?? 0)) {
        peakMonth = { name: m.name, total: m.total };
      }
    });

    return { totalRegistrations, avgReg, peakMonth };
  }, [data, selectedYear]);

  const peakAges = useMemo(() => {
    if (!data) return [];
    return [...(data.topAges || [])]
      .sort((a: any, b: any) => ((b.count || 0) - (a.count || 0)) || ((a.age || 0) - (b.age || 0)))
      .slice(0, 10);
  }, [data]);

  const hasAgeBracketData = useMemo(
    () => Boolean(data?.ageRanges?.some((b: any) => (b.count || 0) > 0)),
    [data]
  );

  const hasMortalityData = useMemo(
    () => Boolean(data && (data.totalDeceased > 0 || data.monthlyStats.some((m: any) => m.deceased > 0))),
    [data]
  );

  // Gender totals drive both the counting numbers and the animated bars.
  const genderTotals = useMemo(() => {
    let male = 0;
    let female = 0;
    (data?.genders || []).forEach((entry: any) => {
      const value = Number(entry.value) || 0;
      const label = String(entry.name || '').trim().toLowerCase();
      if (label === 'male' || label === 'm') male += value;
      else if (label === 'female' || label === 'f') female += value;
    });
    const total = male + female || 1;
    return {
      male,
      female,
      malePct: (male / total) * 100,
      femalePct: (female / total) * 100,
    };
  }, [data]);

  const navigateMasterlist = useMemo(
    () => () => onCardNavigate?.(ViewType.FINAL_REPORT, 'masterlist'),
    [onCardNavigate]
  );
  const navigateApproval = useMemo(
    () => () => onCardNavigate?.(ViewType.APPROVAL),
    [onCardNavigate]
  );
  const navigateCentenarians = useMemo(
    () => () => onCardNavigate?.(ViewType.FINAL_REPORT, 'centenarians'),
    [onCardNavigate]
  );
  const navigateDeceased = useMemo(
    () => () => onCardNavigate?.(ViewType.FINAL_REPORT, 'deceased'),
    [onCardNavigate]
  );
  const handleToggleBarangay = useCallback((name: string) => {
    setSelectedBarangay((prev) => (prev === name ? 'All Barangays' : name));
  }, []);

  if (error && !stats) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] border border-slate-200 bg-white p-8 text-center mt-8 motion-state-in rounded-2xl">
        <AlertCircle size={40} className="text-slate-400 mb-4" />
        <h3 className="text-lg font-semibold text-slate-900 mb-2">Service Disruption</h3>
        <p className="text-sm text-slate-500 mb-6">Unable to retrieve data from the analytical engine.</p>
        <button onClick={fetchStats} className="bg-white border border-slate-200 px-6 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2">
          <RefreshCw size={16} /> Retry Connection
        </button>
      </div>
    );
  }

  const isDataLoading = loading || !data;
  return (
    <TransitionWrapper isLoading={isDataLoading} skeleton={<DashboardSkeleton />} animateContent={false}>
      {!isDataLoading && (
        <div className="space-y-6 pb-16 bg-[#f8fafc] min-h-screen min-w-0 w-full" style={{ minWidth: 0 }}>
      
      {/* Utility / Control Bar */}
      <div className="flex items-center justify-end gap-3 mb-2">
        <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors">
          <CalendarIcon size={14} className="text-slate-500" />
          <select value={selectedYear} aria-label="Filter by year" onChange={(e) => setSelectedYear(e.target.value)} className="text-xs font-semibold text-slate-700 outline-none bg-transparent cursor-pointer">
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors">
          <MapPin size={14} className="text-slate-500" />
          <select value={selectedBarangay} aria-label="Filter by barangay" onChange={(e) => setSelectedBarangay(e.target.value)} className="text-xs font-semibold text-slate-700 outline-none bg-transparent cursor-pointer w-full min-w-[120px]">
            <option value="All Barangays">All Barangays</option>
            {barangays.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 motion-stagger">
        <KPICard 
          title="Active Registry" 
          value={formatNumber(data.totalMembers)}
          rawValue={data.totalMembers} 
          icon={Users}
          statusLabel="Updated Just Now"
          data={data.monthlyStats}
          dataKey="total"
          onClick={navigateMasterlist}
          animationDelay={140}
        />
        <KPICard 
          title="Pending Verification" 
          value={formatNumber(pendingOverride ?? data.pendingApps)}
          rawValue={pendingOverride ?? data.pendingApps} 
          icon={ClipboardList}
          statusLabel="Requires Action"
          data={data.monthlyStats}
          dataKey="pending"
          onClick={navigateApproval}
          iconClass="text-amber-500"
          chartColor="#f59e0b"
          animationDelay={200}
        />
        <KPICard 
          title="Centenarians" 
          value={formatNumber(data.centenarians)} 
          rawValue={data.centenarians}
          data={data.monthlyStats}
          dataKey="centenarians"
          icon={Award}
          statusLabel="Verified DB"
          onClick={navigateCentenarians}
          iconClass="text-purple-500"
          chartColor="#a855f7"
          animationDelay={260}
        />
        <KPICard 
          title="Mortality Index" 
          value={formatNumber(data.totalDeceased)}
          rawValue={data.totalDeceased}
          icon={UserX}
          statusLabel="Synchronized"
          data={data.monthlyStats}
          dataKey="deceased"
          onClick={navigateDeceased}
          iconClass="text-rose-500"
          chartColor="#f43f5e"
          animationDelay={320}
        />
      </div>

      {/* Asymmetrical Layout - Tier 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <RegistrationVelocityCard monthlyStats={data.monthlyStats} insights={insights} />
        <PeakAgesCard peakAges={peakAges} />
      </div>

      {/* Asymmetrical Layout - Tier 2 */}
      <Reveal className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <GenderDistributionCard
          female={genderTotals.female}
          male={genderTotals.male}
          femalePct={genderTotals.femalePct}
          malePct={genderTotals.malePct}
          barsReady={genderBarsReady}
        />

        <AgeBracketsCard ageRanges={data.ageRanges} hasData={hasAgeBracketData} chartReady={tier2Ready} />
        <MortalityCard monthlyStats={data.monthlyStats} hasData={hasMortalityData} chartReady={tier2Ready} />

      </Reveal>

      {/* Full Width Grid Bottom */}
      <GeographicHeatmapCard
        allBarangayStats={data.allBarangayStats || []}
        selectedBarangay={selectedBarangay}
        barsReady={genderBarsReady}
        onToggleBarangay={handleToggleBarangay}
      />

      {/* Birthday Celebrants Collection (Lowest, below Geographic Heatmap) */}
      <Reveal
        className="grid grid-cols-1"
        style={{ contain: 'layout style' }}
      >
        <div className="bg-white rounded-[24px] border border-slate-200/70 shadow-sm overflow-hidden">
          <div className="px-6 sm:px-8 py-6 border-b border-slate-100 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-xl bg-blue-600 text-white grid place-items-center shadow-sm">
                <Cake size={16} strokeWidth={2.5} />
              </div>
              <h3 className="text-[15px] font-extrabold tracking-tight text-slate-900">Today's Birthday Celebrants</h3>
              <TransitionWrapper
                isLoading={birthdaysLoading}
                animateContent={false}
                className="!w-auto inline-flex"
                skeleton={<Skeleton.Badge className="w-28 h-[25px] rounded-full shrink-0" />}
              >
                <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[10px] font-bold tracking-widest text-slate-600 uppercase whitespace-nowrap">
                  {celebrants.length} {celebrants.length === 1 ? 'Celebrant' : 'Celebrants'}{selectedBarangay !== 'All Barangays' ? ` (${selectedBarangay})` : ''}
                </span>
              </TransitionWrapper>
            </div>
          </div>

          <div className="p-4 sm:p-6 bg-slate-50/40">
            <TransitionWrapper
              isLoading={birthdaysLoading}
              animateContent={false}
              subtleRise
              skeleton={<BirthdayCelebrantsSkeleton count={4} />}
            >
              {celebrants.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
                  <Cake size={28} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-500">No birthdays today.</p>
                  <p className="text-xs text-slate-400 mt-1">
                    No registered seniors in {selectedBarangay === 'All Barangays' ? 'the municipality' : selectedBarangay} are celebrating their birthday on this date.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {celebrants.map((senior: any, idx: number) => {
                    const displayName = senior.fullName || senior.name || [senior.firstName, senior.middleName, senior.lastName, senior.extensionName].filter(Boolean).join(' ');
                    const initials = getCelebrantInitials(displayName);
                    const avatarColor = getCelebrantColor(displayName, idx);
                    const isMale = (senior.sex || senior.gender || '').toLowerCase().startsWith('m');

                    return (
                      <div
                        key={senior.id || senior.oscaId || idx}
                        className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 flex items-center justify-between gap-4 shadow-xs hover:border-slate-300 hover:-translate-y-0.5 hover:shadow-md transition-[transform,border-color] duration-200 ease-out min-w-0"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          {senior.idPhoto || senior.profilePhotoPath ? (
                            <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 border border-slate-200 shadow-2xs">
                              <ProfilePhoto
                                src={senior.idPhoto || senior.profilePhotoPath}
                                name={displayName}
                                fallback={
                                  <div className={`w-full h-full rounded-full flex items-center justify-center font-extrabold text-sm ${avatarColor}`}>
                                    {initials}
                                  </div>
                                }
                              />
                            </div>
                          ) : (
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center font-extrabold text-sm shrink-0 border ${avatarColor} shadow-2xs`}>
                              {initials}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <h4 className="font-extrabold text-[13px] text-slate-900 tracking-tight leading-snug uppercase truncate">
                              {displayName}
                            </h4>
                            <p className="text-[11px] font-semibold text-slate-400 mt-0.5 truncate tabular-nums">
                              OSCA #{senior.oscaId || 'N/A'}
                            </p>
                            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-400 mt-0.5 truncate">
                              <MapPin size={11} className="text-slate-400 shrink-0" />
                              <span>Brgy. {senior.barangay}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FEF5EA] border border-[#FDE5CA] text-[#B85D19] font-bold text-[11px] whitespace-nowrap shadow-2xs">
                            <Cake size={13} className="text-[#C25828]" strokeWidth={2.5} />
                            <span>{senior.age} today</span>
                          </span>

                          {isMale ? (
                            <span className="px-2.5 py-1.5 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-[#2563EB] font-extrabold text-[10px] tracking-wider uppercase whitespace-nowrap">
                              MALE
                            </span>
                          ) : (
                            <span className="px-2.5 py-1.5 rounded-full bg-[#FDF2F8] border border-[#FCE7F3] text-[#DB2777] font-extrabold text-[10px] tracking-wider uppercase whitespace-nowrap">
                              FEMALE
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </TransitionWrapper>
          </div>

          <div className="px-6 sm:px-8 py-3 bg-white border-t border-slate-100 flex items-center justify-end text-[11px] text-slate-500">
            <TransitionWrapper
              isLoading={birthdaysLoading}
              animateContent={false}
              className="!w-auto inline-flex"
              skeleton={
                <div className="inline-flex items-center gap-1.5">
                  <Skeleton.Circle className="h-3 w-3" />
                  <Skeleton.Text className="w-40 h-[16.5px] rounded-sm" />
                </div>
              }
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                <Cake size={13} className="text-amber-500" /> {celebrants.length} total celebrant{celebrants.length !== 1 ? 's' : ''} today
              </span>
            </TransitionWrapper>
          </div>
        </div>
      </Reveal>

    </div>
      )}
    </TransitionWrapper>
  );
});

Dashboard.displayName = 'Dashboard';

export default Dashboard;
