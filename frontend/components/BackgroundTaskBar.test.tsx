import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  BackgroundTasksProvider,
  useBackgroundTasks,
} from '../context/BackgroundTasksContext';
import BackgroundTaskBar from './BackgroundTaskBar';
import { backupAPI, jobsAPI, reportsAPI } from '../services/api';
import type { CurrentUser } from '../types';

vi.mock('../services/api', () => ({
  jobsAPI: {
    list: vi.fn(),
    get: vi.fn(),
    download: vi.fn(),
    dismiss: vi.fn(),
  },
  reportsAPI: {
    queueSeniorCitizensReport: vi.fn(),
    downloadSeniorCitizensReport: vi.fn(),
  },
  backupAPI: {
    queueExportDB: vi.fn(),
    exportDB: vi.fn(),
  },
}));

const adminUser: CurrentUser = {
  id: '1',
  name: 'Admin User',
  role: 'Admin',
  barangay: 'All',
  email: 'admin@osca.gov.ph',
};

const TriggerHarness: React.FC = () => {
  const { startReportExport, startBackupExport } = useBackgroundTasks();
  return (
    <div>
      <button onClick={() => startReportExport({ barangay: 'Anibong' }, 'Anibong')}>
        Start Report
      </button>
      <button onClick={() => startBackupExport()}>Start Backup</button>
    </div>
  );
};

describe('BackgroundTaskBar & BackgroundTasksProvider', () => {
  const originalClick = HTMLAnchorElement.prototype.click;

  beforeEach(() => {
    vi.mocked(jobsAPI.list).mockResolvedValue([]);
    vi.mocked(jobsAPI.dismiss).mockResolvedValue();
    (URL as any).createObjectURL = vi.fn(() => 'blob:mock-download');
    (URL as any).revokeObjectURL = vi.fn();
    HTMLAnchorElement.prototype.click = vi.fn();
  });

  afterEach(() => {
    HTMLAnchorElement.prototype.click = originalClick;
    vi.clearAllMocks();
  });

  it('queues a report export without blocking and shows it in the task bar', async () => {
    const notify = vi.fn();
    vi.mocked(reportsAPI.queueSeniorCitizensReport).mockResolvedValue({
      id: 'job-1',
      type: 'report_export',
      label: 'Excel Report (Anibong)',
      status: 'queued',
      progress: 5,
      message: 'Queued for background generation...',
      fileName: 'Senior_Citizens_Report_Anibong.xlsx',
      downloadable: false,
    });

    render(
      <BackgroundTasksProvider currentUser={adminUser} notify={notify}>
        <TriggerHarness />
        <BackgroundTaskBar />
      </BackgroundTasksProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start Report' }));

    expect(await screen.findByText('Excel Report (Anibong)')).toBeInTheDocument();
    expect(screen.getByText('1 background task running')).toBeInTheDocument();
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining('started in the background'),
      'info'
    );
  });

  it('downloads immediately when a queued backup completes synchronously and supports dismissal', async () => {
    const notify = vi.fn();
    vi.mocked(backupAPI.queueExportDB).mockResolvedValue({
      id: 'job-2',
      type: 'backup_export',
      label: 'Database Backup (.sql)',
      status: 'completed',
      progress: 100,
      message: 'Database backup is ready to download.',
      fileName: 'osca_backup_2026.sql',
      downloadable: true,
    });
    vi.mocked(jobsAPI.download).mockResolvedValue({
      blob: new Blob(['-- sql']),
      filename: 'osca_backup_2026.sql',
    });

    render(
      <BackgroundTasksProvider currentUser={adminUser} notify={notify}>
        <TriggerHarness />
        <BackgroundTaskBar />
      </BackgroundTasksProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start Backup' }));

    expect(await screen.findByText('Database Backup (.sql)')).toBeInTheDocument();
    await waitFor(() => {
      expect(jobsAPI.download).toHaveBeenCalledWith('job-2', 'osca_backup_2026.sql');
    });

    fireEvent.click(screen.getByRole('button', { name: /dismiss database backup/i }));
    await waitFor(() => {
      expect(jobsAPI.dismiss).toHaveBeenCalledWith('job-2');
      expect(screen.queryByText('Database Backup (.sql)')).not.toBeInTheDocument();
    });
  });
});
