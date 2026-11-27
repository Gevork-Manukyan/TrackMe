"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { addItemPhoto, removeItemPhoto } from "@/lib/db/mutations";
import { uploadPhoto, usePhotoUrls } from "@/lib/photos";

const labelClass =
  "font-mono text-[11px] tracking-widest text-slate uppercase";

/** Matches the server-side cap in src/app/api/sync/route.ts. */
const MAX_PHOTOS = 8;

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * The photo strip inside an expanded row. Adding needs a connection — the file
 * has to reach Storage before its path is worth syncing — so the button says so
 * rather than queueing an upload that might never happen.
 */
export function ItemPhotos({
  userId,
  itemId,
  name,
  photos,
}: {
  userId: string;
  itemId: string;
  name: string;
  photos: string[];
}) {
  const urls = usePhotoUrls(photos);
  const online = useOnline();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const full = photos.length >= MAX_PHOTOS;

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const room = MAX_PHOTOS - photos.length;
      for (const file of Array.from(files).slice(0, room)) {
        const path = await uploadPhoto(userId, itemId, file);
        await addItemPhoto(itemId, path);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function open(path: string) {
    setViewing(path);
    dialogRef.current?.showModal();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className={labelClass}>Photos</span>

      {photos.length > 0 && (
        <ul className="grid grid-cols-4 gap-1.5">
          {photos.map((path) => (
            <li key={path}>
              <button
                type="button"
                onClick={() => open(path)}
                aria-label={`View photo of ${name}`}
                className="block aspect-square w-full overflow-hidden rounded-lg border border-rule bg-rule/40"
              >
                {urls[path] && (
                  // Signed, short-lived Storage URLs: next/image would need the
                  // host allowlisted and would cache past the link's expiry.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={urls[path]}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!online || uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rule px-3 py-1.5 text-sm text-ink transition-colors hover:bg-rule/40 disabled:cursor-not-allowed disabled:text-slate"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
              <path
                d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <circle
                cx="12"
                cy="13"
                r="3.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              />
            </svg>
            {uploading ? "Uploading…" : "Add photo"}
          </button>
          {!online && (
            <span className="text-xs text-slate">Needs a connection</span>
          )}
        </div>
      )}

      {error && <p className="text-sm text-stamp">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => void onFiles(event.target.files)}
      />

      <dialog
        ref={dialogRef}
        onClose={() => setViewing(null)}
        // A click on the backdrop lands on the <dialog> itself; close on it.
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        className="m-auto max-h-[92dvh] max-w-[min(92vw,48rem)] overflow-hidden rounded-2xl border border-rule bg-card p-0 text-ink backdrop:bg-black/70"
      >
        {viewing && (
          <div className="flex flex-col">
            {urls[viewing] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={urls[viewing]}
                alt={`Photo of ${name}`}
                className="max-h-[80dvh] w-auto object-contain"
              />
            ) : (
              <p className="px-6 py-10 text-center text-slate">
                This photo can’t load offline.
              </p>
            )}
            <div className="flex items-center justify-between gap-3 border-t border-rule px-3 py-2">
              <button
                type="button"
                onClick={() => {
                  void removeItemPhoto(itemId, viewing);
                  dialogRef.current?.close();
                }}
                className="rounded-lg px-2.5 py-1.5 text-sm text-slate transition-colors hover:bg-stamp/10 hover:text-stamp"
              >
                Remove photo
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => dialogRef.current?.close()}
                className="rounded-lg bg-ink px-3.5 py-1.5 text-sm font-medium text-ground"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
