// Session length ("how long does one session run") — shared by the
// availability editor (slot spacing) and the manual-scheduling / past-session /
// edit-session forms (per-appointment length), so they all offer the same
// choices.
//
// A session staff type by hand may start at any hour and last any length under
// 24 hours: an End earlier than the Start means it finishes the next day. The
// backend applies the same rule (server/time.ts).

// Bounds for DEFAULTS only (a service's length, availability slot spacing).
export const MIN_SESSION_MINUTES = 15;
export const MAX_SESSION_MINUTES = 240;
export const DEFAULT_SESSION_MINUTES = 60;
const MINUTES_PER_DAY = 24 * 60;

// Same labels the availability editor has always shown: "60 min", "90 min", "2 hrs".
// Very long sessions read as "9 hrs 20 min", so a mistyped AM/PM stands out.
export function formatSessionLength(minutes: number): string {
  if (minutes > 60 && minutes % 60 === 0) return `${minutes / 60} hrs`;
  if (minutes > MAX_SESSION_MINUTES) return `${Math.floor(minutes / 60)} hrs ${minutes % 60} min`;
  return `${minutes} min`;
}

const PRESET_MINUTES = [15, 30, 45, 50, 60, 75, 90, 120, 150, 180];

// The dropdown options. `current` (e.g. a service's own 40-minute length, or an
// existing appointment's odd length) is included when it isn't one of the
// presets, so the select never shows a blank for a value that is actually set.
export function sessionLengthOptions(current?: number | null): { value: number; label: string }[] {
  const values = current && !PRESET_MINUTES.includes(current) && current >= MIN_SESSION_MINUTES && current <= MAX_SESSION_MINUTES
    ? [...PRESET_MINUTES, current].sort((a, b) => a - b)
    : PRESET_MINUTES;
  return values.map(value => ({ value, label: formatSessionLength(value) }));
}

// Mirrors SessionDurations.parseServiceDuration on the backend: a service's
// free-text duration ("50 min", "1 hr", "1.5 hours", "1h30m") in minutes,
// DEFAULT_SESSION_MINUTES when it can't be understood or is out of range.
export function parseServiceDuration(text?: string | null): number {
  if (!text || !text.trim()) return DEFAULT_SESSION_MINUTES;
  const s = text.trim().toLowerCase();

  let total = 0;
  let found = false;
  const h = s.match(/(\d+(?:\.\d+)?)\s*(?:hours|hour|hrs|hr|h)(?![a-z])/);
  if (h) { total += parseFloat(h[1]) * 60; found = true; }
  const m = s.match(/(\d+(?:\.\d+)?)\s*(?:minutes|minute|mins|min|m)(?![a-z])/);
  if (m) { total += parseFloat(m[1]); found = true; }
  if (!found) {
    const n = s.match(/(\d+(?:\.\d+)?)/);
    if (n) { total = parseFloat(n[1]); found = true; }
  }
  if (!found) return DEFAULT_SESSION_MINUTES;

  const minutes = Math.round(total);
  return minutes >= MIN_SESSION_MINUTES && minutes <= MAX_SESSION_MINUTES ? minutes : DEFAULT_SESSION_MINUTES;
}

function toMinuteOfDay(time?: string | null): number | null {
  const match = time?.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h * 60 + m;
}

// Whole minutes between two "HH:mm[:ss]" strings, across midnight if need be;
// 0 when either is missing or the range is empty (e.g. a demo-call placeholder
// stored as 00:00–00:00).
export function minutesBetween(start?: string | null, end?: string | null): number {
  const s = toMinuteOfDay(start);
  const e = toMinuteOfDay(end);
  if (s === null || e === null) return 0;
  return (e - s + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

// Whether a session with these times finishes on the day after it starts.
export function endsNextDay(start?: string | null, end?: string | null): boolean {
  const s = toMinuteOfDay(start);
  const e = toMinuteOfDay(end);
  return s !== null && e !== null && e < s;
}

// Why a typed Start/End pair can't be booked, or null when it's fine (or not
// filled in yet — the form decides whether a missing value blocks saving).
export function sessionRangeError(start?: string | null, end?: string | null): string | null {
  if (!start || !end) return null;
  const s = toMinuteOfDay(start);
  const e = toMinuteOfDay(end);
  if (s === null || e === null) return "Enter both times as hours and minutes.";
  if (e === s) return "Start and End can't be the same time.";
  return null;
}

// "13:30:00" -> "13:30" (what <input type="time"> wants — a value with seconds
// makes the browser show a seconds field).
export const toHm = (time?: string | null): string => (time ? time.slice(0, 5) : "");

// "13:05" -> "1:05 PM" — how times are shown on the scheduling forms, so AM/PM is
// always explicit no matter whether the computer is set to a 12- or 24-hour clock.
export function format12(time?: string | null): string {
  const s = toMinuteOfDay(time);
  if (s === null) return "";
  const h = Math.floor(s / 60);
  const m = s % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export type Meridiem = "AM" | "PM" | "";

// "13:05" -> { hour: "1", minute: "05", mer: "PM" } (empty parts for "").
export function parts12(time?: string | null): { hour: string; minute: string; mer: Meridiem } {
  const s = toMinuteOfDay(time);
  if (s === null) return { hour: "", minute: "", mer: "" };
  const h = Math.floor(s / 60);
  return { hour: String(h % 12 === 0 ? 12 : h % 12), minute: String(s % 60).padStart(2, "0"), mer: h >= 12 ? "PM" : "AM" };
}

// The reverse: 12-hour parts -> "HH:mm", or "" while any part is missing or out of range.
export function from12(hour: string, minute: string, mer: string): string {
  const h = Number(hour);
  const m = Number(minute);
  if (!/^\d{1,2}$/.test(hour) || h < 1 || h > 12) return "";
  if (!/^\d{2}$/.test(minute) || m > 59) return "";
  if (mer !== "AM" && mer !== "PM") return "";
  const h24 = (h % 12) + (mer === "PM" ? 12 : 0);
  return `${String(h24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// "09:00" + 90 -> "10:30", wrapping past midnight ("23:30" + 60 -> "00:30").
// Null only when `time` isn't a time.
export function addMinutesToTime(time: string, minutes: number): string | null {
  const s = toMinuteOfDay(time);
  if (s === null) return null;
  const end = (s + minutes) % MINUTES_PER_DAY;
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}
