/** On-device student identity. Never sent to a public API. */

export type StudentIdentity = {
  classForm: string;
  classNo: number;
};

const FULLWIDTH = /[\uFF01-\uFF5E]/g;

function fold(raw: string): string {
  return raw
    .replace(FULLWIDTH, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, "")
    .toUpperCase();
}

/** Hong Kong secondary class, e.g. 4A. Grades 1–6, classes A–F. */
export function normalizeClassForm(raw: string): string | null {
  const s = fold(raw);
  const match = s.match(/^([1-6])([A-F])$/);
  if (!match) return null;
  return `${match[1]}${match[2]}`;
}

/** Class number 1–40. Accepts 1 or 01. */
export function normalizeClassNo(raw: string): number | null {
  const s = fold(raw);
  if (!/^\d{1,2}$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1 || n > 40) return null;
  return n;
}

export function parseIdentity(classForm: string, classNo: string): StudentIdentity | null {
  const form = normalizeClassForm(classForm);
  const no = normalizeClassNo(classNo);
  if (!form || no == null) return null;
  return { classForm: form, classNo: no };
}

export function studentKey(id: StudentIdentity): string {
  return `${id.classForm}-${id.classNo}`;
}
