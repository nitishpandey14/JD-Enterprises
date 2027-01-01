import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { AppEnv } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { detectVerifiedImageMime } from '../middleware/upload.js';

export type StorageScope = 'public' | 'private';

export interface UploadObjectInput {
  scope: StorageScope;
  folder: string;
  originalFilename: string;
  buffer: Buffer;
  contentType: string;
}

export interface StoredObjectResult {
  storageDriver: 'local' | 'r2';
  storageKey: string;
  publicUrl: string;
  sizeBytes: number;
  etag: string;
}

export interface ReadObjectResult {
  buffer: Buffer;
  contentType: string;
  etag: string;
}

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.doc': 'application/msword',
  '.xls': 'application/vnd.ms-excel',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/msword': '.doc',
  'application/vnd.ms-excel': '.xls',
  'text/csv': '.csv',
  'text/plain': '.txt',
};

function sanitizeSegment(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'asset';
}

export function normalizeStorageKey(rawKey: string): string {
  const normalized = rawKey.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('\0')) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid storage key');
  }
  const segments = normalized.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Storage key contains forbidden path segments');
  }
  const prefix = segments[0];
  if (prefix !== 'public' && prefix !== 'private') {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Storage key must start with public/ or private/');
  }
  return segments.join('/');
}

export interface StorageService {
  driver: 'local' | 'r2';
  uploadObject(input: UploadObjectInput): Promise<StoredObjectResult>;
  overwriteObject(storageKey: string, buffer: Buffer, contentType: string): Promise<StoredObjectResult>;
  readPublicObject(storageKey: string): Promise<ReadObjectResult>;
  readPrivateObject(storageKey: string): Promise<ReadObjectResult>;
  deleteObject(storageKey: string): Promise<void>;
  buildPublicUrl(storageKey: string): string;
}

