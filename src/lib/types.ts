export type Role = 'administrator' | 'teacher';
export type SessionType = 'check_in' | 'check_out';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'sick' | 'excused';
export type AttendanceSource = 'scanner' | 'manual' | 'sync';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  semester: number;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface ClassRow {
  id: string;
  name: string;
  grade_level: number;
  academic_year_id: string;
  homeroom_teacher_id: string | null;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string | null;
  full_name: string;
  class_id: string | null;
  gender: 'male' | 'female' | null;
  date_of_birth: string | null;
  is_active: boolean;
}

export interface QrCodeRow {
  id: string;
  student_id: string;
  payload: string;
  issued_at: string;
  revoked_at: string | null;
  is_active: boolean;
}

export interface AttendanceSchedule {
  id: string;
  academic_year_id: string;
  class_id: string;
  attendance_date: string;
  session_type: SessionType;
  expected_at: string;
  late_threshold_at: string | null;
  is_active: boolean;
}

export interface Device {
  id: string;
  device_identifier: string;
  label: string;
  registered_to: string | null;
  is_active: boolean;
  last_seen_at: string | null;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  schedule_id: string | null;
  qr_code_id: string | null;
  session_type: SessionType;
  recorded_at: string;
  status: AttendanceStatus;
  source: AttendanceSource;
  sync_id: string | null;
  device_id: string | null;
  created_by: string | null;
  notes: string | null;
}

export interface AttendanceAuditLog {
  id: number;
  table_name: string;
  record_id: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  actor_id: string | null;
  occurred_at: string;
}

export interface SchoolSettings {
  id: 'main';
  school_name: string;
  npsn: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_path: string | null;
  updated_by: string | null;
  updated_at: string;
}

export type SchoolSettingsInput = Pick<
  SchoolSettings,
  'school_name' | 'npsn' | 'address' | 'phone' | 'email' | 'website' | 'logo_path'
>;
