import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ApprovalView from './ApprovalView';
import { requestsAPI, seniorsAPI } from '../services/api';

vi.mock('../services/api', () => ({
  requestsAPI: {
    getPending: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
  },
  seniorsAPI: {
    getAvailableOscaIds: vi.fn(),
    getDocumentUrl: vi.fn(() => ''),
    viewDocument: vi.fn(),
  },
}));

describe('ApprovalView Available OSCA ID Reuse Picker', () => {
  const mockNotify = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requestsAPI.getPending).mockResolvedValue({
      data: [
        {
          id: 42,
          senior_id: 900,
          type: 'New Application',
          status: 'Pending',
          created_at: '2026-12-05T08:00:00Z',
          senior: {
            id: 900,
            osca_id: null,
            first_name: 'Elena',
            last_name: 'Mendoza',
            barangay: 'Poblacion I',
            age: 64,
            sex: 'Female',
            contact_number: '09171234567',
          },
        },
      ],
      current_page: 1,
      last_page: 1,
      total: 1,
      from: 1,
      to: 1,
    });

    vi.mocked(seniorsAPI.getAvailableOscaIds).mockResolvedValue({
      data: [
        {
          id: 2,
          oscaId: '0108',
          reason: 'Deceased',
          pastHolder: 'Pedro Cruz',
          vacatedAt: '2026-01-12',
        },
        {
          id: 1,
          oscaId: '0042',
          reason: 'Deleted',
          pastHolder: 'Duplicate Entry',
          vacatedAt: '2026-09-03',
        },
      ],
      total: 2,
    });

    vi.mocked(requestsAPI.approve).mockResolvedValue({ success: true });
  });

  it('loads available IDs in FIFO reuse order, auto-picks the recommended Deleted ID, and approves with it', async () => {
    render(<ApprovalView notify={mockNotify} />);

    // Wait for pending application row to appear and open Approve confirmation modal
    await screen.findByText(/Elena Mendoza/i);
    const approveButtons = screen.getAllByRole('button', { name: /Approve/i });
    fireEvent.click(approveButtons[0]);

    // Picker requests reuse-sorted vacancies and shows Deleted ID as Recommended ahead of Deceased ID
    await waitFor(() => {
      expect(seniorsAPI.getAvailableOscaIds).toHaveBeenCalledWith(undefined, { sort: 'reuse' });
    });

    expect(await screen.findByText('0042')).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
    expect(screen.getByText('0108')).toBeInTheDocument();

    // 1-click "Pick oldest available" selects the Deleted ID 0042
    fireEvent.click(screen.getByRole('button', { name: /Pick oldest available/i }));

    const oscaInput = screen.getByLabelText(/Assign OSCA ID/i) as HTMLInputElement;
    expect(oscaInput.value).toBe('0042');
    expect(screen.getByRole('status')).toHaveTextContent(/Reusing Deleted ID 0042/i);

    // User can also click another vacant ID directly from the list
    fireEvent.click(screen.getByRole('button', { name: /0108/i }));
    expect(oscaInput.value).toBe('0108');
    expect(screen.getByRole('status')).toHaveTextContent(/Reusing Deceased ID 0108/i);

    // Confirming approval submits the selected available ID
    fireEvent.click(screen.getByRole('button', { name: /Confirm Approval/i }));

    await waitFor(() => {
      expect(requestsAPI.approve).toHaveBeenCalledWith(42, '0108');
    });
  });
});
