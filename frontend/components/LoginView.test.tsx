import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginView from './LoginView';
import { useAuth } from '../context/AuthContext';
import { LOGIN_CAROUSEL_SLIDES } from '../features/auth/loginCarouselSlides';

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

describe('LoginView', () => {
  const mockLogin = vi.fn();
  const mockNotify = vi.fn();
  const mockRegister = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      loading: false,
      isAuthenticated: false,
      login: mockLogin,
      logout: vi.fn(),
      checkAuth: vi.fn(),
      setUser: vi.fn(),
    } as any);
  });

  it('renders the full-screen split with single branding, uncluttered bottom carousel controls, visible labels, and single-line footer', () => {
    render(<LoginView onRegister={mockRegister} notify={mockNotify} />);

    // Carousel region with arch + all 12 photos, no descriptions, no dot clutter, plus counter, arrows & pause
    const carousel = screen.getByRole('region', { name: /OSCA Pagsanjan community highlights/i });
    expect(carousel).toHaveAttribute('aria-roledescription', 'carousel');
    expect(LOGIN_CAROUSEL_SLIDES).toHaveLength(13);
    expect(LOGIN_CAROUSEL_SLIDES[0].id).toBe('slide-00-arch');
    expect(screen.queryByText(LOGIN_CAROUSEL_SLIDES[0].caption!)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByText('1 / 13')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous slide' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next slide' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause slideshow' })).toBeInTheDocument();

    // Branding appears once at the top of the form (no Welcome back, no marketing feature row)
    expect(screen.getByRole('heading', { name: 'OSCA Pagsanjan' })).toBeInTheDocument();
    expect(screen.getAllByText('OSCA Pagsanjan')).toHaveLength(1);
    expect(screen.getByAltText('Municipality of Pagsanjan Seal')).toBeInTheDocument();
    expect(screen.getByAltText('OSCA Pagsanjan Logo')).toBeInTheDocument();
    expect(screen.queryByText(/Welcome back/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Sign in to manage senior citizen records/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Programs & Services/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Reports & Monitoring/i)).not.toBeInTheDocument();

    const usernameInput = screen.getByLabelText('Username or Email');
    const passwordInput = screen.getByLabelText('Password');
    expect(usernameInput).toHaveAttribute('autocomplete', 'username');
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');

    expect(
      screen.getByText('© 2026 OSCA Pagsanjan · Authorized personnel only.')
    ).toBeInTheDocument();
  });

  it('submits credentials, toggles password visibility, detects Caps Lock, and opens registration', async () => {
    mockLogin.mockResolvedValueOnce(undefined);

    render(<LoginView onRegister={mockRegister} notify={mockNotify} />);

    const usernameInput = screen.getByLabelText('Username or Email');
    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;

    fireEvent.change(usernameInput, { target: { value: 'admin@osca.gov.ph' } });
    fireEvent.change(passwordInput, { target: { value: 'secret123' } });

    // Caps Lock warning appears when CapsLock modifier is active
    fireEvent.keyUp(passwordInput, {
      key: 'A',
      modifierCapsLock: true,
    });
    expect(screen.getByText('Caps Lock is on')).toBeInTheDocument();

    fireEvent.keyUp(passwordInput, {
      key: 'a',
      modifierCapsLock: false,
    });
    expect(screen.queryByText('Caps Lock is on')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Remember me/i));
    expect(passwordInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('admin@osca.gov.ph', 'secret123', true);
    });

    fireEvent.click(screen.getByRole('button', { name: /Apply for Senior Citizen ID/i }));
    expect(mockRegister).toHaveBeenCalledTimes(1);
  });

  it('shows error toasts for invalid credentials and locked accounts instead of an inline form banner', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      mockLogin.mockRejectedValueOnce(new Error('Invalid'));

      render(<LoginView onRegister={mockRegister} notify={mockNotify} />);

      const usernameInput = screen.getByLabelText('Username or Email');
      const passwordInput = screen.getByLabelText('Password');
      expect(usernameInput).toHaveAttribute('data-focus-ring', 'none');
      expect(passwordInput).toHaveAttribute('data-focus-ring', 'none');

      fireEvent.change(usernameInput, { target: { value: 'bad@osca.gov.ph' } });
      fireEvent.change(passwordInput, { target: { value: 'wrong' } });
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

      await waitFor(() => {
        expect(mockNotify).toHaveBeenCalledWith(
          expect.stringMatching(/Invalid credentials/i),
          'error'
        );
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
      expect(passwordInput).toHaveAttribute('aria-invalid', 'true');

      // Typing clears the credential error highlight
      fireEvent.change(passwordInput, { target: { value: 'retry' } });
      expect(usernameInput).toHaveAttribute('aria-invalid', 'false');
      expect(passwordInput).toHaveAttribute('aria-invalid', 'false');

      // Locked / rate-limited account response also uses toast notification
      mockLogin.mockRejectedValueOnce({ status: 429, message: 'Too many attempts' });
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

      await waitFor(() => {
        expect(mockNotify).toHaveBeenLastCalledWith(
          expect.stringMatching(/Account temporarily locked/i),
          'error'
        );
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('validates empty or whitespace-only credentials inline before calling login', () => {
    render(<LoginView onRegister={mockRegister} notify={mockNotify} />);

    fireEvent.change(screen.getByLabelText('Username or Email'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(screen.getByText('Enter your username, email, or OSCA ID.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Username or Email'), { target: { value: 'osca-01' } });
    expect(screen.queryByText('Enter your username, email, or OSCA ID.')).not.toBeInTheDocument();
  });
});
