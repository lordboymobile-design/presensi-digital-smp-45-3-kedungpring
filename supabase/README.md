# Panduan Supabase

## Status project sungguhan

Project `murcpzbqsoptjnbkuzky` (`https://murcpzbqsoptjnbkuzky.supabase.co`) sudah siap:

- Ketiga migrasi berhasil dijalankan; 10 tabel ber-RLS, 36 kebijakan publik, dan 4 kebijakan Storage. Migrasi 3 (`school_settings` + bucket logo) sudah aktif di project sungguhan dan diverifikasi langsung.
- `.env` berisi Project URL dan publishable key yang sudah divalidasi.
- *Allow new users to sign up* sudah dimatikan.
- Administrator dibuat melalui Auth Admin API. **Catatan penting:** pengguna yang hanya disisipkan langsung ke `auth.users` lewat SQL tidak dikenal oleh layanan Auth pada project ini dan tidak bisa login. Pembuatan akun guru harus melalui Edge Function `create-teacher` yang memanggil Auth Admin API, bukan RPC lama `create_teacher_account`.

## Langkah 1 — Migrasi

Buka Supabase Dashboard → SQL Editor, jalankan berurutan:

1. `migrations/20261129000001_foundation.sql`
2. `migrations/20261129000002_policies_rpc.sql`
3. `migrations/20261129000003_school_settings.sql`

Migrasi 1 bersifat idempoten untuk struktur dasar (`create table if not exists`, `create index if not exists`). Migrasi 3 memakai `drop policy if exists` sehingga aman dijalankan ulang. Migrasi 2 membuat kebijakan tanpa `if not exists`; jangan menjalankannya dua kali pada project yang sama tanpa membersihkan policy lama.

## Langkah 2 — Administrator pertama

```bash
npm run hash:admin -- "kata-sandi-administrator-yang-kuat"
```

Salin hash yang muncul ke `bootstrap-admin.sql.template`, ganti juga email dan nama, lalu jalankan di SQL Editor **hanya sekali**. Template menolak eksekusi bila administrator sudah ada dan menolak hash yang bukan bcrypt.

Verifikasi:

```sql
select p.email, pr.full_name, pr.role, pr.is_active
from auth.users p
join public.profiles pr on pr.id = p.id;
```

## Langkah 3 — Autentikasi

- Matikan `Allow new users to sign up` pada Authentication → Providers → Email.
- Pastikan email confirmation sesuai kebijakan sekolah; bootstrap sudah menandai email sebagai terverifikasi.
- Hanya administrator yang dapat membuat akun guru, melalui halaman Data Guru yang memanggil Edge Function `create-teacher`.
- Edge Function memverifikasi JWT administrator, memakai `service_role` hanya di server, membuat user lewat Auth Admin API, lalu menulis profil `teacher`. Kata sandi dikirim sekali lewat HTTPS dan tidak disimpan di repo/log.
- Status akun guru diubah lewat RPC `set_teacher_active`; selain `profiles.is_active`, RPC ini mengisi `banned_until` agar login diblokir.

## Langkah 4 — Deploy Edge Function pembuat akun guru

Source ada di `functions/create-teacher/index.ts`. Deploy dari root proyek:

```bash
npm run deploy:create-teacher
```

Perintah ini membutuhkan `SUPABASE_PAT` dengan izin `edge_functions:write`, yang disuntikkan lewat kartu rahasia dan tidak ditulis ke file. Function dibuat dengan `verify_jwt = true`, jadi hanya sesi Supabase yang sah yang bisa memanggilnya; di dalam function administrator diperiksa lagi dari tabel `profiles`.

Status saat ini: function `create-teacher` aktif dengan kode dari `functions/create-teacher/index.ts`. Uji endpoint: tanpa JWT → 401 `Autentikasi diperlukan`; JWT tidak valid → 401 `Invalid JWT`. Function siap dipanggil dari halaman Data Guru oleh administrator. Deploy otomatis via PAT tidak bisa dipakai karena token tidak memiliki izin `edge_functions:write`.

## Langkah 5 — Environment frontend

```bash
cp .env.example .env
```

Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Keduanya publik dan tetap dibatasi RLS. Jangan pernah mengisi `VITE_SUPABASE_SERVICE_ROLE_KEY` atau varian sejenis.

## Langkah 6 — Identitas sekolah dan profil administrator (Tahap 3)

Buka halaman **Pengaturan** di aplikasi untuk mengisi nama sekolah, NPSN, alamat, telepon, email, website, dan logo. Baris `school_settings` dibuat otomatis saat administrator pertama kali menyimpan; tidak ada data dummy bawaan. Logo diunggah ke bucket publik `school-assets` pada jalur tetap `logo/current` dan dapat diganti atau dihapus dari halaman yang sama.

Halaman **Profil Administrator** mengubah nama, telepon, email, dan kata sandi akun yang sedang masuk. Perubahan email memakai alur Supabase Auth dan menunggu konfirmasi bila diaktifkan; trigger `auth_users_sync_profile_email` menyamakan `profiles.email` setelah konfirmasi. Kata sandi baru diverifikasi dengan kata sandi saat ini dan tidak disimpan di repo.

## Catatan keamanan

- Semua 10 tabel publik memiliki RLS. `anon` hanya mendapat `select` pada `school_settings` agar halaman login bisa menampilkan identitas sekolah; tabel lain tetap tidak dapat dibaca `anon`.
- Bucket `school-assets` publik untuk pembacaan logo, tetapi kebijakan Storage hanya mengizinkan administrator menulis/menghapus `logo/current`; jenis dan ukuran file juga divalidasi di frontend.
- Fungsi `set_teacher_active` dan `issue_student_qr_code` memakai `SECURITY DEFINER`, memeriksa `is_admin()`, serta EXECUTE hanya untuk `authenticated`. RPC `create_teacher_account` masih ada di migrasi lama tetapi tidak dipakai frontend karena jalur `auth.users` langsung tidak bekerja pada project ini.
- Trigger audit menulis ke `attendance_audit_logs` menggunakan hak `SECURITY DEFINER` agar klien tidak bisa memalsukan log.
- Pengguna tidak dapat mengubah role atau status akunnya sendiri.
- Akun guru yang dinonaktifkan juga mendapat `banned_until` di `auth.users`.

## Pengujian lokal tanpa project Supabase

```bash
npm run test:sql
```

Script ini menjalankan ketiga migrasi dan template bootstrap pada PostgreSQL dalam-memory (PGlite), dengan stub tabel `auth.users`/`auth.identities`, `storage.buckets`/`storage.objects`, dan `auth.uid()`. Data uji hanya ada di memori dan tidak pernah dipakai aplikasi produksi.
