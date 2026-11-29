# Presensi Digital — SMP EMPAT LIMA 3 KEDUNGPRING

Aplikasi presensi digital SMP EMPAT LIMA 3 KEDUNGPRING: React + TypeScript + Tailwind CSS + Supabase + PWA, mobile-first, zona waktu `Asia/Jakarta`.

Tahap 1 (fondasi, RLS, login) sudah teruji. Tahap 2 menambahkan scanner QR dan sinkronisasi antrean presensi dengan validasi backend. Tahap 3 menambahkan pengelolaan identitas sekolah, logo, dan profil administrator.

## 1. Menjalankan proyek

```bash
npm install
cp .env.example .env
# Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY dari dashboard Supabase
npm run dev
```

Perintah penting:

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan Vite |
| `npm run build` | Typecheck + build produksi + service worker PWA |
| `npm run typecheck` | Pemeriksaan TypeScript |
| `npm test` | Tes unit (zona waktu, validasi, antrean, aturan presensi, sinkronisasi) |
| `npm run test:sql` | Uji migrasi, constraint, RLS, dan RPC di PostgreSQL dalam-memory |
| `npm run check:rls` | Pemeriksaan statis: 10 tabel memiliki RLS |
| `npm run hash:admin -- "kata-sandi"` | Membuat hash bcrypt administrator di terminal |
| `npm run setup:supabase:db` | Menjalankan migrasi + bootstrap administrator ke project sungguhan (butuh kredensial lewat kartu rahasia) |
| `npm run setup:key` | Menulis anon/publishable key ke `.env` setelah divalidasi |
| `npm run deploy:create-teacher` | Deploy Edge Function pembuat akun guru (butuh `SUPABASE_PAT` dengan izin `edge_functions:write`) |
| `npm run apply:school-settings` | Menjalankan migrasi Tahap 3 ke project sungguhan (butuh connection string atau kata sandi database lewat kartu rahasia) |
| `npm run icons` | Membuat ikon PWA PNG (tidak bergantung library) |

Project yang sudah disiapkan: `https://murcpzbqsoptjnbkuzky.supabase.co` (perhatikan `.supabase.co`, bukan `.supabase.com`).

## 2. Supabase

Lihat panduan lengkap di [`supabase/README.md`](supabase/README.md).

Ringkasannya:

1. Jalankan `supabase/migrations/20261129000001_foundation.sql`.
2. Jalankan `supabase/migrations/20261129000002_policies_rpc.sql`.
3. Jalankan `supabase/migrations/20261129000003_school_settings.sql` (tabel identitas sekolah + bucket logo).
4. Administrator sungguhan sudah dibuat melalui Auth Admin API; template SQL hanya artefak historis.
5. Matikan *public sign up* di Supabase → Authentication → Providers → Email (sudah dimatikan).
6. Isi `.env` dengan Project URL dan anon/public key. **Jangan** memakai `service_role` key di frontend.
7. Deploy `supabase/functions/create-teacher` agar administrator dapat membuat akun guru yang dikenal Auth. Kunci `service_role` hanya dipakai Edge Function di server.

## 3. Struktur folder

