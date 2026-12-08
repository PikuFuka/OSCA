export const MANILA_TIMEZONE = 'Asia/Manila';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface ManilaDateParts {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
  key: string;   // YYYY-MM-DD
}

export interface CalendarCell {
  key: string;
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
}

export const toDateKey = (year: number, month: number, day: number): string => {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
};

export const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export const getDaysInMonth = (year: number, month: number): number => {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
};

/**
 * Returns today's date in Philippine Time (Asia/Manila) regardless of
 * the browser or OS local timezone, avoiding UTC off-by-one bugs.
 */
export const getManilaToday = (now: Date = new Date()): ManilaDateParts => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(now);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? now.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? now.getMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? now.getDate());
  return {
    year,
    month,
    day,
    key: toDateKey(year, month, day),
  };
};

/**
 * Day of week (0 = Sunday .. 6 = Saturday) for a calendar date using UTC math
 * so local DST/timezone offsets never shift the weekday.
 */
export const getWeekdayOfDate = (year: number, month: number, day: number): number => {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};

/**
 * Builds a Sun–Sat month grid (35 or 42 cells) including leading/trailing padding days.
 */
export const buildMonthGrid = (year: number, month: number): CalendarCell[] => {
  const firstWeekday = getWeekdayOfDate(year, month, 1);
  const daysInCurrent = getDaysInMonth(year, month);

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const daysInPrev = getDaysInMonth(prevYear, prevMonth);

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;

  const cells: CalendarCell[] = [];

  // Leading days from previous month
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const d = daysInPrev - i;
    cells.push({
      key: toDateKey(prevYear, prevMonth, d),
      year: prevYear,
      month: prevMonth,
      day: d,
      inCurrentMonth: false,
    });
  }

  // Days in current month
  for (let d = 1; d <= daysInCurrent; d++) {
    cells.push({
      key: toDateKey(year, month, d),
      year,
      month,
      day: d,
      inCurrentMonth: true,
    });
  }

  // Trailing days to complete the final Saturday
  const totalSlots = cells.length <= 35 ? 35 : 42;
  let nextDay = 1;
  while (cells.length < totalSlots) {
    cells.push({
      key: toDateKey(nextYear, nextMonth, nextDay),
      year: nextYear,
      month: nextMonth,
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay++;
  }

  return cells;
};

export const formatMonthDay = (month: number, day: number): string => {
  const monthName = MONTH_NAMES[month - 1] ?? '';
  return `${monthName} ${day}`;
};

export const formatFullDate = (year: number, month: number, day: number): string => {
  const monthName = MONTH_NAMES[month - 1] ?? '';
  return `${monthName} ${day}, ${year}`;
};

export const formatRelativeCountdown = (daysUntil: number): string => {
  if (daysUntil <= 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  return `In ${daysUntil} days`;
};
