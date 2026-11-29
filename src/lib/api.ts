import { FunctionsHttpError } from '@supabase/supabase-js';
import { errorMessage, requireSupabase } from './supabase';
import type {
  AcademicYear,
  AttendanceRecord,
  AttendanceSchedule,
  AttendanceSource,
  AttendanceStatus,
  ClassRow,
  Device,
  Profile,
  QrCodeRow,
  SchoolSettings,
  SchoolSettingsInput,
  SessionType,
  Student
} from './types';

async function unwrap<T>(query: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(errorMessage(error));
  return data as T;
}

export async function getAcademicYears(): Promise<AcademicYear[]> {
  return unwrap<AcademicYear[]>(
    requireSupabase().from('academic_years').select('*').order('name', { ascending: false })
  );
}

export async function getClasses(): Promise<ClassRow[]> {
  return unwrap<ClassRow[]>(
    requireSupabase().from('classes').select('*').order('name', { ascending: true })
  );
}

export async function getStudents(): Promise<Student[]> {
  return unwrap<Student[]>(
    requireSupabase().from('students').select('*').order('full_name', { ascending: true })
  );
}

export async function getTeachers(): Promise<Profile[]> {
  return unwrap<Profile[]>(
    requireSupabase()
      .from('profiles')
      .select('*')
      .eq('role', 'teacher')
      .order('full_name', { ascending: true })
  );
}

export async function getQrCodes(): Promise<QrCodeRow[]> {
  return unwrap<QrCodeRow[]>(
    requireSupabase().from('student_qr_codes').select('*').order('issued_at', { ascending: false })
  );
}

export async function getSchedules(date: string): Promise<AttendanceSchedule[]> {
  return unwrap<AttendanceSchedule[]>(
    requireSupabase()
      .from('attendance_schedules')
      .select('*')
      .eq('attendance_date', date)
      .order('expected_at', { ascending: true })
  );
}

export interface RecordFilter {
  sessionType?: SessionType;
  from?: string;
  to?: string;
  limit?: number;
}

export async function getRecords(filter: RecordFilter = {}): Promise<AttendanceRecord[]> {
  let query = requireSupabase()
    .from('attendance_records')
    .select('*')
    .order('recorded_at', { ascending: false })
    .limit(filter.limit ?? 500);
  if (filter.sessionType) query = query.eq('session_type', filter.sessionType);
  if (filter.from) query = query.gte('recorded_at', `${filter.from}T00:00:00+07:00`);
  if (filter.to) query = query.lt('recorded_at', `${filter.to}T00:00:00+07:00`);
  return unwrap<AttendanceRecord[]>(query);
}

export async function getDevices(): Promise<Device[]> {
  return unwrap<Device[]>(requireSupabase().from('devices').select('*').order('created_at'));
}

export async function countRows(table: 'students' | 'profiles' | 'classes' | 'academic_years' | 'attendance_records'): Promise<number> {
  const { count, error } = await requireSupabase()
    .from(table)
    .select('id', { count: 'exact', head: true });
  if (error) throw new Error(errorMessage(error));
  return count ?? 0;
}

async function maybeOne<T>(query: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T | null> {
  const { data, error } = await query;
  if (error) throw new Error(errorMessage(error));
  return data as T | null;
}

function nextDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

/** Kartu QR aktif dicari dari payload yang berhasil dipindai. */
export async function getQrCodeByPayload(payload: string): Promise<QrCodeRow | null> {
  return maybeOne<QrCodeRow>(
    requireSupabase().from('student_qr_codes').select('*').eq('payload', payload).maybeSingle()
  );
}

export async function getStudentById(id: string): Promise<Student | null> {
  return maybeOne<Student>(
    requireSupabase().from('students').select('*').eq('id', id).maybeSingle()
  );
}

export async function getScheduleForSession(
  date: string,
  classId: string,
  sessionType: SessionType
): Promise<AttendanceSchedule | null> {
  return maybeOne<AttendanceSchedule>(
    requireSupabase()
      .from('attendance_schedules')
      .select('*')
      .eq('attendance_date', date)
      .eq('class_id', classId)
      .eq('session_type', sessionType)
      .eq('is_active', true)
      .maybeSingle()
  );
}

export interface RecordLookup {
  studentId: string;
  sessionType: SessionType;
  date: string;
  scheduleId?: string | null;
}

/** Mencegah presensi ganda dalam satu hari WIB untuk siswa dan sesi yang sama. */
export async function findAttendanceRecord(lookup: RecordLookup): Promise<AttendanceRecord | null> {
  // Rentang tanggal dipakai agar duplikat tetap terdeteksi walau jadwal dibuat setelah pemindaian.
  const query = requireSupabase()
    .from('attendance_records')
    .select('*')
    .eq('student_id', lookup.studentId)
    .eq('session_type', lookup.sessionType)
    .gte('recorded_at', `${lookup.date}T00:00:00+07:00`)
    .lt('recorded_at', `${nextDate(lookup.date)}T00:00:00+07:00`);
  return maybeOne<AttendanceRecord>(query.limit(1).maybeSingle());
}

export interface AttendanceRecordInput {
  student_id: string;
  schedule_id: string | null;
  qr_code_id: string | null;
  session_type: SessionType;
  status: AttendanceStatus;
  source: AttendanceSource;
  sync_id: string | null;
  created_by: string;
  recorded_at: string;
  notes?: string | null;
}

/** Satu-satunya jalur tulis presensi dari klien; RLS memeriksa created_by = auth.uid(). */
export async function insertAttendanceRecord(input: AttendanceRecordInput): Promise<AttendanceRecord> {
  const { data, error } = await requireSupabase()
    .from('attendance_records')
    .insert(input)
    .select()
    .single();
  if (error) {
    const failure = new Error(errorMessage(error)) as Error & { code?: string };
    failure.code = error.code;
    throw failure;
  }
  return data as AttendanceRecord;
}

export interface TeacherAccountInput {
  email: string;
  fullName: string;
  password: string;
}

/** Membuat akun guru lewat Edge Function yang memakai service_role di server. */
export async function createTeacherAccount(input: TeacherAccountInput): Promise<{ id: string }> {
  const { data, error } = await requireSupabase().functions.invoke('create-teacher', {
    body: {
      email: input.email,
      full_name: input.fullName,
      password: input.password
    }
  });

  if (error) {
    if (error instanceof FunctionsHttpError) {
      const details = await error.context.json().catch(() => null) as { error?: string } | null;
      if (details?.error) throw new Error(details.error);
    }
    throw new Error(errorMessage(error));
  }
  return data as { id: string };
}

export async function getSchoolSettings(): Promise<SchoolSettings | null> {
  return maybeOne<SchoolSettings>(
    requireSupabase().from('school_settings').select('*').eq('id', 'main').maybeSingle()
  );
}

export async function saveSchoolSettings(input: SchoolSettingsInput): Promise<SchoolSettings> {
  return unwrap<SchoolSettings>(
    requireSupabase()
      .from('school_settings')
      .upsert({ id: 'main', ...input }, { onConflict: 'id' })
      .select()
      .single()
  );
}
