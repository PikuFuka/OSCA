import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Header from './Header';
import { CurrentUser, ViewType } from '../types';
import { requestsAPI, activityLogsAPI, seniorsAPI, authAPI } from '../services/api';
import * as toastBus from '../utils/toastBus';

vi.mock('../services/api', () => ({
  requestsAPI: {
    getPending: vi.fn(),
  },
  activityLogsAPI: {
    getAll: vi.fn(),
  },
  seniorsAPI: {
    getAll: vi.fn(),
  },
  authAPI: {
    changePassword: vi.fn(),
  },
}));

const adminUser: CurrentUser = {
  id: '1',
  name: 'Admin User',
  role: 'Admin',
  barangay: 'Poblacion I',
  email: 'admin@osca.gov.ph',
};

const seniorUser: CurrentUser = {
  id: '42',
  name: 'Maria Santos',
  role: 'Senior',
  barangay: 'Anibong',
  email: 'maria@osca.gov.ph',
};

describe('Header', () => {
  beforeEach(() => {
    vi.mocked(requestsAPI.getPending).mockResolvedValue({ total: 0, data: [] });
    vi.mocked(activityLogsAPI.getAll).mockResolvedValue({ data: [] });
    vi.mocked(seniorsAPI.getAll).mockResolvedValue({ data: [] });
    vi.mocked(authAPI.changePassword).mockResolvedValue({ message: 'OK' });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders Available IDs title (desktop & mobile) and includes it in search', async () => {
    const setView = vi.fn();
    render(
      <Header
        viewTitle={ViewType.AVAILABLE_IDS}
        toggleSidebar={vi.fn()}
        currentUser={adminUser}
        onLogout={vi.fn()}
        setView={setView}
      />
    );

    await waitFor(() => expect(requestsAPI.getPending).toHaveBeenCalled());

    const headings = screen.getAllByRole('heading', { level: 1, name: 'Available IDs' });
    expect(headings.length).toBeGreaterThanOrEqual(2);

    const searchInput = screen.getByPlaceholderText('Search people, barangay, pages...');
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Available' } });

    const resultBtn = screen.getByRole('button', { name: /Available IDs/i });
    fireEvent.click(resultBtn);
    expect(setView).toHaveBeenCalledWith(ViewType.AVAILABLE_IDS);
  });

  it('navigates to role-appropriate home when clicking the Home breadcrumb', async () => {
    const setViewAdmin = vi.fn();
    const { unmount } = render(
      <Header
        viewTitle={ViewType.MEMBER_REGISTRY}
        toggleSidebar={vi.fn()}
        currentUser={adminUser}
        onLogout={vi.fn()}
        setView={setViewAdmin}
      />
    );

    await waitFor(() => expect(requestsAPI.getPending).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(setViewAdmin).toHaveBeenCalledWith(ViewType.DASHBOARD);
    unmount();

    const setViewSenior = vi.fn();
    render(
      <Header
        viewTitle={ViewType.USER_REVIEW}
        toggleSidebar={vi.fn()}
        currentUser={seniorUser}
        onLogout={vi.fn()}
        setView={setViewSenior}
      />
    );

    expect(screen.getAllByRole('heading', { level: 1, name: 'My Record' }).length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(setViewSenior).toHaveBeenCalledWith(ViewType.USER_DASHBOARD);
  });

  it('uses toast notifications instead of window.alert in Preferences modal', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const toastSpy = vi.spyOn(toastBus, 'emitToast');

    render(
      <Header
        viewTitle={ViewType.DASHBOARD}
        toggleSidebar={vi.fn()}
        currentUser={adminUser}
        onLogout={vi.fn()}
        setView={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Admin User/i }));
    fireEvent.click(screen.getByRole('button', { name: /Preferences/i }));

    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'oldpass123' } });
    fireEvent.change(screen.getByLabelText(/New Password/i), { target: { value: 'newpass123' } });
    fireEvent.change(screen.getByLabelText(/Confirm New/i), { target: { value: 'mismatch123' } });
    fireEvent.click(screen.getByRole('button', { name: /Commit Security Changes/i }));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(toastSpy).toHaveBeenCalledWith('New passwords do not match.', 'error');

    fireEvent.change(screen.getByLabelText(/Confirm New/i), { target: { value: 'newpass123' } });
    fireEvent.click(screen.getByRole('button', { name: /Commit Security Changes/i }));

    await waitFor(() => {
      expect(authAPI.changePassword).toHaveBeenCalledWith('oldpass123', 'newpass123', 'newpass123');
    });
    expect(toastSpy).toHaveBeenCalledWith('Account password updated successfully.', 'success');

    alertSpy.mockRestore();
    toastSpy.mockRestore();
  });

  it('renders a floating pill header with pill-shaped search and utility controls', async () => {
    render(
      <Header
        viewTitle={ViewType.DASHBOARD}
        toggleSidebar={vi.fn()}
        currentUser={adminUser}
        onLogout={vi.fn()}
        setView={vi.fn()}
      />
    );

    await waitFor(() => expect(requestsAPI.getPending).toHaveBeenCalled());

    const banner = screen.getByRole('banner');
    expect(banner.className).toContain('rounded-full');
    expect(banner.className).toContain('floating-pill-surface');
    expect(screen.getByRole('button', { name: 'Quick actions' }).className).toContain('rounded-full');
    expect(screen.getByRole('button', { name: 'Notifications' }).className).toContain('rounded-full');
  });
});
