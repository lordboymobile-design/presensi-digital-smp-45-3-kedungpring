import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  LoadingState,
  Modal,
  PageHeader,
  SelectInput,
  TextInput
} from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { getClasses, getStudents } from '../../lib/api';
import { errorMessage, requireSupabase } from '../../lib/supabase';
import type { Student } from '../../lib/types';
import { nameError, nisError, nisnError } from '../../lib/validation';

interface FormState {
  id: string | null;
  nis: string;
  nisn: string;
  full_name: string;
  class_id: string;
  gender: string;
  date_of_birth: string;
  is_active: boolean;
}

const emptyForm: FormState = {
  id: null,
  nis: '',
  nisn: '',
  full_name: '',
  class_id: '',
  gender: '',
  date_of_birth: '',
  is_active: true
};

export function StudentsPage() {
  const { data, loading, error, reload } = useAsyncData(async () => {
    const [students, classes] = await Promise.all([getStudents(), getClasses()]);
    return { students, classes };
  }, []);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!data) return [];
    if (!term) return data.students;
    return data.students.filter(
      (student) =>
        student.full_name.toLowerCase().includes(term) ||
        student.nis.toLowerCase().includes(term)
    );
  }, [data, search]);

  const openForm = (student?: Student) => {
    setFormError(null);
    setForm(
      student
        ? {
            id: student.id,
            nis: student.nis,
            nisn: student.nisn ?? '',
            full_name: student.full_name,
            class_id: student.class_id ?? '',
            gender: student.gender ?? '',
            date_of_birth: student.date_of_birth ?? '',
            is_active: student.is_active
          }
        : { ...emptyForm }
    );
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    const invalid =
      nisError(form.nis) ?? nisnError(form.nisn) ?? nameError(form.full_name);
    if (invalid) {
      setFormError(invalid);
      return;
    }

    setBusy(true);
    setFormError(null);
    const payload = {
      nis: form.nis.trim(),
      nisn: form.nisn.trim() || null,
      full_name: form.full_name.trim(),
      class_id: form.class_id || null,
      gender: form.gender || null,
      date_of_birth: form.date_of_birth || null,
      is_active: form.is_active
    };

    try {
      const client = requireSupabase();
      const result = form.id
        ? await client.from('students').update(payload).eq('id', form.id)
        : await client.from('students').insert(payload);
      if (result.error) throw new Error(errorMessage(result.error));
      setForm(null);
      reload();
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Data Siswa"
        subtitle="Data master siswa. Perubahan tersimpan langsung di Supabase."
        action={<Button onClick={() => openForm()}><Plus className="h-4 w-4" /> Tambah siswa</Button>}
      />
      <ErrorBanner message={error} />
      {loading && <LoadingState />}
      {!loading && data && (
        <Card>
          <div className="mb-4 relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama atau NIS"
              className="pl-9"
              aria-label="Cari siswa"
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title={data.students.length === 0 ? 'Belum ada data siswa' : 'Tidak ada hasil pencarian'}
              description="Tambahkan siswa melalui tombol Tambah siswa."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2">NIS</th>
                    <th className="py-2">Nama</th>
                    <th className="py-2">Kelas</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((student) => (
                    <tr key={student.id}>
                      <td className="py-2 font-mono text-xs">{student.nis}</td>
                      <td className="py-2 font-medium">
                        {student.full_name}
                        <span className="block text-xs text-slate-500">{student.nisn ?? 'NISN kosong'}</span>
                      </td>
                      <td className="py-2">
                        {data.classes.find((item) => item.id === student.class_id)?.name ?? '-'}
                      </td>
                      <td className="py-2">
                        <Badge tone={student.is_active ? 'success' : 'neutral'}>
                          {student.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className="py-2 text-right">
                        <Button variant="ghost" onClick={() => openForm(student)} aria-label={`Ubah ${student.full_name}`}>
                          <Pencil className="h-4 w-4" /> Ubah
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Modal
        open={form !== null}
        title={form?.id ? 'Ubah data siswa' : 'Tambah siswa'}
        onClose={() => setForm(null)}
      >
        {form && (
          <form onSubmit={save} className="space-y-4" noValidate>
            <ErrorBanner message={formError} />
            <Field label="NIS">
              <TextInput value={form.nis} onChange={(event) => setForm({ ...form, nis: event.target.value })} required />
            </Field>
            <Field label="NISN (opsional, 10 digit)">
              <TextInput value={form.nisn} onChange={(event) => setForm({ ...form, nisn: event.target.value })} />
            </Field>
            <Field label="Nama lengkap">
              <TextInput value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} required />
            </Field>
            <Field label="Kelas">
              <SelectInput value={form.class_id} onChange={(event) => setForm({ ...form, class_id: event.target.value })}>
                <option value="">Belum ditentukan</option>
                {data?.classes.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </SelectInput>
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Jenis kelamin">
                <SelectInput value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })}>
                  <option value="">Belum ditentukan</option>
                  <option value="male">Laki-laki</option>
                  <option value="female">Perempuan</option>
                </SelectInput>
              </Field>
              <Field label="Tanggal lahir">
                <TextInput type="date" value={form.date_of_birth} onChange={(event) => setForm({ ...form, date_of_birth: event.target.value })} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
                className="h-4 w-4 accent-teal-700"
              />
              Siswa aktif
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setForm(null)}>Batal</Button>
              <Button type="submit" loading={busy}>Simpan</Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
