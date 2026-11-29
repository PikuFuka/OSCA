import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { backupAPI, jobsAPI, reportsAPI } from '../services/api';
import type { BackgroundJob } from '../shared/api/jobsApi';
import type { SeniorCitizensReportParams } from '../features/reports/api/reportsApi';
import type { CurrentUser } from '../types';
import type { ToastType } from '../components/Toast';

interface FallbackAction {
  run: () => Promise<void>;
}

interface BackgroundTasksContextValue {
  jobs: BackgroundJob[];
  downloadingJobId: string | null;
  runningFallbackJobId: string | null;
  stalledJobIds: string[];
  startReportExport: (params?: SeniorCitizensReportParams, scopeLabel?: string) => Promise<void>;
  startBackupExport: () => Promise<void>;
  downloadJob: (job: BackgroundJob) => Promise<void>;
  dismissJob: (jobId: string) => Promise<void>;
  runDirectFallback: (jobId: string) => Promise<void>;
  refreshJobs: () => Promise<void>;
}

const BackgroundTasksContext = createContext<BackgroundTasksContextValue | null>(null);

const POLL_INTERVAL_MS = 1500;
const STALLED_QUEUE_MS = 12000;

export const triggerBlobDownload = (blob: Blob, filename: string): void => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

interface ProviderProps {
  currentUser: CurrentUser | null;
  notify: (message: string, type?: ToastType) => void;
  children: React.ReactNode;
}

