import React from 'react';
import { Cake, MapPin } from 'lucide-react';
import TransitionWrapper from '../../components/TransitionWrapper';
import Skeleton from '../../components/Skeleton';
import { BirthdayCelebrantsSkeleton } from '../../components/skeletons';
import { ProfilePhoto } from './ProfilePhoto';

export interface BirthdayGreetingStatus {
  greeted: boolean;
  giftGiven: boolean;
  notes?: string | null;
  greetedAt?: string | null;
}

export interface BirthdayCelebrant {
  id: number | string;
  oscaId?: string | null;
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
  extensionName?: string | null;
  name?: string;
  fullName?: string;
  age?: number | null;
  turningAge?: number | null;
  isToday?: boolean;
  sex?: string | null;
  gender?: string | null;
  barangay?: string | null;
  idPhoto?: string | null;
  profilePhotoPath?: string | null;
  birthMonthDay?: string | null;
  birthYear?: number | null;
  isLeapDayBirthday?: boolean;
  isLeapDayObservedOnFeb28?: boolean;
  hasContact?: boolean;
  maskedContact?: string | null;
  greeting?: BirthdayGreetingStatus;
}

const PRESERVE_UPPER = new Set(['II', 'III', 'IV', 'V', 'VI']);
const LOWER_PARTICLES = new Set(['de', 'del', 'dela', 'la', 'las', 'los', 'ng', 'sa']);

/**
 * Formats uppercase database names into readable Title Case while preserving
 * suffixes (Jr., Sr., III) and common Filipino name particles.
 */
export const formatPersonName = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return 'Unknown Senior';

  return trimmed
    .split(/\s+/)
    .map((word, idx) => {
      const upper = word.toUpperCase();
      if (PRESERVE_UPPER.has(upper)) return upper;
      const lower = word.toLowerCase();
      if (idx > 0 && LOWER_PARTICLES.has(lower)) return lower;
      // Preserve hyphenated words (e.g., Dela-Cruz)
      return lower
        .split('-')
        .map((seg) => (seg ? seg.charAt(0).toUpperCase() + seg.slice(1) : seg))
        .join('-');
    })
    .join(' ');
};

export const CELEBRANT_AVATAR_COLORS = [
  'bg-amber-50 text-amber-700 border-amber-200/80',
  'bg-rose-50 text-rose-700 border-rose-200/80',
  'bg-blue-50 text-blue-700 border-blue-200/80',
  'bg-purple-50 text-purple-700 border-purple-200/80',
  'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  'bg-sky-50 text-sky-700 border-sky-200/80',
] as const;

export const getCelebrantDisplayName = (senior: BirthdayCelebrant): string => {
  const fromFull = (senior.fullName || senior.name || '').trim();
  const raw =
    fromFull ||
    [senior.firstName, senior.middleName, senior.lastName, senior.extensionName]
      .filter(Boolean)
      .join(' ')
      .trim();
  return formatPersonName(raw);
};

/**
 * First + last name initials (e.g. Lucita Gandalera Abad -> LA).
 */
export const getCelebrantInitials = (seniorOrName: BirthdayCelebrant | string): string => {
  if (typeof seniorOrName !== 'string') {
    const first = (seniorOrName.firstName || '').trim();
    const last = (seniorOrName.lastName || '').trim();
    if (first && last) {
      return (first[0] + last[0]).toUpperCase();
    }
    const name = getCelebrantDisplayName(seniorOrName);
    return getCelebrantInitials(name);
  }

  const parts = seniorOrName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const getCelebrantAvatarColor = (name: string, index = 0): string => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return CELEBRANT_AVATAR_COLORS[(hash + index) % CELEBRANT_AVATAR_COLORS.length];
};

export interface BirthdayCelebrantCardProps {
  senior: BirthdayCelebrant;
  index?: number;
  isToday?: boolean;
  onSelectSenior?: (senior: BirthdayCelebrant) => void;
}

