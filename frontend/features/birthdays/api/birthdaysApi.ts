import { api } from '../../../core/api/client';
import type { BirthdayCelebrant } from '../../../shared/components/BirthdayCelebrantsSection';

export type BirthdayAgeBracket = 'all' | '60-69' | '70-79' | '80+';
export type BirthdaySexFilter = 'all' | 'Male' | 'Female';
export type BirthdaySortOption = 'name_asc' | 'name_desc' | 'barangay_asc' | 'age_desc' | 'age_asc';

export interface BirthdayFilterParams {
  barangay?: string;
  age_bracket?: BirthdayAgeBracket;
  sex?: BirthdaySexFilter;
}

export interface BirthdayMonthSummary {
  totalBirthdays: number;
  daysWithBirthdays: number;
  busiestDay: {
    day: number;
    date: string;
    label: string;
    count: number;
  } | null;
  oldestCelebrant: {
    id: number;
    oscaId: string | null;
    fullName: string;
    barangay: string | null;
    turningAge: number;
    day: number;
    date: string;
    dateLabel: string;
    isLeapDayObservedOnFeb28?: boolean;
  } | null;
}

export interface BirthdayExportRecord {
  id: number;
  fullName: string;
  masterlistFullName: string;
  lastName: string | null;
  firstName: string | null;
  middleName: string | null;
  extensionName: string | null;
  maskedAddress: string;
  barangay: string | null;
  sex: string | null;
  dateOfBirth: string;
  dateOfBirthFormatted: string;
  birthMonth: string;
  birthDay: string;
  birthYear: string;
  turningAge: number;
  maskedContact: string;
  oscaId: string;
  maskedRrn: string;
  maskedNationalId: string;
  pensionStatus: string;
  status: string;
  dateRegistered: string;
  isLeapDayObservedOnFeb28?: boolean;
}

export interface BirthdayExportPreview {
  scope: 'day' | 'month';
  title: string;
  subtitle: string;
  filterSummary: string;
  generatedBy: string;
  generatedAt: string;
  total: number;
  records: BirthdayExportRecord[];
}

export interface BirthdayMonthResponse {
  year: number;
  month: number;
  isLeapYear: boolean;
  daysInMonth: number;
  today: string;
  timezone: string;
  days: Record<string, number>;
  leapDayObservedOnFeb28Count: number;
  summary: BirthdayMonthSummary;
}

export interface BirthdayDayResponse {
  date: string;
  year: number;
  month: number;
  day: number;
  isToday: boolean;
  isLeapYear: boolean;
  label: string;
  fullDateLabel: string;
  totalCount: number;
  filteredCount: number;
  greetedCount: number;
  giftGivenCount: number;
  pagination: {
    currentPage: number;
    lastPage: number;
    perPage: number;
    total: number;
    from: number;
    to: number;
  };
  seniors: BirthdayCelebrant[];
}

export interface UpcomingBirthdayGroup {
  date: string;
  year: number;
  month: number;
  day: number;
  label: string;
  shortLabel: string;
  daysUntil: number;
  isToday: boolean;
  count: number;
  seniors: BirthdayCelebrant[];
}

export interface BirthdayUpcomingResponse {
  days: number;
  today: string;
  totalCount: number;
  groups: UpcomingBirthdayGroup[];
}

const buildFilterQuery = (filters?: BirthdayFilterParams) => {
  const params: Record<string, any> = {};
  if (filters?.barangay && filters.barangay !== 'All Barangays') {
    params.barangay = filters.barangay;
  }
  if (filters?.age_bracket && filters.age_bracket !== 'all') {
    params.age_bracket = filters.age_bracket;
  }
  if (filters?.sex && filters.sex !== 'all') {
    params.sex = filters.sex;
  }
  return params;
};

export const birthdaysAPI = {
  getMonth: async (
    year: number,
    month: number,
    filters?: BirthdayFilterParams,
    signal?: AbortSignal
  ): Promise<BirthdayMonthResponse> => {
    const response = await api.get('/birthdays/month', {
      params: { year, month, ...buildFilterQuery(filters) },
      signal,
    } as any);
    return response.data;
  },

  getDay: async (
    year: number,
    month: number,
    day: number,
    options?: BirthdayFilterParams & {
      search?: string;
      sort?: BirthdaySortOption;
      page?: number;
      per_page?: number;
      all?: boolean;
    },
    signal?: AbortSignal
  ): Promise<BirthdayDayResponse> => {
    const params: Record<string, any> = {
      year,
      month,
      day,
      ...buildFilterQuery(options),
    };
    if (options?.search && options.search.trim()) params.search = options.search.trim();
    if (options?.sort) params.sort = options.sort;
    if (options?.page) params.page = options.page;
    if (options?.per_page) params.per_page = options.per_page;
    if (options?.all) params.all = 1;

    const response = await api.get('/birthdays/day', { params, signal } as any);
    return response.data;
  },

  getUpcoming: async (
    days: 7 | 30 = 7,
    filters?: BirthdayFilterParams,
    signal?: AbortSignal
  ): Promise<BirthdayUpcomingResponse> => {
    const response = await api.get('/birthdays/upcoming', {
      params: { days, ...buildFilterQuery(filters) },
      signal,
    } as any);
    return response.data;
  },

  updateGreeting: async (
    seniorId: number | string,
    payload: {
      year: number;
      greeted?: boolean;
      gift_given?: boolean;
      notes?: string | null;
    }
  ) => {
    const response = await api.patch(`/birthdays/greetings/${seniorId}`, payload);
    return response.data;
  },

  exportExcel: async (options: {
    scope: 'day' | 'month';
    year: number;
    month: number;
    day?: number;
    barangay?: string;
    age_bracket?: BirthdayAgeBracket;
    sex?: BirthdaySexFilter;
    search?: string;
    sort?: BirthdaySortOption;
  }): Promise<{ blob: Blob; filename: string }> => {
    const params: Record<string, any> = {
      scope: options.scope,
      year: options.year,
      month: options.month,
      ...buildFilterQuery(options),
    };
    if (options.scope === 'day' && options.day) params.day = options.day;
    if (options.search && options.search.trim()) params.search = options.search.trim();
    if (options.sort) params.sort = options.sort;

    const response = await api.get('/birthdays/export', {
      params,
      responseType: 'blob',
    });

    const disposition = String(response.headers?.['content-disposition'] || '');
    const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/i);
    const fallbackSlug =
      options.scope === 'day'
        ? `${options.year}-${String(options.month).padStart(2, '0')}-${String(options.day ?? 1).padStart(2, '0')}`
        : `${options.year}-${String(options.month).padStart(2, '0')}`;
    const filename = match?.[1]?.replace(/['"]/g, '') || `Senior-Birthdays-${fallbackSlug}.xlsx`;

    return {
      blob: response.data as Blob,
      filename,
    };
  },

  getExportPreview: async (options: {
    scope: 'day' | 'month';
    year: number;
    month: number;
    day?: number;
    barangay?: string;
    age_bracket?: BirthdayAgeBracket;
    sex?: BirthdaySexFilter;
    search?: string;
    sort?: BirthdaySortOption;
  }): Promise<BirthdayExportPreview> => {
    const params: Record<string, any> = {
      scope: options.scope,
      format: 'json',
      year: options.year,
      month: options.month,
      ...buildFilterQuery(options),
    };
    if (options.scope === 'day' && options.day) params.day = options.day;
    if (options.search && options.search.trim()) params.search = options.search.trim();
    if (options.sort) params.sort = options.sort;

    const response = await api.get('/birthdays/export', { params });
    return response.data;
  },
};

export default birthdaysAPI;