```
.
├── public/                     # ikon PWA, favicon
├── scripts/
│   ├── generate-admin-hash.mjs # hash bcrypt administrator
│   ├── generate-icons.py       # generator ikon PNG
│   ├── check-rls.mjs           # pemeriksaan statis RLS
│   ├── test-sql.mjs            # uji SQL di PGlite
│   ├── setup-supabase-db.mjs   # migrasi + bootstrap ke project sungguhan
│   ├── deploy-create-teacher.mjs # deploy Edge Function akun guru
│   └── write-anon-key.mjs      # validasi + penulisan anon/publishable key
├── supabase/
│   ├── migrations/
│   │   ├── 20261129000001_foundation.sql
│   │   ├── 20261129000002_policies_rpc.sql
│   │   └── 20261129000003_school_settings.sql
│   ├── functions/create-teacher/index.ts
│   ├── bootstrap-admin.sql.template
│   └── README.md
└── src/
    ├── main.tsx, App.tsx, index.css
    ├── components/             # layout admin/guru, route guard, UI dasar
    ├── hooks/                  # sesi/auth, identitas sekolah, status online, auto-sync
    ├── lib/
    │   ├── api.ts              # query/mutasi Supabase + invoke Edge Function
    │   ├── attendance.ts       # validasi kartu, jadwal, duplikat, input presensi
    │   ├── device.ts / env.ts / supabase.ts / school.ts
    │   ├── time.ts             # helper Asia/Jakarta
    │   ├── validation.ts
    │   ├── types.ts
    │   ├── offline/db.ts       # IndexedDB antrean presensi
    │   └── offline/sync.ts     # pengirim antrean ke Supabase
    ├── pages/
    │   ├── admin/              # 11 halaman administrator
    │   └── teacher/            # 5 halaman guru
    └── tests/                  # tes unit Vitest
```

## 4. Tabel dan relasi

| Tabel | Relasi utama |
| --- | --- |
| `academic_years` | Induk bagi `classes` dan `attendance_schedules` |
| `profiles` | `id` → `auth.users.id`; dijadikan wali kelas, pembuat presensi, actor audit |
| `classes` | `academic_year_id` → `academic_years`; `homeroom_teacher_id` → `profiles` |
| `students` | `class_id` → `classes` |
| `student_qr_codes` | `student_id` → `students` (satu kartu aktif per siswa) |
| `attendance_schedules` | `academic_year_id` → `academic_years`; `class_id` → `classes` |
| `attendance_records` | `student_id` → `students`; `schedule_id` → jadwal; `qr_code_id` → kartu QR; `device_id` → `devices`; `created_by` → `profiles` |
| `devices` | `registered_to` → `profiles` |
| `attendance_audit_logs` | `actor_id` → `profiles`; mencatat perubahan pada presensi dan kartu QR |
| `school_settings` | Baris tunggal `main`; `updated_by` → `profiles`; identitas sekolah dan jalur logo |

Constraint penting: NIS/NISN unik, payload QR unik, satu tahun pelajaran aktif, satu QR aktif per siswa, satu catatan per siswa per jadwal per sesi, status terlambat dihitung database dalam zona WIB, dan identitas sekolah hanya satu baris.

## 5. Kebijakan RLS

- Semua 10 tabel: RLS aktif. `anon` hanya diberi `select` pada `school_settings` agar halaman login dapat menampilkan identitas sekolah.
- `administrator`: penuh pada data master, presensi, perangkat, log audit, identitas sekolah, dan objek logo.
- `teacher`: baca siswa aktif, kelas, tahun pelajaran, jadwal, QR, perangkat aktif, catatan presensi, dan identitas sekolah; **insert** catatan hanya dengan `created_by = auth.uid()`; tidak dapat mengubah data master atau membaca log audit.
- `profiles`: pengguna membaca profil aktif/profilnya sendiri dan mengubah nama/teleponnya sendiri; perubahan role/status diri sendiri diblokir trigger. Email profil mengikuti email Auth yang sudah dikonfirmasi.
- `attendance_audit_logs`: hanya administrator yang dapat membaca; ditulis trigger `SECURITY DEFINER`.
- Storage: bucket `school-assets` publik untuk dibaca, tetapi hanya administrator yang dapat mengganti/menghapus `logo/current`.

## 6. Autentikasi

