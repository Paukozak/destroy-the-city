import { DAY_IDS } from '../../shared/days';

export type DayInput =
  | { readonly ok: true; readonly dayId: string }
  | { readonly ok: false; readonly message: string };

/**
 * Reads the day id a moderator typed (or picked) in the "Create post for day..." form and
 * checks it against the catalog. A string field gives a string and a select field gives a list
 * of strings, so both are accepted. "3" and "03" mean "003". Anything that is not a catalog
 * day is refused with a message that lists the valid ids.
 */
export function parseDayInput(
  raw: unknown,
  ids: readonly string[] = DAY_IDS
): DayInput {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const valid = `Valid days: ${ids.join(', ')}`;
  if (typeof value !== 'string' || value.trim() === '') {
    return { ok: false, message: `Type a day id. ${valid}` };
  }
  const typed = value.trim();
  const padded = /^\d{1,3}$/.test(typed) ? typed.padStart(3, '0') : typed;
  if (!ids.includes(padded)) {
    return { ok: false, message: `Unknown day "${typed}". ${valid}` };
  }
  return { ok: true, dayId: padded };
}
