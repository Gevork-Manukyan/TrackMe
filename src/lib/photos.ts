"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Photos live in a private Supabase Storage bucket and only their paths travel
 * through sync. Uploads go browser → Supabase directly, so nothing passes
 * through a Vercel function (and its 4.5 MB body limit).
 *
 * Paths are "<userId>/<itemId>/<uuid>.jpg". The first segment is what the
 * bucket's policies (supabase/storage.sql) and the sync route both check.
 */

export const PHOTO_BUCKET = "item-photos";

/** Long edge after compression. Plenty for a phone screen, ~300 KB as JPEG. */
const MAX_EDGE = 1600;
const QUALITY = 0.82;

/**
 * Downscales and re-encodes to JPEG. A raw iPhone photo is 3–5 MB and often
 * HEIC; this keeps storage small and gives every browser something it can show.
 */
export async function compressPhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Couldn’t read this image. Try a JPEG or PNG.");
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn’t process this image.");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Couldn’t process this image.")),
      "image/jpeg",
      QUALITY,
    ),
  );
}

/** Compresses and uploads a photo, returning its storage path. Needs a connection. */
export async function uploadPhoto(
  userId: string,
  itemId: string,
  file: File,
): Promise<string> {
  const blob = await compressPhoto(file);
  const path = `${userId}/${itemId}/${crypto.randomUUID()}.jpg`;

  const { error } = await createClient()
    .storage.from(PHOTO_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);

  return path;
}

/** Best effort: a failure leaves an orphaned file, which costs storage only. */
export async function deletePhotoObjects(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await createClient().storage.from(PHOTO_BUCKET).remove(paths);
  } catch {
    // Offline or transient — nothing reads the file once its path is gone.
  }
}

// --- Viewing ----------------------------------------------------------------

/** Signed links last an hour; refresh a little early so one never dies on screen. */
const URL_TTL_SECONDS = 60 * 60;
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

const urlCache = new Map<string, { url: string; expiresAt: number }>();

function cachedUrl(path: string): string | undefined {
  const hit = urlCache.get(path);
  return hit && hit.expiresAt - REFRESH_MARGIN_MS > Date.now() ? hit.url : undefined;
}

function fromCache(paths: string[]): Record<string, string> {
  return Object.fromEntries(
    paths.flatMap((p) => {
      const url = cachedUrl(p);
      return url ? [[p, url]] : [];
    }),
  );
}

/**
 * Signed URLs for a set of photo paths, fetched in one request and cached in
 * memory. Paths with no URL yet (loading, or offline) are simply absent.
 */
export function usePhotoUrls(paths: string[]): Record<string, string> {
  const key = paths.join("|");
  const [fetched, setFetched] = useState<Record<string, string>>({});

  useEffect(() => {
    const wanted = key ? key.split("|") : [];
    const missing = wanted.filter((p) => !cachedUrl(p));
    if (missing.length === 0) return;
    let cancelled = false;

    void createClient()
      .storage.from(PHOTO_BUCKET)
      .createSignedUrls(missing, URL_TTL_SECONDS)
      .then(({ data }) => {
        const expiresAt = Date.now() + URL_TTL_SECONDS * 1000;
        for (const entry of data ?? []) {
          if (entry.path && entry.signedUrl) {
            urlCache.set(entry.path, { url: entry.signedUrl, expiresAt });
          }
        }
        if (!cancelled) setFetched(fromCache(wanted));
      })
      .catch(() => {
        // Offline: leave placeholders; the next mount after reconnecting retries.
      });

    return () => {
      cancelled = true;
    };
  }, [key]);

  // Cache hits are read during render, so a remount shows photos immediately.
  return { ...fetched, ...fromCache(key ? key.split("|") : []) };
}
