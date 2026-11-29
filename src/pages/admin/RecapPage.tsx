import { useState } from 'react';
import { Badge, Card, EmptyState, ErrorBanner, Field, LoadingState, PageHeader, TextInput } from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { getRecords, getStudents } from '../../lib/api';
import { todayInJakarta } from '../../lib/time';
import type { AttendanceStatus } from '../../lib/types';
import { dateRangeError, statusLabel } from '../../lib/validation';

const statuses: AttendanceStatus[] = ['present', 'late', 'absent', 'sick', 'excused'];

export function RecapPage() {
  const [from, setFrom] = useState(() => todayInJakarta());
  const [to, setTo] = useState(() => todayInJakarta());
  const rangeValid = !dateRangeError(from, to);

  const { data, loading, error } = useAsyncData(async () => {
    if (!rangeValid) return null;
    const [records, students] = await Promise.all([
      getRecords({ from, to, limit: 2000 }),
      getStudents()
    ]);
    const byStudent = new Map<string, Record<AttendanceStatus, number>>();
    for (const record of records) {
      const current = byStudent.get(record.student_id) ?? {
        present: 0,
        late: 0,
        absent: 0,
        sick: 0,
        excused: 0
      };
      current[record.status] += 1;
      byStudent.set(record.student_id, current);
    }
    return { records, students, byStudent };
  }, [from, to, rangeValid]);

  return (
    <>
      <PageHeader title="Rekap Kehadiran" subtitle="Rekapitulasi dihitung dari catatan presensi yang tersimpan." />
      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Field label="Dari tanggal">
          <TextInput
            type="date"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
          />
        </Field>
        <Field label="Sampai tanggal">
          <TextInput
            type="date"
            value={to}
            min={from}
            max={todayInJakarta()}
            onChange={(event) => setTo(event.target.value)}
          />
        </Field>
      </div>
      {!rangeValid && (
        <ErrorBanner message={dateRangeError(from, to)} />
      )}
      <ErrorBanner message={error} />
      {loading && rangeValid && <LoadingState />}
      {!loading && data && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-slate-900">Rekap per siswa</h2>
            <Badge tone="info">{data.records.length} catatan</Badge>
          </div>
          {data.byStudent.size === 0 ? (
            <EmptyState title="Tidak ada catatan pada rentang ini" description="Ubah rentang tanggal atau tunggu presensi masuk." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2">Siswa</th>
                    {statuses.map((status) => (
                      <th key={status} className="py-2 text-center">{statusLabel(status)}</th>
                    ))}
                    <th className="py-2 text-center">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...data.byStudent.entries()].map(([studentId, counts]) => (
                    <tr key={studentId}>
                      <td className="py-2 font-medium">
                        {data.students.find((student) => student.id === studentId)?.full_name ?? '-'}
                      </td>
                      {statuses.map((status) => (
                        <td key={status} className="py-2 text-center tabular-nums">{counts[status]}</td>
                      ))}
                      <td className="py-2 text-center font-semibold tabular-nums">
                        {statuses.reduce((total, status) => total + counts[status], 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
