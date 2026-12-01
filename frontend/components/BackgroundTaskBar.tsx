import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  Loader2,
  X,
  Zap,
} from 'lucide-react';
import { useOptionalBackgroundTasks } from '../context/BackgroundTasksContext';
import type { BackgroundJob } from '../shared/api/jobsApi';
import { Collapse, DURATION, usePresence } from '../motion';

const BackgroundTaskBar: React.FC = () => {
  const ctx = useOptionalBackgroundTasks();
  const [collapsed, setCollapsed] = useState(false);
  const lastJobsRef = useRef<BackgroundJob[]>([]);

  const hasJobs = Boolean(ctx && ctx.jobs.length > 0);
  if (ctx && ctx.jobs.length > 0) {
    lastJobsRef.current = ctx.jobs;
  }

  const { mounted, state } = usePresence(hasJobs, DURATION.base);
  if (!ctx || !mounted) return null;

  const {
    downloadingJobId,
    runningFallbackJobId,
    stalledJobIds,
    downloadJob,
    dismissJob,
    runDirectFallback,
  } = ctx;

  const jobs = hasJobs ? ctx.jobs : lastJobsRef.current;

  const activeCount = jobs.filter(
    (j) => j.status === 'queued' || j.status === 'processing'
  ).length;
  const readyCount = jobs.filter((j) => j.status === 'completed').length;

  const headerText =
    activeCount > 0
      ? `${activeCount} background ${activeCount === 1 ? 'task' : 'tasks'} running`
      : readyCount > 0
        ? `${readyCount} ${readyCount === 1 ? 'download' : 'downloads'} ready`
        : 'Background tasks';

  const renderIcon = (job: BackgroundJob) => {
    if (job.status === 'failed') {
      return <AlertCircle size={16} className="text-rose-500 shrink-0" />;
    }
    if (job.status === 'completed') {
      return <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />;
    }
    if (job.type === 'backup_export') {
      return <DatabaseBackup size={16} className="text-blue-600 shrink-0" />;
    }
    return <FileSpreadsheet size={16} className="text-emerald-600 shrink-0" />;
  };

  return (
    <aside
      aria-label="Background tasks"
      data-state={state}
      className="motion-dialog no-print fixed bottom-4 right-4 z-[9000] w-[340px] max-w-[calc(100vw-2rem)] bg-white/98 rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
    >
      {/* Header Bar */}
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((prev) => !prev)}
        className="w-full px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 text-left hover:bg-slate-800 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {activeCount > 0 ? (
            <Loader2 size={15} className="animate-spin text-sky-400 shrink-0" />
          ) : (
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-bold tracking-wide truncate">{headerText}</span>
        </div>
        <span className="text-slate-300 shrink-0">
          {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>

      {/* Task List */}
      <Collapse open={!collapsed} className="max-h-72 overflow-y-auto divide-y divide-slate-100">
        {jobs.map((job) => {
          const isActive = job.status === 'queued' || job.status === 'processing';
          const isStalled = stalledJobIds.includes(job.id);
          const isDownloading = downloadingJobId === job.id;
          const isRunningFallback = runningFallbackJobId === job.id;
          const progressRatio = Math.min(1, Math.max(0.15, (job.progress || 15) / 100));

          return (
            <div key={job.id} className="p-3.5 space-y-2 motion-fade-in">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5">{renderIcon(job)}</div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{job.label}</p>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {isStalled
                        ? 'Waiting for queue worker (start php artisan queue:work) or run directly.'
                        : job.message ||
                          (job.status === 'queued'
                            ? 'Queued...'
                            : job.status === 'processing'
                              ? 'Generating file...'
                              : job.status === 'completed'
                                ? 'Ready to download'
                                : job.errorMessage || 'Task failed')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissJob(job.id)}
                  aria-label={`Dismiss ${job.label}`}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Progress Bar for active jobs — GPU scaleX (never width %) */}
              {isActive && (
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full w-full bg-systemBlue rounded-full motion-progress-fill animate-pulse"
                    style={{ transform: `scaleX(${progressRatio})` }}
                  />
                </div>
              )}

              {/* Action buttons */}
              <div className="flex items-center justify-end gap-2">
                {job.downloadable && (
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => downloadJob(job)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                  >
                    {isDownloading ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Download size={12} />
                    )}
                    {isDownloading ? 'Downloading...' : 'Download'}
                  </button>
                )}

                {isStalled && (
                  <button
                    type="button"
                    disabled={isRunningFallback}
                    onClick={() => runDirectFallback(job.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-white text-[11px] font-bold hover:bg-amber-600 disabled:opacity-50 transition-colors"
                  >
                    {isRunningFallback ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Zap size={12} />
                    )}
                    {isRunningFallback ? 'Exporting...' : 'Run directly'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </Collapse>
    </aside>
  );
};

export default BackgroundTaskBar;
