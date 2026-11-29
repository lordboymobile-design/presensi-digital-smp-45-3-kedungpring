import { useState } from 'react';
import { Badge, Card, EmptyState, ErrorBanner, Field, LoadingState, PageHeader, TextInput } from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { getRecords, getStudents } from '../../lib/api';
import { formatDateTimeJakarta, todayInJakarta } from '../../lib/time';
import { dateRangeError, sessionLabel, statusLabel } from '../../lib/validation';

export function HistoryPage() {
  const [from, setFrom] = useState(() => todayInJakarta());
  const [to, setTo] = useState(() => todayInJakarta());
  const rangeValid = !dateRangeError(from, to);

  const { data, loading, error } = useAsyncData(async () => {
    if (!rangeValid) return null;
    const [records, students] = await Promise.all([
      getRecords({ from, to, limit: 500 }),
      getStudents()
    ]);
    return { records, students };
  }, [from, to, rangeValid]);

  return (
    <>
      <PageHeader title="Riwayat Presensi" subtitle="Catatan presensi dari database sekolah." />
      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Field label="Dari tanggal">
          <TextInput type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
        </Field>
        <Field label="Sampai tanggal">
          <TextInput type="date" value={to} min={from} max={todayInJakarta()} onChange={(event) => setTo(event.target.value)} />
        </Field>
      </div>
      <ErrorBanner message={!rangeValid ? dateRangeError(from, to) : error} />
      {loading && rangeValid && <LoadingState />}
      {!loading && data && (
        <Card>
          {data.records.length === 0 ? (
            <EmptyState title="Tidak ada catatan pada rentang ini" description="Ubah rentang tanggal untuk melihat riwayat lain." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2">Waktu</th>
                    <th className="py-2">Siswa</th>
                    <th className="py-2">Sesi</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.records.map((record) => (
                    <tr key={record.id}>
                      <td className="py-2 whitespace-nowrap text-slate-600">{formatDateTimeJakarta(record.recorded_at)}</td>
                      <td className="py-2 font-medium">{data.students.find((student) => student.id === record.student_id)?.full_name ?? '-'}</td>
                      <td className="py-2">{sessionLabel(record.session_type)}</td>
                      <td className="py-2"><Badge tone={record.status === 'late' ? 'warning' : 'success'}>{statusLabel(record.status)}</Badge></td>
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
