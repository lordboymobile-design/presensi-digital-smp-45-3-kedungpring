import { useState, type FormEvent } from 'react';
import { Plus, UserRoundCheck, UserRoundX } from 'lucide-react';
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
  TextInput
} from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { createTeacherAccount, getTeachers } from '../../lib/api';
import { errorMessage, requireSupabase } from '../../lib/supabase';
import { emailError, nameError, passwordError } from '../../lib/validation';

export function TeachersPage() {
  const { data, loading, error, reload } = useAsyncData(() => getTeachers(), []);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const createTeacher = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = emailError(email) ?? nameError(fullName) ?? passwordError(password);
    if (invalid) {
      setFormError(invalid);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      // Kata sandi dikirim aman lewat HTTPS ke Edge Function; service_role tidak pernah ke browser.
      await createTeacherAccount({
        email: email.trim(),
        fullName: fullName.trim(),
        password
      });
      setOpen(false);
      setEmail('');
      setFullName('');
      setPassword('');
      reload();
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (id: string, current: boolean) => {
    setFormError(null);
    const { error: rpcError } = await requireSupabase().rpc('set_teacher_active', {
      p_user_id: id,
      p_active: !current
    });
    if (rpcError) {
      setFormError(errorMessage(rpcError));
      return;
    }
    reload();
  };

  return (
    <>
      <PageHeader
        title="Data Guru"
        subtitle="Pendaftaran publik dinonaktifkan. Akun guru hanya dibuat administrator."
        action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Tambah guru</Button>}
      />
      <ErrorBanner message={error ?? formError} />
      {loading && <LoadingState />}
      {!loading && (
        <Card>
          {!data || data.length === 0 ? (
            <EmptyState title="Belum ada akun guru" description="Gunakan tombol Tambah guru untuk membuat akun." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2">Nama</th>
                    <th className="py-2">Email</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.map((teacher) => (
                    <tr key={teacher.id}>
                      <td className="py-2 font-medium">{teacher.full_name}</td>
                      <td className="py-2 text-slate-600">{teacher.email ?? '-'}</td>
                      <td className="py-2">
                        <Badge tone={teacher.is_active ? 'success' : 'neutral'}>
                          {teacher.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className="py-2 text-right">
                        <Button
                          variant={teacher.is_active ? 'secondary' : 'primary'}
                          onClick={() => toggleActive(teacher.id, teacher.is_active)}
                        >
                          {teacher.is_active ? <UserRoundX className="h-4 w-4" /> : <UserRoundCheck className="h-4 w-4" />}
                          {teacher.is_active ? 'Nonaktifkan' : 'Aktifkan'}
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

      <Modal open={open} title="Tambah akun guru" onClose={() => setOpen(false)}>
        <form onSubmit={createTeacher} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Email">
            <TextInput type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="off" />
          </Field>
          <Field label="Nama lengkap">
            <TextInput value={fullName} onChange={(event) => setFullName(event.target.value)} required autoComplete="off" />
          </Field>
          <Field label="Kata sandi awal" hint="Minimal 10 karakter, memuat huruf besar, kecil, dan angka.">
            <TextInput type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="new-password" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit" loading={busy}>Buat akun</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
