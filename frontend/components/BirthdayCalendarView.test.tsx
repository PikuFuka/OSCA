import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BirthdayCalendarView from './BirthdayCalendarView';
import { CurrentUser } from '../types';
import { birthdaysAPI, seniorsAPI } from '../services/api';
import {
  formatPersonName,
  getCelebrantInitials,
} from '../shared/components/BirthdayCelebrantsSection';
import { buildMonthGrid, isLeapYear } from '../features/birthdays/utils/manilaDate';

vi.mock('../services/api', () => ({
  seniorsAPI: {
    getBarangays: vi.fn(),
    getById: vi.fn(),
  },
  birthdaysAPI: {
    getMonth: vi.fn(),
    getDay: vi.fn(),
    getUpcoming: vi.fn(),
    updateGreeting: vi.fn(),
    exportExcel: vi.fn(),
    getExportPreview: vi.fn(),
  },
}));

const adminUser: CurrentUser = {
  id: '1',
  name: 'Admin User',
  role: 'Admin',
  barangay: 'Municipal Hall',
  email: 'admin@osca.gov.ph',
};

const sampleMarchMonth = {
  year: 2026,
  month: 3,
  isLeapYear: false,
  daysInMonth: 31,
  today: '2026-03-11',
  timezone: 'Asia/Manila',
  days: { '11': 32, '15': 2 },
  leapDayObservedOnFeb28Count: 0,
  summary: {
    totalBirthdays: 34,
    daysWithBirthdays: 2,
    busiestDay: { day: 11, date: '2026-03-11', label: 'March 11', count: 32 },
    oldestCelebrant: {
      id: 15,
      oscaId: 'BCAL-M11-015',
      fullName: 'TERESITA CRUZ GOMEZ',
      barangay: 'Maulawin',
      turningAge: 101,
      day: 11,
      date: '2026-03-11',
      dateLabel: 'March 11',
    },
  },
};

const sampleDayMarch11 = {
  date: '2026-03-11',
  year: 2026,
  month: 3,
  day: 11,
  isToday: true,
  isLeapYear: false,
  label: 'March 11',
  fullDateLabel: 'March 11, 2026',
  totalCount: 32,
  filteredCount: 32,
  greetedCount: 0,
  giftGivenCount: 0,
  pagination: {
    currentPage: 1,
    lastPage: 3,
    perPage: 12,
    total: 32,
    from: 1,
    to: 12,
  },
  seniors: [
    {
      id: 1,
      oscaId: '687',
      firstName: 'LUCITA',
      middleName: 'GANDALERA',
      lastName: 'ABAD',
      name: 'LUCITA GANDALERA ABAD',
      fullName: 'LUCITA GANDALERA ABAD',
      age: 74,
      turningAge: 74,
      isToday: true,
      sex: 'Female',
      gender: 'Female',
      barangay: 'Maulawin',
      birthMonthDay: 'Mar 11',
      isLeapDayBirthday: false,
      isLeapDayObservedOnFeb28: false,
      hasContact: true,
      maskedContact: '0917-****-89',
    },
    {
      id: 2,
      oscaId: '4355',
      firstName: 'JIMMY',
      middleName: 'ENRIQUEZ',
      lastName: 'ALMONTERO',
      name: 'JIMMY ENRIQUEZ ALMONTERO',
      fullName: 'JIMMY ENRIQUEZ ALMONTERO',
      age: 80,
      turningAge: 80,
      isToday: true,
      sex: 'Male',
      gender: 'Male',
      barangay: 'Dingin',
      birthMonthDay: 'Mar 11',
      isLeapDayBirthday: false,
      isLeapDayObservedOnFeb28: false,
      hasContact: true,
      maskedContact: '0918-****-12',
    },
  ],
};

const sampleUpcoming = {
  days: 7,
  today: '2026-03-11',
  totalCount: 2,
  groups: [
    {
      date: '2026-03-11',
      year: 2026,
      month: 3,
      day: 11,
      label: 'March 11',
      shortLabel: 'Mar 11',
      daysUntil: 0,
      isToday: true,
      count: 2,
      seniors: sampleDayMarch11.seniors,
    },
  ],
};

describe('BirthdayCalendar utilities', () => {
  it('computes first + last name initials and formats names in readable title case', () => {
    expect(getCelebrantInitials({ id: 1, firstName: 'Lucita', middleName: 'Gandalera', lastName: 'Abad' })).toBe('LA');
    expect(getCelebrantInitials('Jimmy Enriquez Almontero')).toBe('JA');
    expect(formatPersonName('LUCITA GANDALERA ABAD')).toBe('Lucita Gandalera Abad');
    expect(formatPersonName('JUAN DELA CRUZ III')).toBe('Juan dela Cruz III');
  });

  it('builds a valid Sun–Sat month grid and detects leap years', () => {
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2028)).toBe(true);
    const feb2026 = buildMonthGrid(2026, 2);
    expect(feb2026.length % 7).toBe(0);
    expect(feb2026.filter((c) => c.inCurrentMonth).length).toBe(28);
    const feb2028 = buildMonthGrid(2028, 2);
    expect(feb2028.filter((c) => c.inCurrentMonth).length).toBe(29);
  });
});