export const BackgroundTasksProvider: React.FC<ProviderProps> = ({
  currentUser,
  notify,
  children,
}) => {
  const [jobs, setJobs] = useState<BackgroundJob[]>([]);
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [runningFallbackJobId, setRunningFallbackJobId] = useState<string | null>(null);
  const [stalledJobIds, setStalledJobIds] = useState<string[]>([]);

  // Track jobs started in this tab so we auto-download them once when ready
  const autoDownloadPendingRef = useRef<Set<string>>(new Set());
  const queuedSinceRef = useRef<Map<string, number>>(new Map());
  const fallbacksRef = useRef<Map<string, FallbackAction>>(new Map());
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const isStaffOrAdmin = Boolean(
    currentUser && (currentUser.role === 'Admin' || currentUser.role === 'Staff')
  );

  const upsertJob = useCallback((job: BackgroundJob) => {
    setJobs((prev) => {
      const idx = prev.findIndex((item) => item.id === job.id);
      if (idx === -1) return [job, ...prev].slice(0, 20);
      const next = [...prev];
      next[idx] = job;
      return next;
    });
  }, []);

  const downloadJob = useCallback(async (job: BackgroundJob) => {
    if (!job.downloadable) return;
    setDownloadingJobId(job.id);
    try {
      const fallbackName =
        job.fileName ||
        (job.type === 'backup_export' ? 'osca_backup.sql' : 'Senior_Citizens_Report.xlsx');
      const { blob, filename } = await jobsAPI.download(job.id, fallbackName);
      triggerBlobDownload(blob, filename);
      notifyRef.current(`${job.label} downloaded (${filename}).`, 'success');
    } catch (error) {
      console.error('Failed to download background job:', error);
      notifyRef.current('Failed to download the generated file. Please try again.', 'error');
    } finally {
      setDownloadingJobId((prev) => (prev === job.id ? null : prev));
    }
  }, []);

  const refreshJobs = useCallback(async () => {
    if (!isStaffOrAdmin) return;
    try {
      const list = await jobsAPI.list();
      setJobs(list);
      const now = Date.now();
      list.forEach((j) => {
        if (j.status === 'queued' && !queuedSinceRef.current.has(j.id)) {
          queuedSinceRef.current.set(j.id, now);
        }
      });
    } catch {
      // Silent: polling/initial sync should not disrupt user workflow
    }
  }, [isStaffOrAdmin]);

  // Initial sync on Staff/Admin authentication; clear state on logout/Senior switch
  useEffect(() => {
    if (!isStaffOrAdmin) {
      setJobs([]);
      setStalledJobIds([]);
      autoDownloadPendingRef.current.clear();
      queuedSinceRef.current.clear();
      fallbacksRef.current.clear();
      return;
    }
    refreshJobs();
  }, [isStaffOrAdmin, currentUser?.id, refreshJobs]);

  const activeJobs = useMemo(
    () => jobs.filter((j) => j.status === 'queued' || j.status === 'processing'),
    [jobs]
  );

  // Poll active background jobs every 1.5s until all finish
  useEffect(() => {
    if (!isStaffOrAdmin || activeJobs.length === 0) return;

    let cancelled = false;
    const poll = async () => {
      const now = Date.now();
      const nextStalled: string[] = [];

      await Promise.all(
        activeJobs.map(async (active) => {
          try {
            const latest = await jobsAPI.get(active.id);
            if (cancelled) return;
            upsertJob(latest);

            if (latest.status === 'queued') {
              const since = queuedSinceRef.current.get(latest.id) ?? now;
              queuedSinceRef.current.set(latest.id, since);
              if (now - since >= STALLED_QUEUE_MS) {
                nextStalled.push(latest.id);
              }
            } else {
              queuedSinceRef.current.delete(latest.id);
            }

            if (latest.status === 'completed' && autoDownloadPendingRef.current.has(latest.id)) {
              autoDownloadPendingRef.current.delete(latest.id);
              fallbacksRef.current.delete(latest.id);
              await downloadJob(latest);
            } else if (latest.status === 'failed' && autoDownloadPendingRef.current.has(latest.id)) {
              autoDownloadPendingRef.current.delete(latest.id);
              notifyRef.current(
                latest.errorMessage || `${latest.label} failed. Please try again.`,
                'error'
              );
            }
          } catch {
            // Transient poll failure; retry on next tick
          }
        })
      );

      if (!cancelled) {
        setStalledJobIds(nextStalled);
      }
    };

    const timer = window.setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isStaffOrAdmin, activeJobs, upsertJob, downloadJob]);

  const dismissJob = useCallback(async (jobId: string) => {
    autoDownloadPendingRef.current.delete(jobId);
    queuedSinceRef.current.delete(jobId);
    fallbacksRef.current.delete(jobId);
    setStalledJobIds((prev) => prev.filter((id) => id !== jobId));
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
    try {
      await jobsAPI.dismiss(jobId);
    } catch {
      // Ignore if already deleted
    }
  }, []);

  const runDirectFallback = useCallback(
    async (jobId: string) => {
      const fallback = fallbacksRef.current.get(jobId);
      if (!fallback) return;
      setRunningFallbackJobId(jobId);
      try {
        await dismissJob(jobId);
        await fallback.run();
      } catch (error) {
        console.error('Direct fallback failed:', error);
        notifyRef.current('Direct export failed. Please try again.', 'error');
      } finally {
        setRunningFallbackJobId((prev) => (prev === jobId ? null : prev));
      }
    },
    [dismissJob]
  );

  const startReportExport = useCallback(
    async (params?: SeniorCitizensReportParams, scopeLabel?: string) => {
      const label = scopeLabel ? `Excel Report (${scopeLabel})` : 'Excel Report';
      const directDownload = async () => {
        const { blob, filename } = await reportsAPI.downloadSeniorCitizensReport(params);
        triggerBlobDownload(blob, filename);
        notifyRef.current(`${label} downloaded (${filename}).`, 'success');
      };

      try {
        const job = await reportsAPI.queueSeniorCitizensReport(params);
        if (!job?.id) {
          await directDownload();
          return;
        }

        upsertJob(job);

        if (job.status === 'completed' && job.downloadable) {
          await downloadJob(job);
        } else {
          autoDownloadPendingRef.current.add(job.id);
          queuedSinceRef.current.set(job.id, Date.now());
          fallbacksRef.current.set(job.id, { run: directDownload });
          notifyRef.current(
            `${job.label} started in the background — you can continue working.`,
            'info'
          );
        }
      } catch (error) {
        console.error('Failed to queue report export:', error);
        notifyRef.current('Failed to start Excel export. Please try again.', 'error');
        throw error;
      }
    },
    [upsertJob, downloadJob]
  );

  const startBackupExport = useCallback(async () => {
    const directDownload = async () => {
      const blob = await backupAPI.exportDB();
      const now = new Date();
      const dateTime = now.toISOString().replace('T', '_').replace(/:/g, '-').slice(0, 19);
      triggerBlobDownload(blob, `osca_backup_${dateTime}.sql`);
      notifyRef.current('Database backup downloaded.', 'success');
    };

    try {
      const job = await backupAPI.queueExportDB();
      if (!job?.id) {
        await directDownload();
        return;
      }

      upsertJob(job);

      if (job.status === 'completed' && job.downloadable) {
        await downloadJob(job);
      } else {
        autoDownloadPendingRef.current.add(job.id);
        queuedSinceRef.current.set(job.id, Date.now());
        fallbacksRef.current.set(job.id, { run: directDownload });
        notifyRef.current(
          'Database backup started in the background — you can continue working.',
          'info'
        );
      }
    } catch (error) {
      console.error('Failed to queue database backup:', error);
      notifyRef.current('Failed to start database backup. Please try again.', 'error');
      throw error;
    }
  }, [upsertJob, downloadJob]);

  const value = useMemo<BackgroundTasksContextValue>(
    () => ({
      jobs,
      downloadingJobId,
      runningFallbackJobId,
      stalledJobIds,
      startReportExport,
      startBackupExport,
      downloadJob,
      dismissJob,
      runDirectFallback,
      refreshJobs,
    }),
    [
      jobs,
      downloadingJobId,
      runningFallbackJobId,
      stalledJobIds,
      startReportExport,
      startBackupExport,
      downloadJob,
      dismissJob,
      runDirectFallback,
      refreshJobs,
    ]
  );

  return (
    <BackgroundTasksContext.Provider value={value}>
      {children}
    </BackgroundTasksContext.Provider>
  );
};

export const useBackgroundTasks = (): BackgroundTasksContextValue => {
  const ctx = useContext(BackgroundTasksContext);
  if (!ctx) {
    throw new Error('useBackgroundTasks must be used within a BackgroundTasksProvider');
  }
  return ctx;
};

export const useOptionalBackgroundTasks = (): BackgroundTasksContextValue | null =>
  useContext(BackgroundTasksContext);
