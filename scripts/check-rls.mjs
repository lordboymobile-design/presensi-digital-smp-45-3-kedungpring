import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const sql = files.map((f) => readFileSync(join(dir.pathname, f), 'utf8')).join('\n');

const tables = [
  'profiles', 'students', 'classes', 'academic_years', 'student_qr_codes',
  'attendance_records', 'attendance_schedules', 'devices', 'attendance_audit_logs',
  'school_settings'
];

const missing = tables.filter(
  (t) => !new RegExp(`alter table public\\.${t}\\s+enable row level security`, 'i').test(sql)
);
const policyCount = (sql.match(/create policy /gi) ?? []).length;

if (missing.length) {
  console.error(`RLS belum aktif untuk: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`OK: RLS aktif pada ${tables.length}/${tables.length} tabel; ${policyCount} kebijakan ditemukan.`);
