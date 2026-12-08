import { CurrentUser, ViewType } from '../types';

export type ReportSection = 'masterlist' | 'centenarians' | 'deceased' | 'newly-registered';

export interface RouteState {
  view: ViewType;
  reportSection?: ReportSection | null;
  memberId?: string | null;
}

const VALID_REPORT_SECTIONS: ReportSection[] = [
  'masterlist',
  'centenarians',
  'deceased',
  'newly-registered',
];

export const SENIOR_ALLOWED_VIEWS: ViewType[] = [
  ViewType.USER_DASHBOARD,
  ViewType.USER_REVIEW,
  ViewType.ADD_MEMBER,
];

export const ADMIN_ONLY_VIEWS: ViewType[] = [
  ViewType.BIRTHDAY_CALENDAR,
  ViewType.HISTORY,
  ViewType.BACKUP,
  ViewType.ARCHIVE,
];

const VIEW_TO_SLUG: Record<ViewType, string> = {
  [ViewType.DASHBOARD]: 'dashboard',
  [ViewType.APPROVAL]: 'approvals',
  [ViewType.ADD_MEMBER]: 'registration',
  [ViewType.MEMBER_REGISTRY]: 'registry',
  [ViewType.AVAILABLE_IDS]: 'available-ids',
  [ViewType.BIRTHDAY_CALENDAR]: 'birthdays',
  [ViewType.BATCH_PRINT]: 'batch-print',
  [ViewType.FINAL_REPORT]: 'reports',
  [ViewType.ACCOUNT]: 'accounts',
  [ViewType.HISTORY]: 'history',
  [ViewType.BACKUP]: 'backup',
  [ViewType.ARCHIVE]: 'archive',
  [ViewType.USER_DASHBOARD]: 'portal',
  [ViewType.USER_REVIEW]: 'portal-record',
};

const SLUG_TO_VIEW: Record<string, ViewType> = Object.entries(VIEW_TO_SLUG).reduce(
  (acc, [view, slug]) => {
    acc[slug] = view as ViewType;
    return acc;
  },
  {} as Record<string, ViewType>
);

export const parseHashRoute = (rawHash: string): RouteState | null => {
  const cleaned = (rawHash || '').replace(/^#\/?/, '').replace(/\/+$/, '').trim();
  if (!cleaned) return null;

  const segments = cleaned.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const [primary, second, third] = segments;

  // #/registry/member/<id>
  if (primary === 'registry' && second === 'member' && third) {
    try {
      return {
        view: ViewType.MEMBER_REGISTRY,
        memberId: decodeURIComponent(third),
      };
    } catch {
      return { view: ViewType.MEMBER_REGISTRY, memberId: third };
    }
  }

  // #/reports/<section>
  if (primary === 'reports' && second && VALID_REPORT_SECTIONS.includes(second as ReportSection)) {
    return {
      view: ViewType.FINAL_REPORT,
      reportSection: second as ReportSection,
    };
  }

  const matchedView = SLUG_TO_VIEW[primary.toLowerCase()];
  if (!matchedView) return null;

  return { view: matchedView };
};

export const buildHashRoute = (state: RouteState): string => {
  if (state.view === ViewType.MEMBER_REGISTRY && state.memberId) {
    return `#/registry/member/${encodeURIComponent(state.memberId)}`;
  }
  if (
    state.view === ViewType.FINAL_REPORT &&
    state.reportSection &&
    VALID_REPORT_SECTIONS.includes(state.reportSection)
  ) {
    return `#/reports/${state.reportSection}`;
  }
  const slug = VIEW_TO_SLUG[state.view] || 'dashboard';
  return `#/${slug}`;
};

export const getDefaultViewForUser = (user: CurrentUser): ViewType => {
  if (user.role === 'Senior') return ViewType.USER_DASHBOARD;
  if (user.email === 'print@osca.gov.ph') return ViewType.BATCH_PRINT;
  return ViewType.DASHBOARD;
};

export const resolveAuthorizedView = (view: ViewType, user: CurrentUser | null): ViewType => {
  if (!user) return view;

  if (user.role === 'Senior') {
    return SENIOR_ALLOWED_VIEWS.includes(view) ? view : ViewType.USER_DASHBOARD;
  }

  if (view === ViewType.USER_DASHBOARD || view === ViewType.USER_REVIEW) {
    return getDefaultViewForUser(user);
  }

  if (user.role === 'Staff' && ADMIN_ONLY_VIEWS.includes(view)) {
    return getDefaultViewForUser(user);
  }

  return view;
};
