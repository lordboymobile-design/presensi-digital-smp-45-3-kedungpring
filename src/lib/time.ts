import { SCHOOL_TIME_ZONE } from './env';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SCHOOL_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: SCHOOL_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
});

const timeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: SCHOOL_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
});

/** Tanggal hari ini menurut zona waktu sekolah (Asia/Jakarta), format YYYY-MM-DD. */
export function todayInJakarta(now: Date = new Date()): string {
  return dateFormatter.format(now);
}

export function formatDateTimeJakarta(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '-' : dateTimeFormatter.format(date).replace(' pukul ', ', ');
}

export function formatTimeJakarta(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '-' : timeFormatter.format(date);
}

export function formatDisplayDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : dateTimeFormatter.format(parsed).split(',')[0];
}

export function formatDateInput(date: Date = new Date()): string {
  return todayInJakarta(date);
}

export function timeWithZone(time: string | null): string {
  return time ? `${time} WIB` : '-';
}
