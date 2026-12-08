import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AddMemberForm from './AddMemberForm';
import PublicRegistrationForm from './PublicRegistrationForm';
import { ToastHost } from '../utils/toastBus';

vi.mock('../services/api', () => ({
  seniorsAPI: {
    getAll: vi.fn().mockResolvedValue({ data: [] }),
    getById: vi.fn(),
    create: vi.fn(),
  },
  requestsAPI: {
    submitUpdate: vi.fn(),
  },
  authAPI: {
    register: vi.fn(),
  },
}));

describe('PublicRegistrationForm (Public Senior Citizen ID Application)', () => {
  const mockNotify = vi.fn();
  const mockSuccess = vi.fn();
  const mockCancel = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    window.scrollTo = vi.fn();
  });

  it('opens directly into Step 1 for public applicants with clean stepper, accessible labels, and validation', () => {
    render(
      <>
        <ToastHost />
        <PublicRegistrationForm notify={mockNotify} onSuccess={mockSuccess} onCancel={mockCancel} />
      </>
    );

    expect(screen.getByRole('heading', { name: 'Senior Citizen ID Application' })).toBeInTheDocument();
    expect(screen.getAllByText('Assigned upon approval').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('navigation', { name: 'Application progress' })).toBeInTheDocument();
    expect(screen.getByText(/Identity · Personal details/i)).toBeInTheDocument();
    expect(screen.queryByText(/Step \d+ of 5/i)).not.toBeInTheDocument();

    // Clicking Continue with empty required fields displays grouped validation toast and inline field errors (no top summary banner)
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.queryByText(/Please complete the required details/i)).not.toBeInTheDocument();

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('3 required fields are missing');
    expect(alert).toHaveTextContent('Please complete these fields to continue:');
    expect(screen.getByRole('button', { name: 'Last Name' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'First Name' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Date of Birth' })).toBeInTheDocument();

    expect(document.getElementById('reg-last-name-error')).toHaveTextContent('Last Name is required');
    expect(document.getElementById('reg-first-name-error')).toHaveTextContent('First Name is required');
    expect(document.getElementById('reg-dob-error')).toHaveTextContent('Date of Birth is required');
  });

  it('advances across all 5 steps, supports jumping back to completed steps, and renders Review Summary', () => {
    render(<PublicRegistrationForm notify={mockNotify} onSuccess={mockSuccess} onCancel={mockCancel} />);

    // Step 1: Personal Information
    fireEvent.change(screen.getByLabelText(/Last Name/i), { target: { value: 'Rizal' } });
    fireEvent.change(screen.getByLabelText(/First Name/i), { target: { value: 'Jose' } });
    fireEvent.change(screen.getByLabelText(/Date of Birth/i), { target: { value: '1958-06-19' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 2: Address & Contact
    expect(screen.getByText(/Address · Location & contact/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Street Address/i), { target: { value: '123 Mabini St' } });
    fireEvent.change(screen.getByLabelText(/Mobile \/ Phone Number/i), { target: { value: '09171234567' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 3: Household (optional — can proceed directly or jump back to completed Step 1)
    expect(screen.getByText(/Household · Family members/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Identity/i }));
    expect(screen.getByText(/Identity · Personal details/i)).toBeInTheDocument();

    // Return forward to Step 4
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 4: Documents & Account Password
    expect(screen.getByText(/Documents · IDs & security/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Senior2026!' } });
    fireEvent.change(screen.getByLabelText(/^Confirm Password/i), { target: { value: 'Senior2026!' } });
    expect(screen.getByText('Passwords match')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Review Application/i }));

    // Step 5: Review Summary
    expect(screen.getByText(/Review · Verify & submit/i)).toBeInTheDocument();
    expect(screen.queryByText(/Step \d+ of 5/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Review Your Application' })).toBeInTheDocument();
    expect(screen.getByText('RIZAL, JOSE')).toBeInTheDocument();
    expect(screen.getByText('09171234567')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm & Submit Application/i })).toBeInTheDocument();
  }, 15000);
});

describe('AddMemberForm (In-App Staff Registration)', () => {
  it('renders clean registration options without redundant gateway hero and opens the chevron stepper', async () => {
    render(
      <AddMemberForm
        currentUser={{ id: 'admin-1', name: 'Admin User', role: 'Admin' } as any}
        notify={vi.fn()}
        onSuccess={vi.fn()}
      />
    );

    expect(screen.queryByRole('heading', { name: 'Registration Gateway' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Applicant/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Existing Applicant/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('No recent registrations.')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /New Applicant/i }));
    expect(screen.getByRole('heading', { name: 'New Registration' })).toBeInTheDocument();
    expect(screen.getByText('IDENTITY')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next Step/i })).toBeInTheDocument();
  }, 15000);

  it('shows grouped validation toast with clickable field links and inline red-border errors on invalid submit', async () => {
    const scrollIntoViewMock = vi.fn();
    render(
      <>
        <ToastHost />
        <AddMemberForm
          currentUser={{ id: 'admin-1', name: 'Admin User', role: 'Admin' } as any}
          notify={vi.fn()}
          onSuccess={vi.fn()}
        />
      </>
    );

    await waitFor(() => {
      expect(screen.getByText('No recent registrations.')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /New Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    // Grouped validation toast appears with count title, subtitle, and clean field label links
    expect(screen.getByText('3 required fields are missing')).toBeInTheDocument();
    expect(screen.getByText('Please complete these fields to continue:')).toBeInTheDocument();

    // Each invalid input gets red border, aria-invalid, and inline error message
    const lastNameInput = document.getElementById('staff-reg-last-name') as HTMLInputElement;
    const firstNameInput = document.getElementById('staff-reg-first-name') as HTMLInputElement;
    const dobInput = document.getElementById('staff-reg-dob') as HTMLInputElement;
    expect(lastNameInput).toHaveAttribute('aria-invalid', 'true');
    expect(lastNameInput.className).toContain('border-rose-500');
    expect(firstNameInput).toHaveAttribute('aria-invalid', 'true');
    expect(dobInput).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById('staff-reg-last-name-error')).toHaveTextContent('Last Name is required');

    // Clicking field button in toast scrolls to & focuses the field
    firstNameInput.scrollIntoView = scrollIntoViewMock;
    fireEvent.click(screen.getByRole('button', { name: 'First Name' }));
    expect(scrollIntoViewMock).toHaveBeenCalled();
    expect(firstNameInput).toHaveFocus();

    // Editing a field clears its inline error state
    fireEvent.change(firstNameInput, { target: { value: 'Juan' } });
    expect(firstNameInput).toHaveAttribute('aria-invalid', 'false');
    expect(document.getElementById('staff-reg-first-name-error')).toBeNull();
  }, 15000);
});