- Supabase Auth email/password; pendaftaran publik dimatikan.
- Dua peran: `administrator`, `teacher`.
- Administrator pertama: hash bcrypt dibuat di terminal, SQL dijalankan di SQL Editor Supabase. Kata sandi tidak pernah masuk kode frontend.
- Guru dibuat oleh administrator lewat Edge Function `create-teacher` (Auth Admin API di server); status diubah lewat RPC `set_teacher_active` (juga memblokir login di Auth).
- RPC lama `create_teacher_account` hanya disimpan sebagai artefak migrasi dan **tidak dipakai frontend**, karena penyisipan langsung ke `auth.users` tidak dikenal layanan Auth pada project ini.
- Tidak ada `service_role` key di browser; kata sandi guru hanya dikirim sekali lewat HTTPS saat pembuatan akun dan tidak disimpan/log di repo.
- Halaman **Profil Administrator** mengubah nama/telepon, email (mengikuti konfirmasi Supabase Auth), dan kata sandi dengan verifikasi kata sandi saat ini. Kata sandi baru tidak pernah ditulis ke repo.

## 7. PWA dan offline

- Manifest + service worker Workbox (app shell di-precache).
- IndexedDB `presensi-digital-smp-45-3`, store `pending_attendance` dan `sync_state`.
- Deteksi online/offline dengan event `online`/`offline`.
- Scanner kamera memakai `jsqr`; kartu divalidasi terhadap QR aktif, siswa aktif, jadwal kelas, dan duplikat presensi.
- Saat online, presensi langsung ditulis ke `attendance_records`. Saat offline, entri masuk IndexedDB.
- Antrean dikirim otomatis saat koneksi kembali dan juga bisa dikirim manual dari halaman Sinkronisasi. Entri sukses/duplikat dihapus; entri gagal tetap disimpan dengan alasan dan jumlah percobaan (maksimal 5).

## 8. Status dan batas tahap ini

- Ketiga migrasi **sudah dijalankan** di project `murcpzbqsoptjnbkuzky`. Verifikasi langsung di database sungguhan: 10/10 tabel ber-RLS, 36 kebijakan publik, 4 kebijakan Storage, bucket `school-assets` publik (batas 2 MiB), dan trigger sinkronisasi email Auth aktif. Tabel `school_settings` sengaja masih kosong sampai administrator mengisi data resmi sekolah.
- `.env` sudah berisi Project URL dan publishable key yang telah divalidasi ke Auth API Supabase.
- Administrator dibuat melalui Auth Admin API (bukan hanya `auth.users`) agar dikenal oleh layanan Auth; akun lama yang tidak dikenal Auth sudah dinonaktifkan.
- *Allow new users to sign up* sudah dimatikan di dashboard Supabase.
- Login end-to-end ke API Supabase sungguhan sudah diuji: HTTP 200, token diterima, dan RLS mengembalikan profil `administrator`.
- Tahap 2 dan kode Tahap 3 sudah lolos `npm run typecheck`, `npm test` (16 tes), `npm run build`, `npm run check:rls`, dan `npm run test:sql`.
- Function `create-teacher` sudah aktif di project sungguhan dengan kode dari `supabase/functions/create-teacher/index.ts`. Verifikasi endpoint: panggilan tanpa JWT ditolak 401 `Autentikasi diperlukan`, dan JWT tidak valid ditolak 401 `Invalid JWT`. Selanjutnya administrator bisa memakai halaman Data Guru untuk membuat akun guru sungguhan. PAT tidak pernah disimpan; deploy otomatis tidak dipakai karena token tidak memiliki izin `edge_functions:write`.
- Tahap 3 sudah tersedia di kode: halaman **Pengaturan** mengedit nama/NPSN/alamat/kontak/website dan mengganti atau menghapus logo; halaman **Profil Administrator** mengubah nama, telepon, email, dan kata sandi. Nama sekolah dan logo tampil di login serta kedua panel setelah pengaturan disimpan.
- NPSN, alamat, logo, dan data siswa/guru asli tidak diisi atau dikarang. Isi melalui halaman **Pengaturan**; akun guru sungguhan dibuat administrator dari halaman **Data Guru**.
- Kamera hanya dapat dipakai di HTTPS/localhost dan memerlukan izin browser. Pengujian scan kartu sungguhan menunggu kartu QR dan siswa sungguhan dari sekolah.
