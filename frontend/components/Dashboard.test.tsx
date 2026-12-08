import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import Dashboard, { DashboardHandle } from './Dashboard';
import { seniorsAPI, requestsAPI } from '../services/api';

vi.mock('../services/api', () => ({
  seniorsAPI: {
    getStatistics: vi.fn(),
    getBirthdays: vi.fn(),
  },
  requestsAPI: {
    getPending: vi.fn(),
  },
}));

// jsdom cannot measure layout, so recharts' ResponsiveContainer renders
// nothing — give charts a fixed size like a real viewport would.
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => (
      <div style={{ width: 800, height: 400 }}>
        {React.cloneElement(children as React.ReactElement<any>, { width: 800, height: 400 })}
      </div>
    ),
  };
});

// Instant counter (skips the 900ms animation) so assertions don't race it.
vi.mock('../utils/useCountUp', () => ({
  useCountUp: (target: number) => target,
}));

// jsdom lacks these browser APIs used by charts/animations.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    window.setTimeout(() => cb(performance.now()), 0);
    return 0;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const statsPayload = {
  total: 10,
  active: 10,
  deceased: 1,
  pending: 2,
  centenarians: 0,
  monthlyStats: [],
  ageRanges: [],
  genders: [],
  topBarangays: [],
  allBarangayStats: [],
};

