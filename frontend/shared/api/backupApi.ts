import { api } from '../../core/api/client';
import type { BackgroundJob } from './jobsApi';

export const backupAPI = {
  exportDB: async (): Promise<Blob> => {
    const response = await api.get('/backup/export', { responseType: 'blob', timeout: 0 });
    return response.data;
  },
  queueExportDB: async (): Promise<BackgroundJob> => {
    const response = await api.get('/backup/export', { params: { async: 1 } });
    return response.data?.job as BackgroundJob;
  },
  importDB: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const response = await api.post('/backup/import', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 0,
    });
    return response.data;
  },
};

export default backupAPI;
