'use client';

import React, { useRef, useState } from 'react';
import { upload } from '@vercel/blob/client';
import { ImagePlus, Loader2 } from 'lucide-react';
import {
  ALLOWED_UPLOAD_IMAGE_TYPES,
  MAX_UPLOAD_IMAGE_BYTES,
  safeImageName,
} from '@/lib/imageUpload';

/** Who is uploading: decides the token endpoint and the Blob folder. */
export type ImageUploadTarget = 'admin' | 'creator';

const ADMIN_ENDPOINT = '/api/admin/upload-image/';
const CREATOR_ENDPOINT = '/api/creator/upload-image/';

interface ImageUploadButtonProps {
  /** Called with the public Blob URL of each uploaded image. */
  onUploaded: (url: string) => void;
  multiple?: boolean;
  label?: string;
  /** 'admin' (default) uses the admin route; 'creator' the per-creator route with a daily cap. */
  target?: ImageUploadTarget;
  /** Draw as a large empty-state tile instead of a compact button. */
  variant?: 'button' | 'tile';
  /** Extra line under the tile label. */
  tileHint?: string;
  disabled?: boolean;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    return typeof data.error === 'string' && data.error ? data.error : fallback;
  } catch {
    return fallback;
  }
}

/** Ask the creator route where this creator's images go and how many are left today. */
async function creatorQuota(): Promise<{ prefix: string; remaining: number | null }> {
  const res = await fetch(CREATOR_ENDPOINT, { cache: 'no-store' });
  if (!res.ok) throw new Error(await readError(res, 'Could not start the upload.'));
  const data = (await res.json()) as { prefix?: unknown; remaining?: unknown };
  if (typeof data.prefix !== 'string' || !data.prefix) throw new Error('Could not start the upload.');
  return { prefix: data.prefix, remaining: typeof data.remaining === 'number' ? data.remaining : null };
}

/**
 * Uploads image files from the user's computer to Vercel Blob (client upload,
 * token from the admin or creator upload-image route). Use this instead of
 * pasting Patreon image addresses: those expire and do not display on the site.
 */
export function ImageUploadButton({
  onUploaded,
  multiple = false,
  label = 'Upload image',
  target = 'admin',
  variant = 'button',
  tileHint,
  disabled = false,
}: ImageUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setError('');
    setUploading(true);
    try {
      for (const file of files) {
        if (!(ALLOWED_UPLOAD_IMAGE_TYPES as readonly string[]).includes(file.type)) {
          throw new Error(`${file.name}: use a JPG, PNG, WebP, GIF or AVIF image`);
        }
        if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
          throw new Error(`${file.name}: image is larger than 15 MB`);
        }
      }

      let prefix = 'mods/uploads/';
      if (target === 'creator') {
        const quota = await creatorQuota();
        if (quota.remaining !== null && quota.remaining < files.length) {
          throw new Error(
            quota.remaining === 0
              ? "You've reached today's image upload limit. Try again tomorrow."
              : `You can upload ${quota.remaining} more image${quota.remaining === 1 ? '' : 's'} today.`
          );
        }
        prefix = quota.prefix;
      }

      for (const file of files) {
        const blob = await upload(`${prefix}${safeImageName(file.name)}`, file, {
          access: 'public',
          handleUploadUrl: target === 'creator' ? CREATOR_ENDPOINT : ADMIN_ENDPOINT,
          contentType: file.type,
        });
        onUploaded(blob.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept={ALLOWED_UPLOAD_IMAGE_TYPES.join(',')}
      multiple={multiple}
      className="hidden"
      data-testid="image-upload-input"
      onChange={(e) => handleFiles(e.target.files)}
    />
  );

  if (variant === 'tile') {
    return (
      <div className="iub-tile-wrap">
        {input}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || disabled}
          className="iub-tile flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-600 bg-slate-800/50 px-4 py-6 text-center text-white hover:border-slate-400 disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="h-6 w-6" aria-hidden="true" />
          )}
          <span className="iub-tile-t text-sm font-semibold">{uploading ? 'Uploading…' : label}</span>
          {tileHint && !uploading && <span className="iub-tile-n text-xs text-slate-400">{tileHint}</span>}
        </button>
        {error && (
          <p role="alert" className="iub-err mt-1 text-xs text-red-400">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {input}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading || disabled}
        className="iub-btn flex items-center justify-center gap-2 whitespace-nowrap px-4 py-3 bg-slate-700 hover:bg-slate-600 disabled:opacity-60 text-white rounded-lg transition-colors"
      >
        {uploading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <ImagePlus className="h-5 w-5" />
        )}
        {uploading ? 'Uploading…' : label}
      </button>
      {error && (
        <p role="alert" className="iub-err mt-1 text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