describe('Dashboard refresh robustness', () => {
  it('fetches stats on mount even when the global auth flag is unset (no stuck skeleton)', async () => {
    // Simulate fresh boot: App's effect has not set the flag yet.
    delete (window as any).isAuthenticated;

    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({ ...statsPayload });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 2, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);

    await waitFor(() => {
      expect(seniorsAPI.getStatistics).toHaveBeenCalled();
    });

    // Skeleton resolves into content once the flight settles.
    await waitFor(() => {
      expect(screen.queryByText('Failed to load analytical data.')).not.toBeInTheDocument();
    });
    expect(requestsAPI.getPending).toHaveBeenCalled();
  });

  it('does not render the placeholder Export button', async () => {
    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({ ...statsPayload });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);

    expect(await screen.findByText('Active Registry')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Today's Birthday Celebrants")).not.toBeInTheDocument();
  });

  it('revalidates through the handle without swapping in the skeleton', async () => {
    let resolveRefresh: ((value: any) => void) | undefined;
    vi.mocked(seniorsAPI.getStatistics)
      .mockResolvedValueOnce({ ...statsPayload })
      .mockImplementationOnce(
        () => new Promise<any>((resolve) => { resolveRefresh = resolve; })
      );
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    const ref = React.createRef<DashboardHandle>();
    render(<Dashboard ref={ref} />);

    expect(await screen.findByText('Active Registry')).toBeInTheDocument();
    await waitFor(() => expect(seniorsAPI.getStatistics).toHaveBeenCalledTimes(1));

    act(() => {
      ref.current?.refresh();
    });
    await waitFor(() => expect(seniorsAPI.getStatistics).toHaveBeenCalledTimes(2));

    // The request is still pending, but the visible dashboard must stay put:
    // a background refresh must never flash the skeleton over loaded content.
    expect(screen.getByText('Active Registry')).toBeInTheDocument();

    await act(async () => {
      resolveRefresh?.({ ...statsPayload, total: 11, active: 11 });
    });
  });

  it('refetches and shows new data when the year filter changes', async () => {
    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({
      ...statsPayload,
      total: 10,
      active: 10,
    });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);
    let selects = await screen.findAllByRole('combobox');

    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({
      ...statsPayload,
      total: 20,
      active: 20,
    });
    fireEvent.change(selects[0], { target: { value: '2024' } });

    await waitFor(() => {
      expect(seniorsAPI.getStatistics).toHaveBeenCalledWith('All Barangays', '2024');
    });
    await waitFor(
      () => {
        expect(screen.getByText('Active Registry').parentElement?.parentElement?.textContent).toContain('20');
      },
      { timeout: 3000 }
    );
  });

  it('renders peak ages as a chart matching the other graphs', async () => {
    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({
      ...statsPayload,
      topAges: [
        { age: 68, count: 140 },
        { age: 72, count: 150 },
        { age: 65, count: 120 },
      ],
    });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);

    expect(await screen.findByText('Peak Ages')).toBeInTheDocument();
    expect(screen.queryByText('Registration Momentum')).not.toBeInTheDocument();
    expect(screen.queryByText('Barangay Concentration')).not.toBeInTheDocument();

    // Y-axis ticks follow the ranked data order (72 above 68 above 65).
    const card = screen.getByText('Peak Ages').closest('div')!.parentElement!.parentElement!;
    const text = card.textContent ?? '';
    expect(text.indexOf('72')).toBeGreaterThan(-1);
    expect(text.indexOf('72')).toBeLessThan(text.indexOf('68'));
    expect(text.indexOf('68')).toBeLessThan(text.indexOf('65'));
  });

  it('shows clear empty states instead of blank labels when monthly and bracket metrics are zero', async () => {
    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({
      ...statsPayload,
      deceased: 0,
      monthlyStats: [
        { name: 'Jan', male: 0, female: 0, deceased: 0, pending: 0, centenarians: 0 },
      ],
      ageRanges: [{ range: '60-65', count: 0 }],
    });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);

    expect(await screen.findByText('No registrations recorded for the selected period.')).toBeInTheDocument();
    expect(screen.getByText('No registration activity yet')).toBeInTheDocument();
    expect(screen.getByText('No age bracket data yet')).toBeInTheDocument();
    expect(screen.getByText('Zero Variance')).toBeInTheDocument();
  });

  it('renders relative Dense heatmap tier below 500 members and filters by clicked barangay', async () => {
    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({
      ...statsPayload,
      allBarangayStats: [
        { name: 'Anibong', count: 120, intensity: 1 },
        { name: 'Binan', count: 30, intensity: 0.25 },
      ],
    });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);

    const anibongTile = await screen.findByRole('button', { name: /Anibong/i });
    expect(anibongTile.textContent).toContain('Dense');
    expect(screen.getByRole('button', { name: /Binan/i }).textContent).toContain('Sparse');

    fireEvent.click(anibongTile);
    await waitFor(() => {
      expect(seniorsAPI.getStatistics).toHaveBeenCalledWith('Anibong', 'All Years');
    });

    // Active filter chip appears and clears the barangay filter on click.
    const clearChip = await screen.findByRole('button', { name: /Clear barangay filter Anibong/i });
    expect(clearChip).toHaveTextContent('Filtered: Brgy. Anibong');

    fireEvent.click(clearChip);
    await waitFor(() => {
      expect(seniorsAPI.getStatistics).toHaveBeenLastCalledWith('All Barangays', 'All Years');
    });
  });

  it('shows active filter chips for both barangay and year with a Reset all control', async () => {
    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({
      ...statsPayload,
      allBarangayStats: [
        { name: 'Anibong', count: 120, intensity: 1 },
      ],
    });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);
    expect(await screen.findByRole('button', { name: /Anibong/i })).toBeInTheDocument();
    expect(screen.queryByText('Showing all barangays · All years')).not.toBeInTheDocument();
    expect(screen.queryByText(/Most dense:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Peak\s+Jan/i)).not.toBeInTheDocument();

    const yearSelect = screen.getByLabelText('Filter by year');
    fireEvent.change(yearSelect, { target: { value: '2024' } });
    expect(await screen.findByRole('button', { name: /Clear year filter 2024/i })).toHaveTextContent('Year: 2024');

    const anibongTile = await screen.findByRole('button', { name: /Anibong/i });
    fireEvent.click(anibongTile);

    expect(await screen.findByRole('button', { name: /Clear barangay filter Anibong/i })).toHaveTextContent('Filtered: Brgy. Anibong');
    expect(screen.getByRole('button', { name: /Clear year filter 2024/i })).toHaveTextContent('Year: 2024');

    fireEvent.click(screen.getByRole('button', { name: /Reset all/i }));
    await waitFor(() => {
      expect(seniorsAPI.getStatistics).toHaveBeenLastCalledWith('All Barangays', 'All Years');
    });
  });

  it('groups graphs by analytical relationship into trends, demographics, and spatial sections', async () => {
    vi.mocked(seniorsAPI.getStatistics).mockResolvedValue({
      ...statsPayload,
      active: 420,
      deceased: 12,
      monthlyStats: [
        { name: 'Jan', male: 15, female: 25, deceased: 2, pending: 1, centenarians: 0 },
        { name: 'Feb', male: 20, female: 30, deceased: 3, pending: 2, centenarians: 0 },
      ],
      ageRanges: [
        { range: '60-65', count: 160 },
        { range: '66-70', count: 260 },
      ],
      genders: [
        { name: 'Female', value: 240 },
        { name: 'Male', value: 180 },
      ],
      topAges: [
        { age: 68, count: 55 },
        { age: 70, count: 42 },
      ],
      allBarangayStats: [
        { name: 'Anibong', count: 210, intensity: 1 },
      ],
    });
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 2, data: [] });
    vi.mocked(seniorsAPI.getBirthdays).mockResolvedValue({ count: 0, date: '', seniors: [] });

    render(<Dashboard />);

    const trendsSection = (await screen.findByRole('heading', { name: 'Trends' })).closest('section')!;
    expect(trendsSection).not.toHaveClass('dashboard-group-panel');
    expect(trendsSection).toContainElement(screen.getByText('Registration Velocity'));
    expect(trendsSection).toContainElement(screen.getByText('Mortality Variance'));
    expect(trendsSection).not.toContainElement(screen.getByText('Peak Ages'));

    const demographicsSection = screen.getByRole('heading', { name: 'Demographics' }).closest('section')!;
    expect(demographicsSection).not.toHaveClass('dashboard-group-panel');
    expect(demographicsSection).toContainElement(screen.getByText('Age Brackets'));
    expect(demographicsSection).toContainElement(screen.getByText('Peak Ages'));
    expect(demographicsSection).toContainElement(screen.getByText('Gender Distribution'));

    const geoSection = screen.getByRole('heading', { name: 'Geography' }).closest('section')!;
    expect(geoSection).not.toHaveClass('dashboard-group-panel');
    expect(geoSection).toContainElement(screen.getByText('Geographic Heatmap'));
    expect(geoSection).toContainElement(screen.getByRole('button', { name: /Anibong/i }));
  });
});