describe('BirthdayCalendarView', () => {
  beforeEach(() => {
    vi.mocked(seniorsAPI.getBarangays).mockResolvedValue(['Anibong', 'Dingin', 'Maulawin']);
    vi.mocked(seniorsAPI.getById).mockResolvedValue({
      id: 1,
      oscaId: '687',
      firstName: 'Lucita',
      middleName: 'Gandalera',
      lastName: 'Abad',
      sex: 'Female',
      age: 74,
      status: 'Active',
      dateOfBirth: '1952-03-11',
      placeOfBirth: 'Pagsanjan, Laguna',
      pensionStatus: 'Indigent',
      joinedDate: 'Jan 10, 2024',
      barangay: 'Maulawin',
      streetAddress: '45 Rizal St., Maulawin',
      contactNumber: '09171234589',
      emergencyName: 'Pedro Abad',
      emergencyContact: '09189991122',
      familyMembers: [],
    } as any);
    vi.mocked(birthdaysAPI.getMonth).mockResolvedValue(sampleMarchMonth as any);
    vi.mocked(birthdaysAPI.getDay).mockResolvedValue(sampleDayMarch11 as any);
    vi.mocked(birthdaysAPI.getUpcoming).mockResolvedValue(sampleUpcoming as any);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('shows the full BirthdayCalendarSkeleton while initial data is loading', async () => {
    let resolveMonth: (value: any) => void = () => {};
    let resolveUpcoming: (value: any) => void = () => {};
    vi.mocked(birthdaysAPI.getMonth).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveMonth = resolve;
      }) as any
    );
    vi.mocked(birthdaysAPI.getUpcoming).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUpcoming = resolve;
      }) as any
    );

    const { container } = render(<BirthdayCalendarView currentUser={adminUser} notify={vi.fn()} />);

    // Full skeleton layer is active and no real calendar grid or redundant page title is mounted yet
    expect(container.querySelector('.transition-skeleton-layer--active')).toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.queryByText('Senior Birthday Calendar')).not.toBeInTheDocument();

    resolveMonth(sampleMarchMonth);
    resolveUpcoming(sampleUpcoming);

    expect(await screen.findByText('Teresita Cruz Gomez')).toBeInTheDocument();
    expect(screen.getByRole('grid')).toBeInTheDocument();
  }, 15000);

  it('renders 3 summary cards (no Milestones), title-case names, and opens inline Senior Info modal', async () => {
    const notify = vi.fn();

    render(<BirthdayCalendarView currentUser={adminUser} notify={notify} />);

    // 3 summary cards present, Milestones removed
    expect(await screen.findByText('Teresita Cruz Gomez')).toBeInTheDocument();
    expect(await screen.findByText('34', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByText(/Milestones/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Active only/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 greeted/i)).not.toBeInTheDocument();

    // Shared celebrant cards with Title Case names, OSCA #, Brgy., age & sex pills
    const lucitaBtn = await screen.findByRole('button', { name: /View details for Lucita Gandalera Abad/i });
    expect(lucitaBtn).toHaveTextContent('LA');
    expect(lucitaBtn).toHaveTextContent('Lucita Gandalera Abad');
    expect(lucitaBtn).toHaveTextContent('OSCA #687');
    expect(lucitaBtn).toHaveTextContent('Brgy. Maulawin');
    expect(lucitaBtn).toHaveTextContent('Female');

    // Clicking card opens inline Senior Info modal (no redirect)
    fireEvent.click(lucitaBtn);
    await waitFor(() => {
      expect(seniorsAPI.getById).toHaveBeenCalledWith(1);
    });
    expect(await screen.findByText('Personal Information')).toBeInTheDocument();
    expect(screen.getByText('0917-*****-89')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reveal details/i }));
    expect(screen.getByText('09171234589')).toBeInTheDocument();
  }, 15000);

  it('switches to non-today Feb 28 with Feb 29 observation note and makes adjacent-month dates non-clickable', async () => {
    const notify = vi.fn();
    render(<BirthdayCalendarView currentUser={adminUser} notify={notify} />);
    await screen.findByText('Teresita Cruz Gomez');

    // Adjacent-month cells are non-clickable divs (aria-disabled="true")
    const disabledCells = screen.getAllByRole('gridcell').filter((el) => el.getAttribute('aria-disabled') === 'true');
    expect(disabledCells.length).toBeGreaterThan(0);
    disabledCells.forEach((cell) => {
      expect(cell.tagName).toBe('DIV');
    });

    vi.mocked(birthdaysAPI.getMonth).mockResolvedValueOnce({
      year: 2026,
      month: 2,
      isLeapYear: false,
      daysInMonth: 28,
      today: '2026-03-11',
      timezone: 'Asia/Manila',
      days: { '28': 1 },
      leapDayObservedOnFeb28Count: 1,
      summary: {
        totalBirthdays: 1,
        daysWithBirthdays: 1,
        busiestDay: { day: 28, date: '2026-02-28', label: 'February 28', count: 1 },
        oldestCelebrant: null,
      },
    } as any);

    vi.mocked(birthdaysAPI.getDay).mockResolvedValueOnce({
      ...sampleDayMarch11,
      date: '2026-02-28',
      year: 2026,
      month: 2,
      day: 28,
      isToday: false,
      label: 'February 28',
      fullDateLabel: 'February 28, 2026',
      totalCount: 1,
      filteredCount: 1,
      pagination: { currentPage: 1, lastPage: 1, perPage: 12, total: 1, from: 1, to: 1 },
      seniors: [
        {
          id: 99,
          oscaId: 'BCAL-L29-003',
          firstName: 'LEONOR',
          middleName: 'CRUZ',
          lastName: 'DOMINGO',
          fullName: 'LEONOR CRUZ DOMINGO',
          age: 70,
          turningAge: 70,
          isToday: false,
          sex: 'Female',
          barangay: 'Maulawin',
          birthMonthDay: 'Feb 29',
          isLeapDayBirthday: true,
          isLeapDayObservedOnFeb28: true,
        },
      ],
    } as any);

    fireEvent.change(screen.getByLabelText('Select month'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Select year'), { target: { value: '2026' } });

    const feb28Cell = await screen.findByRole('gridcell', { name: /February 28, 2026, 1 birthday/i });
    fireEvent.click(feb28Cell);

    expect(await screen.findByText('Birthday Celebrants – February 28')).toBeInTheDocument();
    expect(screen.getByText('Turning 70')).toBeInTheDocument();
    expect(screen.getByText(/Born Feb 29 · observed Feb 28/i)).toBeInTheDocument();
  }, 15000);

  it('opens Filters dropdown next to Export, applies active chips with Clear filters, and toggles Upcoming 7d/30d', async () => {
    const notify = vi.fn();
    render(<BirthdayCalendarView currentUser={adminUser} notify={notify} />);
    await screen.findByText('Teresita Cruz Gomez');

    // Filters dropdown button sits right beside Export
    const filtersButton = screen.getByRole('button', { name: /Filters/i });
    expect(screen.getByRole('button', { name: /Export/i })).toBeInTheDocument();
    fireEvent.click(filtersButton);

    fireEvent.change(await screen.findByLabelText('Filter by age bracket'), { target: { value: '80+' } });
    expect(await screen.findByText('1 filter active')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove age filter 80\+/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }));
    await waitFor(() => {
      expect(screen.queryByText('1 filter active')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '30d' }));
    await waitFor(() => {
      expect(birthdaysAPI.getUpcoming).toHaveBeenCalledWith(30, expect.any(Object));
    });
  }, 15000);

  it('includes a Signature column in the printable birthday PDF table', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    vi.mocked(birthdaysAPI.getExportPreview).mockResolvedValueOnce({
      scope: 'day',
      title: 'SENIOR CITIZENS BIRTHDAY CELEBRANTS - MARCH 11, 2026',
      subtitle: 'March 11, 2026',
      filterSummary: 'All Barangays · All Ages · All Sexes',
      generatedBy: 'Admin User',
      generatedAt: 'March 11, 2026 09:00 AM',
      total: 1,
      records: [
        {
          id: 1,
          fullName: 'LUCITA GANDALERA ABAD',
          masterlistFullName: 'ABAD, LUCITA GANDALERA',
          lastName: 'ABAD',
          firstName: 'LUCITA',
          middleName: 'GANDALERA',
          extensionName: '',
          maskedAddress: 'Brgy. Maulawin',
          barangay: 'Maulawin',
          sex: 'Female',
          dateOfBirth: '1952-03-11',
          dateOfBirthFormatted: 'Mar 11, 1952',
          birthMonth: '03',
          birthDay: '11',
          birthYear: '1952',
          turningAge: 74,
          maskedContact: '0917-*****-89',
          oscaId: '687',
          maskedRrn: 'RRN-***-12',
          maskedNationalId: '',
          pensionStatus: 'Indigent',
          status: 'Active',
          dateRegistered: '2024-01-10',
          isLeapDayObservedOnFeb28: false,
        },
      ],
    });

    try {
      render(<BirthdayCalendarView currentUser={adminUser} notify={vi.fn()} />);
      await screen.findByText('Teresita Cruz Gomez');

      fireEvent.click(screen.getByRole('button', { name: /Export/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Print Day \(PDF\)/i }));

      expect(await screen.findByRole('columnheader', { name: 'Signature' })).toBeInTheDocument();
      expect(screen.getByLabelText('Signature space')).toBeInTheDocument();
    } finally {
      printSpy.mockRestore();
    }
  }, 15000);
});
