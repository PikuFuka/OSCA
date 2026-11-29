import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AvailableIdsView from './AvailableIdsView';
import { seniorsAPI } from '../services/api';

vi.mock('../services/api', () => ({
  seniorsAPI: {
    getAvailableOscaIds: vi.fn(),
  },
}));

vi.mock('../utils/useCountUp', () => ({
  useCountUp: (target: number) => target,
}));

const vacancies = [
  {
    id: 1,
    oscaId: '0001',
    reason: 'Deceased',
    pastHolder: 'Juan Dela Cruz',
    vacatedAt: '2026-11-14',
  },
  {
    id: 2,
    oscaId: '0002',
    reason: 'Deleted',
    pastHolder: 'Maria Santos',
    vacatedAt: '2026-10-05',
  },
];

describe('AvailableIdsView', () => {
  beforeEach(() => {
    vi.mocked(seniorsAPI.getAvailableOscaIds).mockResolvedValue({
      data: vacancies,
      total: vacancies.length,
    });
  });

  it('shows KPI skeletons until the pool finishes loading', async () => {
    let resolveRequest: (value: { data: typeof vacancies; total: number }) => void = () => {};
    vi.mocked(seniorsAPI.getAvailableOscaIds).mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }) as any
    );

    render(<AvailableIdsView notify={vi.fn()} />);

    expect(screen.getAllByTestId('kpi-card-skeleton')).toHaveLength(3);
    expect(screen.queryByTestId('available-summary-total')).not.toBeInTheDocument();

    resolveRequest({ data: vacancies, total: vacancies.length });

    await waitFor(() => {
      expect(screen.getByTestId('available-summary-total')).toHaveTextContent('2');
    });
    expect(screen.queryByTestId('kpi-card-skeleton')).not.toBeInTheDocument();
  });

  it('renders the required vacancy columns and available IDs', async () => {
    render(<AvailableIdsView notify={vi.fn()} />);

    expect(await screen.findByText('0001')).toBeInTheDocument();
    expect(screen.getByText('Total Available')).toBeInTheDocument();
    expect(screen.getByText('From Deleted')).toBeInTheDocument();
    expect(screen.getByText('From Deceased')).toBeInTheDocument();
    expect(screen.getByTestId('available-summary-total')).toHaveTextContent('2');
    expect(screen.getByTestId('available-summary-deleted')).toHaveTextContent('1');
    expect(screen.getByTestId('available-summary-deceased')).toHaveTextContent('1');
    expect(screen.getByText('OSCA ID')).toBeInTheDocument();
    expect(screen.getByText('Reason of Vacancy')).toBeInTheDocument();
    expect(screen.getByText('Past Holder')).toBeInTheDocument();
    expect(screen.getByText('Date of Vacancy')).toBeInTheDocument();
    expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
    expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    expect(screen.getByText('Deceased')).toBeInTheDocument();
    expect(screen.getByText('Deleted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy OSCA ID 0001' })).toBeInTheDocument();
  });

  it('filters the table by OSCA ID, holder, or reason', async () => {
    render(<AvailableIdsView notify={vi.fn()} />);

    expect(await screen.findByText('0001')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/search by id, holder, or reason/i), {
      target: { value: 'Maria' },
    });

    expect(screen.getByText('0002')).toBeInTheDocument();
    expect(screen.queryByText('0001')).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/search by id, holder, or reason/i), {
      target: { value: 'no-match' },
    });

    await waitFor(() => {
      expect(screen.getByText(/no matching available osca ids/i)).toBeInTheDocument();
    });
  });

  it('filters the table by release reason', async () => {
    render(<AvailableIdsView notify={vi.fn()} />);

    expect(await screen.findByText('0001')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Deleted IDs/ }));

    expect(screen.getByText('0002')).toBeInTheDocument();
    expect(screen.queryByText('0001')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /All IDs/ }));
    expect(screen.getByText('0001')).toBeInTheDocument();
  });

  it('clears an active search', async () => {
    render(<AvailableIdsView notify={vi.fn()} />);

    expect(await screen.findByText('0001')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/search by id, holder, or reason/i), {
      target: { value: '0001' },
    });
    expect(screen.queryByText('0002')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('0002')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/search by id, holder, or reason/i)).toHaveValue('');
  });
});
