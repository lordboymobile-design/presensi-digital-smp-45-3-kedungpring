import bcrypt from 'bcryptjs';

const password = process.argv.slice(2).join(' ').trim();

if (!password) {
  console.error('Usage: npm run hash:admin -- "kata-sandi-anda"');
  process.exit(1);
}
if (password.length < 10) {
  console.error('Kata sandi administrator minimal 10 karakter.');
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 12);
console.log('Hash bcrypt administrator (salin ke supabase/bootstrap-admin.sql.template):');
console.log(hash);
console.log('\nJangan simpan hash ini di file proyek. Hapus dari clipboard setelah dipakai.');
