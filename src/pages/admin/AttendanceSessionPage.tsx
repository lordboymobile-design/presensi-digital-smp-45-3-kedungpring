import { useState } from 'react';
import { Badge, Card, EmptyState, ErrorBanner, Field, LoadingState, PageHeader, StatCard, TextInput } from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { getClasses, getRecords, getSchedules, getStudents } from '../../lib/api';
import { formatTimeJakarta, todayInJakarta } from '../../lib/time';
import type { SessionType } from '../../lib/types';
import { sessionLabel, statusLabel } from '../../lib/validation';

export function AttendanceSessionPage({ sessionType }: { sessionType: SessionType }) {
  const [date, setDate] = useState(() => todayInJakarta());
  const { data, loading, error } = useAsyncData(async () => {
    const [schedules, records, students, classes] = await Promise.all([
      getSchedules(date),
      getRecords({ sessionType, from: date, to: date, limit: 500 }),
      getStudents(),
      getClasses()
    ]);
    return { schedules, records, students, classes };
  }, [date, sessionType]);

  const relevantSchedules = data?.schedules.filter((item) => item.session_type === sessionType) ?? [];

  return (
    <>
      <PageHeader
        title={sessionLabel(sessionType)}
        subtitle="Data jadwal dan catatan yang tersimpan di database (bukan data contoh)."
      />
      <div className="mb-5 max-w-xs">
        <Field label="Tanggal (Asia/Jakarta)">
          <TextInput type="date" value={date} max={todayInJakarta()} onChange={(event) => setDate(event.target.value)} />
        </Field>
      </div>
      <ErrorBanner message={error} />
      {loading && <LoadingState />}
      {!loading && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard label="Jadwal sesi ini" value={relevantSchedules.length} />
            <StatCard label="Catatan terekam" value={data.records.length} />
            <StatCard label="Terlambat" value={data.records.filter((item) => item.status === 'late').length} />
          </div>

          <Card>
            <h2 className="mb-3 font-semibold text-slate-900">Jadwal hari ini</h2>
            {relevantSchedules.length === 0 ? (
              <EmptyState
                title="Belum ada jadwal untuk tanggal ini"
                description="Jadwal dibuat oleh administrator sesuai kebutuhan sekolah."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Kelas</th>
                      <th className="py-2">Jam</th>
                      <th className="py-2">Batas terlambat</th>
                      <th className="py-2">Status jadwal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {relevantSchedules.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 font-medium">{data.classes.find((itemClass) => itemClass.id === item.class_id)?.name ?? '-'}</td>
                        <td className="py-2">{item.expected_at} WIB</td>
                        <td className="py-2">{item.late_threshold_at ? `${item.late_threshold_at} WIB` : '-'}</td>
                        <td className="py-2"><Badge tone={item.is_active ? 'success' : 'neutral'}>{item.is_active ? 'Aktif' : 'Nonaktif'}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold text-slate-900">Catatan presensi</h2>
            {data.records.length === 0 ? (
              <EmptyState title="Belum ada catatan" description="Catatan masuk setelah presensi dikirim dari perangkat guru." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Siswa</th>
                      <th className="py-2">Waktu</th>
                      <th className="py-2">Status</th>
                      <th className="py-2">Sumber</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.records.map((record) => (
                      <tr key={record.id}>
                        <td className="py-2 font-medium">{data.students.find((student) => student.id === record.student_id)?.full_name ?? '-'}</td>
                        <td className="py-2">{formatTimeJakarta(record.recorded_at)}</td>
                        <td className="py-2"><Badge tone={record.status === 'late' ? 'warning' : 'success'}>{statusLabel(record.status)}</Badge></td>
                        <td className="py-2">{record.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
