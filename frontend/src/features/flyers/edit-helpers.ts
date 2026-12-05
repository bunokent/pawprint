/** Pure helpers shared by the owner-only flyer edit UI and its tests. */

/** The API exposes the creator id directly, so ownership is a direct id match. */
export function isFlyerOwner(
  flyer: { creator: string } | null | undefined,
  user: { id: string } | null | undefined,
): boolean {
  return Boolean(flyer && user && flyer.creator === user.id);
}

const pad = (value: number) => String(value).padStart(2, "0");
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** ISO timestamp → the local `YYYY-MM-DD` value a date input needs. */
export function toDateInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * date input value (`YYYY-MM-DD`) → ISO timestamp at local midnight;
 * blank/invalid values become null so the API stores only the calendar day.
 */
export function toIsoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const parts = DATE_ONLY.exec(value);
  if (!parts) return null;
  const [year, month, day] = parts.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date.toISOString();
}

/** API tag array → the comma-separated text used by the pet form inputs. */
export function tagsText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value.filter((tag): tag is string => typeof tag === "string" && Boolean(tag.trim())).join(", ");
}

/** A saved storage key is required before an edit can be submitted. */
export function hasPhotoInput(key: string | null | undefined): boolean {
  return Boolean(key && key.trim());
}

/** Resolved flyers are final: their flyer and pet details cannot be edited. */
export function isFlyerEditable(flyer: { status?: string | null } | null | undefined): boolean {
  return Boolean(flyer && flyer.status !== "resolved");
}