export const BirthdayCelebrantCard: React.FC<BirthdayCelebrantCardProps> = React.memo(({
  senior,
  index = 0,
  isToday = true,
  onSelectSenior,
}) => {
  const displayName = getCelebrantDisplayName(senior);
  const initials = getCelebrantInitials(senior);
  const avatarColor = getCelebrantAvatarColor(displayName, index);
  const isMale = (senior.sex || senior.gender || '').toLowerCase().startsWith('m');
  const displayAge = senior.turningAge ?? senior.age;

  const content = (
    <div className="flex items-center justify-between gap-4 w-full min-w-0">
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        {senior.idPhoto || senior.profilePhotoPath ? (
          <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 border border-slate-200">
            <ProfilePhoto
              src={senior.idPhoto || senior.profilePhotoPath || undefined}
              name={displayName}
              fallback={
                <div className={`w-full h-full rounded-full flex items-center justify-center font-semibold text-sm ${avatarColor}`}>
                  {initials}
                </div>
              }
            />
          </div>
        ) : (
          <div className={`w-11 h-11 rounded-full flex items-center justify-center font-semibold text-sm shrink-0 border ${avatarColor}`}>
            {initials}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h4
            title={displayName}
            className="text-[15px] font-medium text-slate-900 leading-snug truncate"
          >
            {displayName}
          </h4>
          <p className="text-[13px] font-normal text-slate-500 leading-relaxed tabular-nums truncate">
            OSCA #{senior.oscaId || 'N/A'}
          </p>
          <div className="flex items-center gap-1.5 text-[13px] font-normal text-slate-600 leading-snug truncate">
            <MapPin size={13} className="text-slate-400 shrink-0" />
            <span className="truncate">Brgy. {senior.barangay || 'N/A'}</span>
          </div>
          {senior.isLeapDayObservedOnFeb28 && (
            <p className="text-[12px] font-medium text-systemBlue mt-1 leading-snug">
              Born Feb 29 · observed Feb 28
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2 shrink-0">
        {displayAge !== null && displayAge !== undefined && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-medium text-[13px] tabular-nums whitespace-nowrap ${
              isToday
                ? 'bg-amber-50 border-amber-200/80 text-amber-800'
                : 'bg-blue-50 border-blue-200/80 text-blue-700'
            }`}
          >
            <Cake size={13} className={isToday ? 'text-amber-500 shrink-0' : 'text-systemBlue shrink-0'} />
            <span>{isToday ? `${displayAge} today` : `Turning ${displayAge}`}</span>
          </span>
        )}

        {isMale ? (
          <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 font-semibold text-[12px] whitespace-nowrap">
            Male
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200/80 text-rose-700 font-semibold text-[12px] whitespace-nowrap">
            Female
          </span>
        )}
      </div>
    </div>
  );

  if (onSelectSenior) {
    return (
      <button
        type="button"
        onClick={() => onSelectSenior(senior)}
        aria-label={`View details for ${displayName}`}
        className="w-full text-left bg-white border border-slate-200 rounded-2xl px-5 py-4 transition-[border-color,background-color,box-shadow] duration-150 hover:border-systemBlue/40 hover:bg-blue-50/20 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue min-w-0 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4 min-w-0">
      {content}
    </div>
  );
});

export interface BirthdayCelebrantsPanelProps {
  title: string;
  count: number;
  countSuffix?: string;
  seniors: BirthdayCelebrant[];
  loading?: boolean;
  skeletonCount?: number;
  isToday?: boolean;
  headerRight?: React.ReactNode;
  toolbar?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  onSelectSenior?: (senior: BirthdayCelebrant) => void;
  className?: string;
}

export const BirthdayCelebrantsPanel: React.FC<BirthdayCelebrantsPanelProps> = ({
  title,
  count,
  countSuffix = '',
  seniors,
  loading = false,
  skeletonCount = 4,
  isToday = true,
  headerRight,
  toolbar,
  footerLeft,
  footerRight,
  emptyTitle = 'No birthdays on this date',
  emptyDescription = 'Select another highlighted date on the calendar to view celebrants.',
  onSelectSenior,
  className = '',
}) => {
  const badgeText = `${count} ${count === 1 ? 'celebrant' : 'celebrants'}${countSuffix}`;

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 overflow-hidden ${className}`}>
      <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-systemBlue text-white grid place-items-center shrink-0">
            <Cake size={17} strokeWidth={2.2} />
          </div>
          <h3 className="text-[18px] font-semibold tracking-tight text-slate-900 leading-snug">
            {title}
          </h3>
          <TransitionWrapper
            isLoading={loading}
            animateContent={false}
            className="!w-auto inline-flex"
            skeleton={<Skeleton.Badge className="w-24 h-6 rounded-full shrink-0" />}
          >
            <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-200/80 px-3 py-0.5 text-[13px] font-semibold text-systemBlue tabular-nums whitespace-nowrap">
              {badgeText}
            </span>
          </TransitionWrapper>
        </div>

        {headerRight && (
          <div className="flex items-center gap-2 shrink-0">{headerRight}</div>
        )}
      </div>

      {toolbar && (
        <div className="px-6 py-4 bg-white border-b border-slate-100">
          {toolbar}
        </div>
      )}

      <div className="p-6 bg-slate-50/40">
        <TransitionWrapper
          isLoading={loading}
          animateContent={false}
          subtleRise
          skeleton={<BirthdayCelebrantsSkeleton count={skeletonCount} />}
        >
          {seniors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
              <Cake size={26} className="mx-auto text-slate-300 mb-3" />
              <p className="text-[15px] font-medium text-slate-800">{emptyTitle}</p>
              <p className="text-[13px] text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                {emptyDescription}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {seniors.map((senior, idx) => (
                <BirthdayCelebrantCard
                  key={senior.id ?? senior.oscaId ?? idx}
                  senior={senior}
                  index={idx}
                  isToday={isToday}
                  onSelectSenior={onSelectSenior}
                />
              ))}
            </div>
          )}
        </TransitionWrapper>
      </div>

      {(footerLeft || footerRight) && (
        <div className="px-6 py-4 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-[13px] text-slate-600">
          <div>{footerLeft}</div>
          <div>{footerRight}</div>
        </div>
      )}
    </div>
  );
};

export default BirthdayCelebrantsPanel;
