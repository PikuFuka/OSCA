import { api } from '../../core/api/client';

export type BackgroundJobStatus = 'queued' | 'processing' | 'completed' | 'failed';
export type BackgroundJobType = 'report_export' | 'backup_export' | 'backup_import';

export interface BackgroundJob {
  id: string;
  type: BackgroundJobType;
  label: string;
  status: BackgroundJobStatus;
  progress: number;
  message?: string | null;
  fileName?: string | null;
  downloadable: boolean;
  errorMessage?: string | null;
  createdAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

const filenameFromHeader = (disposition?: string, fallback = 'download'): string => {
  if (!disposition) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      // Fallback below
    }
  }
  const plainMatch = /filename="?([^";]+)"?/i.exec(disposition);
  return plainMatch?.[1]?.trim() || fallback;
};

export const jobsAPI = {
  list: async (): Promise<BackgroundJob[]> => {
    const response = await api.get('/jobs');
    return Array.isArray(response.data?.data) ? response.data.data : [];
  },

  get: async (id: string): Promise<BackgroundJob> => {
    const response = await api.get(`/jobs/${encodeURIComponent(id)}`);
    return response.data?.data ?? response.data;
  },

  download: async (
    id: string,
    fallbackFilename = 'download'
  ): Promise<{ blob: Blob; filename: string }> => {
    const response = await api.get(`/jobs/${encodeURIComponent(id)}/download`, {
      responseType: 'blob',
      timeout: 0,
    });
    return {
      blob: response.data as Blob,
      filename: filenameFromHeader(response.headers?.['content-disposition'], fallbackFilename),
    };
  },

  dismiss: async (id: string): Promise<void> => {
    await api.delete(`/jobs/${encodeURIComponent(id)}`);
  },
};

export default jobsAPI;