export function createStorageService(env: AppEnv): StorageService {
  const localRoot = path.resolve(process.cwd(), env.LOCAL_STORAGE_PATH);

  let s3Client: S3Client | null = null;
  if (env.STORAGE_DRIVER === 'r2') {
    if (
      !env.R2_ACCOUNT_ID ||
      !env.R2_ACCESS_KEY_ID ||
      !env.R2_SECRET_ACCESS_KEY ||
      !env.R2_PUBLIC_BUCKET
    ) {
      throw new AppError(
        500,
        'STORAGE_MISCONFIGURED',
        'STORAGE_DRIVER=r2 requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_PUBLIC_BUCKET',
      );
    }

    s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });
  }

  const getBucketForKey = (storageKey: string): string => {
    const scope = storageKey.startsWith('private/') ? 'private' : 'public';
    const bucket = scope === 'private' ? env.R2_PRIVATE_BUCKET || env.R2_PUBLIC_BUCKET : env.R2_PUBLIC_BUCKET;
    if (!bucket) {
      throw new AppError(500, 'STORAGE_MISCONFIGURED', `R2 bucket is not configured for ${scope} scope`);
    }
    return bucket;
  };

  const resolveSafeLocalPath = (storageKey: string): string => {
    const safeKey = normalizeStorageKey(storageKey);
    const resolved = path.resolve(localRoot, ...safeKey.split('/'));
    if (resolved !== localRoot && !resolved.startsWith(localRoot + path.sep)) {
      throw new AppError(400, 'INVALID_STORAGE_KEY', 'Resolved storage path escaped root directory');
    }
    return resolved;
  };

  const buildPublicUrl = (storageKey: string): string => {
    const safeKey = normalizeStorageKey(storageKey);
    if (!safeKey.startsWith('public/')) {
      throw new AppError(403, 'PRIVATE_STORAGE_FORBIDDEN', 'Private storage objects have no public URL');
    }
    if (env.STORAGE_DRIVER === 'r2' && env.R2_PUBLIC_BASE_URL) {
      return `${env.R2_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${safeKey}`;
    }
    return `/api/v1/public/media/${safeKey}`;
  };

  const writeObject = async (
    storageKey: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<StoredObjectResult> => {
    const safeKey = normalizeStorageKey(storageKey);
    const etag = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 32);

    if (env.STORAGE_DRIVER === 'r2' && s3Client) {
      await s3Client.send(
        new PutObjectCommand({
          Bucket: getBucketForKey(safeKey),
          Key: safeKey,
          Body: buffer,
          ContentType: contentType,
          CacheControl: safeKey.startsWith('public/') ? 'public, max-age=0, must-revalidate' : 'private, no-store',
        }),
      );
    } else {
      const targetPath = resolveSafeLocalPath(safeKey);
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, buffer);
    }

    return {
      storageDriver: env.STORAGE_DRIVER,
      storageKey: safeKey,
      publicUrl: safeKey.startsWith('public/') ? buildPublicUrl(safeKey) : '',
      sizeBytes: buffer.byteLength,
      etag,
    };
  };

  const readScopedObject = async (
    requiredScope: StorageScope,
    storageKey: string,
  ): Promise<ReadObjectResult> => {
    const safeKey = normalizeStorageKey(storageKey);
    if (!safeKey.startsWith(`${requiredScope}/`)) {
      throw new AppError(
        403,
        'STORAGE_SCOPE_FORBIDDEN',
        `Storage access denied outside ${requiredScope}/ scope`,
      );
    }

    if (env.STORAGE_DRIVER === 'r2' && s3Client) {
      try {
        const response = await s3Client.send(
          new GetObjectCommand({
            Bucket: getBucketForKey(safeKey),
            Key: safeKey,
          }),
        );
        if (!response.Body) {
          throw new AppError(404, 'MEDIA_OBJECT_NOT_FOUND', 'Object body is empty');
        }
        const bytes = await response.Body.transformToByteArray();
        const buffer = Buffer.from(bytes);
        const ext = path.extname(safeKey).toLowerCase();
        return {
          buffer,
          contentType: response.ContentType || MIME_BY_EXT[ext] || 'application/octet-stream',
          etag: crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 32),
        };
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError(404, 'MEDIA_OBJECT_NOT_FOUND', 'Requested object was not found');
      }
    }

    const targetPath = resolveSafeLocalPath(safeKey);
    try {
      const buffer = await fs.readFile(targetPath);
      const ext = path.extname(safeKey).toLowerCase();
      return {
        buffer,
        contentType: detectVerifiedImageMime(buffer) || MIME_BY_EXT[ext] || 'application/octet-stream',
        etag: crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 32),
      };
    } catch {
      throw new AppError(404, 'MEDIA_OBJECT_NOT_FOUND', 'Requested object was not found');
    }
  };

  return {
    driver: env.STORAGE_DRIVER,
    buildPublicUrl,

    async uploadObject(input: UploadObjectInput): Promise<StoredObjectResult> {
      const safeFolder = input.folder
        .split('/')
        .map((seg) => sanitizeSegment(seg))
        .filter(Boolean)
        .join('/') || 'cms';
      const baseName = sanitizeSegment(path.basename(input.originalFilename, path.extname(input.originalFilename)));
      const ext = EXT_BY_MIME[input.contentType] ?? (sanitizeSegment(path.extname(input.originalFilename)) ? path.extname(input.originalFilename).toLowerCase() : '.bin');
      const uniqueId = crypto.randomBytes(6).toString('hex');
      const storageKey = normalizeStorageKey(`${input.scope}/${safeFolder}/${Date.now()}-${uniqueId}-${baseName}${ext}`);
      return writeObject(storageKey, input.buffer, input.contentType);
    },

    async overwriteObject(storageKey: string, buffer: Buffer, contentType: string): Promise<StoredObjectResult> {
      return writeObject(storageKey, buffer, contentType);
    },

    async readPublicObject(storageKey: string): Promise<ReadObjectResult> {
      return readScopedObject('public', storageKey);
    },

    async readPrivateObject(storageKey: string): Promise<ReadObjectResult> {
      return readScopedObject('private', storageKey);
    },

    async deleteObject(storageKey: string): Promise<void> {
      const safeKey = normalizeStorageKey(storageKey);
      if (env.STORAGE_DRIVER === 'r2' && s3Client) {
        await s3Client.send(
          new DeleteObjectCommand({
            Bucket: getBucketForKey(safeKey),
            Key: safeKey,
          }),
        );
        return;
      }

      const targetPath = resolveSafeLocalPath(safeKey);
      try {
        await fs.unlink(targetPath);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw err;
        }
      }
    },
  };
}
