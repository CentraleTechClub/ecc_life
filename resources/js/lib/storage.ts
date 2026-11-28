import { apiRequest } from './api';

export const DEFAULT_BUCKET = 'campus-files';
export const EDT_BUCKET = 'edt_documents';

export interface StorageUploadResult {
  url: string;
  path: string;
  size?: number;
  error?: string | null;
}

export async function uploadToStorage(
  file: File | Blob,
  _filePath: string,
  _bucket: string = DEFAULT_BUCKET
): Promise<StorageUploadResult> {
  const formData = new FormData();
  formData.append('file', file);

  return await apiRequest<StorageUploadResult>('/storage/announcements', {
    method: 'POST',
    body: formData,
  });
}

export function getStoragePublicUrl(filePath: string): string {
  if (!filePath) return '';
  if (filePath.startsWith('http://') || filePath.startsWith('https://') || filePath.startsWith('data:') || filePath.startsWith('/')) {
    return filePath;
  }
  return `/storage/${filePath.replace(/^\/+/, '')}`;
}

export async function deleteFromStorage(
  filePaths: string | string[]
): Promise<{ success: boolean; error?: string | null }> {
  const paths = Array.isArray(filePaths) ? filePaths : [filePaths];
  try {
    await apiRequest('/storage/announcements', {
      method: 'DELETE',
      body: JSON.stringify({ paths }),
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Suppression impossible.' };
  }
}
