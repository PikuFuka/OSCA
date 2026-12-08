import { describe, it, expect } from 'vitest';
import {
  buildHashRoute,
  getDefaultViewForUser,
  parseHashRoute,
  resolveAuthorizedView,
} from './viewRouting';
import { CurrentUser, ViewType } from '../types';

const adminUser: CurrentUser = {
  id: '1',
  name: 'Admin User',
  role: 'Admin',
  barangay: 'All',
  email: 'admin@osca.gov.ph',
};

const staffUser: CurrentUser = {
  id: '2',
  name: 'Staff User',
  role: 'Staff',
  barangay: 'All',
  email: 'staff@osca.gov.ph',
};

const printUser: CurrentUser = {
  id: '3',
  name: 'Print Station',
  role: 'Staff',
  barangay: 'All',
  email: 'print@osca.gov.ph',
};

const seniorUser: CurrentUser = {
  id: '24-0001',
  name: 'Juan Dela Cruz',
  role: 'Senior',
  barangay: 'Anibong',
};

describe('viewRouting', () => {
  it('parses and builds top-level view hash routes', () => {
    expect(parseHashRoute('#/approvals')).toEqual({ view: ViewType.APPROVAL });
    expect(parseHashRoute('#/batch-print')).toEqual({ view: ViewType.BATCH_PRINT });
    expect(parseHashRoute('#/registry')).toEqual({ view: ViewType.MEMBER_REGISTRY });
    expect(parseHashRoute('#/birthdays')).toEqual({ view: ViewType.BIRTHDAY_CALENDAR });
    expect(buildHashRoute({ view: ViewType.APPROVAL })).toBe('#/approvals');
    expect(buildHashRoute({ view: ViewType.BATCH_PRINT })).toBe('#/batch-print');
    expect(buildHashRoute({ view: ViewType.BIRTHDAY_CALENDAR })).toBe('#/birthdays');
  });

  it('parses and builds member deep-link routes', () => {
    expect(parseHashRoute('#/registry/member/24-0001')).toEqual({
      view: ViewType.MEMBER_REGISTRY,
      memberId: '24-0001',
    });
    expect(buildHashRoute({ view: ViewType.MEMBER_REGISTRY, memberId: '24-0001' })).toBe(
      '#/registry/member/24-0001'
    );
  });

  it('parses and builds report section routes', () => {
    expect(parseHashRoute('#/reports/centenarians')).toEqual({
      view: ViewType.FINAL_REPORT,
      reportSection: 'centenarians',
    });
    expect(
      buildHashRoute({ view: ViewType.FINAL_REPORT, reportSection: 'centenarians' })
    ).toBe('#/reports/centenarians');
  });

  it('returns null for empty or unknown hashes', () => {
    expect(parseHashRoute('')).toBeNull();
    expect(parseHashRoute('#/')).toBeNull();
    expect(parseHashRoute('#/non-existent-route')).toBeNull();
  });

  it('enforces role-based authorization when resolving views', () => {
    // Senior cannot visit admin/staff screens
    expect(resolveAuthorizedView(ViewType.BACKUP, seniorUser)).toBe(ViewType.USER_DASHBOARD);
    expect(resolveAuthorizedView(ViewType.MEMBER_REGISTRY, seniorUser)).toBe(
      ViewType.USER_DASHBOARD
    );
    expect(resolveAuthorizedView(ViewType.USER_REVIEW, seniorUser)).toBe(ViewType.USER_REVIEW);

    // Staff cannot visit admin-only screens
    expect(resolveAuthorizedView(ViewType.BACKUP, staffUser)).toBe(ViewType.DASHBOARD);
    expect(resolveAuthorizedView(ViewType.HISTORY, staffUser)).toBe(ViewType.DASHBOARD);
    expect(resolveAuthorizedView(ViewType.BIRTHDAY_CALENDAR, staffUser)).toBe(ViewType.DASHBOARD);
    expect(resolveAuthorizedView(ViewType.APPROVAL, staffUser)).toBe(ViewType.APPROVAL);

    // Print station falls back to Batch Print for unauthorized views
    expect(getDefaultViewForUser(printUser)).toBe(ViewType.BATCH_PRINT);
    expect(resolveAuthorizedView(ViewType.BACKUP, printUser)).toBe(ViewType.BATCH_PRINT);

    // Admin can visit backup, history, and birthday calendar, but not senior portal screens
    expect(resolveAuthorizedView(ViewType.BACKUP, adminUser)).toBe(ViewType.BACKUP);
    expect(resolveAuthorizedView(ViewType.BIRTHDAY_CALENDAR, adminUser)).toBe(ViewType.BIRTHDAY_CALENDAR);
    expect(resolveAuthorizedView(ViewType.USER_DASHBOARD, adminUser)).toBe(ViewType.DASHBOARD);
  });
});
