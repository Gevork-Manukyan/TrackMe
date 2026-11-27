"use client";

import { useState } from "react";
import { StampButton } from "./StampButton";
import { RatingInput } from "./RatingInput";
import { QuickRating } from "./QuickRating";
import { ConfirmButton } from "./ConfirmButton";
import { ItemPhotos } from "./ItemPhotos";
import {
  deleteItem,
  setItemFavorite,
  updateItemDetails,
} from "@/lib/db/mutations";
import { stampDate } from "@/lib/stamp";
import type { LocalItem } from "@/lib/db/dexie";
import type { Ink } from "@/lib/ink";

const fieldClass =
  "rounded-lg border border-rule bg-ground px-2 py-1.5 text-ink placeholder:text-slate/60";
const labelClass =
  "font-mono text-[11px] tracking-widest text-slate uppercase";

export function HeartIcon({
  filled,
  className = "h-4 w-4",
}: {
  filled: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Presentational — takes a record as a prop and never queries.
 *
 * The row itself is the disclosure control: <summary> covers the name and meta,
 * so tapping anywhere on the text opens the details. The stamp deliberately sits
 * *outside* <details> and is positioned over the row, because content inside
 * <details> is hidden while closed, and anything inside <summary> would toggle
 * the panel when pressed.
 */
export function ItemRow({
  item,
  ink,
  askForRating = false,
  onStamped,
  onRatingDone,
}: {
  item: LocalItem;
  /** The owning list's ink — the colour this place gets stamped in. */
  ink: Ink;
  /** True right after this row was stamped, to offer a rating in place. */
  askForRating?: boolean;
  onStamped?: () => void;
  onRatingDone?: () => void;
}) {
  const meta = [item.address, item.notes].filter(Boolean).join(" · ");
  const favorite = item.favorite === true;
  const photos = item.photos ?? [];
  const [washing, setWashing] = useState(false);

  return (
    <li
      className={`relative rounded-2xl border border-rule bg-card ${washing ? "ink-wash" : ""}`}
      style={{ ["--wash" as string]: `var(--ink-${ink})` }}
      onAnimationEnd={() => setWashing(false)}
    >
      <details>
        {/* min-height reserves room for the stamp, which is absolutely
            positioned and would otherwise overflow a row with no meta line.
            Centring keeps a one-line row aligned with the stamp beside it. */}
        <summary className="flex min-h-[4.75rem] cursor-pointer flex-col justify-center px-4 py-3 pr-20">
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              className={`truncate text-[17px] ${
                item.visited ? "text-slate" : "text-ink"
              }`}
            >
              {item.name}
            </span>
            {favorite && (
              <span
                className="shrink-0"
                style={{ color: `var(--ink-${ink})` }}
                title="Favorite"
              >
                <HeartIcon filled className="h-3.5 w-3.5" />
                <span className="sr-only">Favorite</span>
              </span>
            )}
            {photos.length > 0 && (
              <span className="shrink-0 font-mono text-[11px] text-slate">
                <span aria-hidden>▣</span> {photos.length}
                <span className="sr-only">
                  {photos.length === 1 ? " photo" : " photos"}
                </span>
              </span>
            )}
          </span>

          {meta && (
            <span className="mt-0.5 block truncate text-sm text-slate">
              {meta}
            </span>
          )}

          {item.rating != null && (
            <span className="mt-1 block text-sm leading-none">
              <span style={{ color: `var(--ink-${ink})` }}>
                {"★".repeat(item.rating)}
              </span>
              <span className="text-rule">{"★".repeat(5 - item.rating)}</span>
            </span>
          )}
        </summary>

        <div className="border-t border-rule px-4 pt-3 pb-4">
          {item.visited && item.visitedAt && (
            <p className="mb-3 font-mono text-[11px] tracking-widest text-slate uppercase">
              Stamped{" "}
              <span style={{ color: `var(--ink-${ink})` }}>
                {stampDate(new Date(item.visitedAt)).month}{" "}
                {stampDate(new Date(item.visitedAt)).day}
              </span>
            </p>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const ratingRaw = String(data.get("rating") ?? "");
              void updateItemDetails(item.id, {
                name: String(data.get("name") ?? ""),
                notes: String(data.get("notes") ?? "") || null,
                address: String(data.get("address") ?? "") || null,
                rating: ratingRaw ? Number(ratingRaw) : null,
                url: String(data.get("url") ?? "") || null,
              });
              // Collapse so the saved values are visible on the row.
              (event.currentTarget.closest("details") as HTMLDetailsElement).open =
                false;
            }}
            className="flex flex-col gap-2.5"
          >
            <label className="flex flex-col gap-1">
              <span className={labelClass}>Place</span>
              <input
                name="name"
                defaultValue={item.name}
                maxLength={120}
                className={fieldClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className={labelClass}>Where</span>
              <input
                name="address"
                defaultValue={item.address ?? ""}
                placeholder="Address or neighborhood"
                className={fieldClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className={labelClass}>Notes</span>
              <textarea
                name="notes"
                defaultValue={item.notes ?? ""}
                rows={2}
                placeholder="What to order, who recommended it"
                className={fieldClass}
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className={labelClass}>Rating</span>
              <RatingInput defaultValue={item.rating} ink={ink} />
            </div>

            <label className="flex flex-col gap-1">
              <span className={labelClass}>Link</span>
              <input
                name="url"
                type="url"
                defaultValue={item.url ?? ""}
                placeholder="https://"
                className={`w-full ${fieldClass}`}
              />
            </label>

            <ItemPhotos
              userId={item.userId}
              itemId={item.id}
              name={item.name}
              photos={photos}
            />

            <div className="mt-1 flex items-center justify-between gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-sm font-medium text-ground"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                  <path
                    d="M5 12.5 10 17.5 19 7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Save
              </button>

              {/* Applies immediately, like the stamp — it is a mark, not a
                  field being edited, so it should not wait for Save. */}
              <button
                type="button"
                onClick={() => void setItemFavorite(item.id, !favorite)}
                aria-pressed={favorite}
                className="mr-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-slate transition-colors hover:text-ink"
                style={favorite ? { color: `var(--ink-${ink})` } : undefined}
              >
                <HeartIcon filled={favorite} />
                {favorite ? "Favorite" : "Mark favorite"}
              </button>

              <ConfirmButton
                icon
                label={`Remove ${item.name}`}
                question={`Remove “${item.name}”?`}
                confirmLabel="Remove"
                onConfirm={() => void deleteItem(item.id)}
              />
            </div>
          </form>
        </div>
      </details>

      {/* Also outside <details>, for the same reason as the stamp: content inside
          is hidden while the row is collapsed, which is when this must show. */}
      {askForRating && (
        <QuickRating
          itemId={item.id}
          name={item.name}
          ink={ink}
          onDone={() => onRatingDone?.()}
        />
      )}

      {/* Outside <details> so it stays visible when collapsed and never toggles it. */}
      <div className="absolute top-2.5 right-3">
        <StampButton
          id={item.id}
          name={item.name}
          visited={item.visited}
          visitedAt={item.visitedAt}
          ink={ink}
          onStamped={() => {
            setWashing(true);
            onStamped?.();
          }}
        />
      </div>
    </li>
  );
}
