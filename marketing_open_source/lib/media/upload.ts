'use server';

import { put } from '@vercel/blob';
import { requireUser } from '@/lib/require-user';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;  // 10 MB for non-video
const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB for video
const MAX_FILES_PER_UPLOAD = 5;

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/csv',
  'text/plain',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-msvideo',
]);

const VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-msvideo',
]);

export type UploadedFile = {
  name: string;
  size: number;
  type: string;
  url: string;
};

function sanitizeFilename(filename: string) {
  const trimmed = filename.trim();
  const safeName = trimmed.replace(/[^a-zA-Z0-9._-]/g, '_');
  return safeName || 'file';
}

function validateFile(file: File) {
  if (!file || file.size === 0) {
    throw new Error('Empty files cannot be uploaded.');
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error(`File type not allowed for "${file.name}".`);
  }

  const sizeLimit = VIDEO_MIME_TYPES.has(file.type)
    ? MAX_VIDEO_SIZE_BYTES
    : MAX_FILE_SIZE_BYTES;

  if (file.size > sizeLimit) {
    const limitMB = sizeLimit / (1024 * 1024);
    throw new Error(`File "${file.name}" exceeds the ${limitMB}MB limit.`);
  }
}

export async function uploadFiles(formData: FormData): Promise<UploadedFile[]> {
  await requireUser();

  const files = formData
    .getAll('files')
    .filter((entry): entry is File => entry instanceof File);

  if (!files.length) {
    const singleFile = formData.get('file');
    if (singleFile instanceof File) {
      files.push(singleFile);
    }
  }

  if (!files.length) {
    throw new Error('No files were provided.');
  }

  if (files.length > MAX_FILES_PER_UPLOAD) {
    throw new Error(`You can upload up to ${MAX_FILES_PER_UPLOAD} files at a time.`);
  }

  return Promise.all(
    files.map(async (file) => {
      validateFile(file);

      const filename = `${Date.now()}-${crypto.randomUUID()}-${sanitizeFilename(file.name)}`;
      const blob = await put(filename, file, {
        access: 'private',
      });

      return {
        name: file.name,
        size: file.size,
        type: file.type,
        url: blob.url,
      };
    })
  );
}

export async function uploadFile(formData: FormData) {
  const [uploadedFile] = await uploadFiles(formData);
  return uploadedFile.url;
}