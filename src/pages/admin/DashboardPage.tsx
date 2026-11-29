import { Link } from 'react-router-dom';
import { Card, EmptyState, ErrorBanner, LoadingState, PageHeader, StatCard, Badge } from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { countRows, getAcademicYears, getRecords, getStudents, getTeachers } from '../../lib/api';
import { formatTimeJakarta, todayInJakarta } from '../../lib/time';
import { sessionLabel, statusLabel } from '../../lib/validation';

export function DashboardPage() {
  const today = todayInJakarta();
  const { data, loading, error } = useAsyncData(async () => {
    const [students, teachers, classCount, years, todayRecords] = await Promise.all([
      getStudents(),
      getTeachers(),
      countRows('classes'),
      getAcademicYears(),
      getRecords({ from: today, to: today, limit: 5 })
    ]);
    return {
      studentCount: students.filter((student) => student.is_active).length,
      teacherCount: teachers.filter((teacher) => teacher.is_active).length,
      classCount,
      activeYear: years.find((year) => year.is_active) ?? null,
      students,
      todayRecords
    };
  }, []);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Ringkasan presensi ${today} (Asia/Jakarta)`}
      />
      <ErrorBanner message={error} />
      {loading && <LoadingState />}
      {!loading && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Siswa aktif" value={data.studentCount} />
            <StatCard label="Guru aktif" value={data.teacherCount} />
            <StatCard label="Kelas" value={data.classCount} />
            <StatCard
              label="Presensi hari ini"
              value={data.todayRecords.length}
              hint="5 catatan terakhir ditampilkan di bawah"
            />
          </div>

          <Card>
            <h2 className="font-semibold text-slate-900">Tahun pelajaran aktif</h2>
            {data.activeYear ? (
              <p className="mt-2 text-sm text-slate-600">
                {data.activeYear.name} — Semester {data.activeYear.semester}
              </p>
            ) : (
              <p className="mt-2 text-sm text-amber-700">
                Belum ada tahun pelajaran aktif. Isi melalui menu Tahun Pelajaran.
              </p>
            )}
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900">Catatan terakhir</h2>
              <Link to="/admin/recap" className="text-sm font-semibold text-teal-700 hover:underline">
                Lihat rekap
              </Link>
            </div>
            {data.todayRecords.length === 0 ? (
              <EmptyState
                title="Belum ada catatan presensi hari ini"
                description="Catatan akan muncul setelah perangkat/scanner mengirim presensi."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Siswa</th>
                      <th className="py-2">Sesi</th>
                      <th className="py-2">Waktu</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.todayRecords.map((record) => (
                      <tr key={record.id}>
                        <td className="py-2 font-medium">
                          {data.students.find((student) => student.id === record.student_id)?.full_name ?? '-'}
                        </td>
                        <td className="py-2">{sessionLabel(record.session_type)}</td>
                        <td className="py-2">{formatTimeJakarta(record.recorded_at)}</td>
                        <td className="py-2"><Badge tone={record.status === 'late' ? 'warning' : 'success'}>{statusLabel(record.status)}</Badge></td>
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
