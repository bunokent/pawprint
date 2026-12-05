import { z } from "zod";

/** Date inputs emit `YYYY-MM-DD`. */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const PHONE_CHARACTERS = /^[+()\d\s.-]+$/;
// Philippine mobiles are 9XX XXXXXXX; landlines use area code 2 or 3X–8X.
// Both may be typed with 0, 63 or +63 in front. The backend is authoritative.
const PH_MOBILE_DIGITS = /^(?:63|0)?9\d{9}$/;
const PH_LANDLINE_DIGITS = /^(?:63|0)?(?:2|[3-8]\d)\d{7,8}$/;
export const PHONE_ERROR = "Enter a valid Philippine phone number (e.g. 0917 123 4567).";

const pad = (value: number) => String(value).padStart(2, "0");

/** Today's local calendar day as the `YYYY-MM-DD` an input would emit. */
function todayDateInput(): string {
  const today = new Date();
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

export function isValidDateInput(value: string): boolean {
  const parts = DATE_ONLY.exec(value);
  if (!parts) return false;
  const [year, month, day] = parts.slice(1).map(Number);
  // JS Date maps years 0–99 to 1900–1999, so reject them explicitly.
  if (year < 1900) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** A calendar date later than today is in the future; today itself is allowed. */
export function isFutureDateInput(value: string): boolean {
  return isValidDateInput(value) && value > todayDateInput();
}

/**
 * Date field shared by lost/found flyer details. Optional by default;
 * pass `requiredMessage` for modes where the detail is essential. Rejects
 * impossible calendar values and future days (e.g. a typo'ed year).
 */
export function dateInputSchema(requiredMessage?: string) {
  const base = z.string().trim();
  return (requiredMessage ? base.min(1, requiredMessage) : base)
    .refine((value) => value === "" || isValidDateInput(value), "Enter a valid date.")
    .refine(
      (value) => value === "" || !isFutureDateInput(value),
      "The date cannot be in the future.",
    );
}

/** Philippine mobile/landline shapes, allowing the separators people actually type. */
export function isValidPhone(value: string): boolean {
  if (!PHONE_CHARACTERS.test(value)) return false;
  const digits = value.replace(/\D/g, "");
  return PH_MOBILE_DIGITS.test(digits) || PH_LANDLINE_DIGITS.test(digits);
}

export function phoneSchema(message = PHONE_ERROR) {
  return z
    .string()
    .trim()
    .max(32, "Keep the phone number under 32 characters.")
    .refine((value) => value === "" || isValidPhone(value), message);
}

/** Trims before validating so " name@x.com " is accepted as an email. */
export function emailSchema(message = "Enter a valid email.") {
  return z.string().trim().pipe(z.email(message));
}

/** Whole years only — mirrors the backend's 0–50 constraint. */
export function ageSchema(message = "Enter an age from 0 to 50 years.") {
  return z.string().trim().regex(/^(?:[0-9]|[1-4]\d|50)$/, message);
}
