// Membuat repository GitHub private dan mendorong commit lokal ke sana.
// Token masuk lewat kartu rahasia, tidak pernah ditulis ke repo atau ditampilkan.
import { spawnSync } from 'node:child_process';

const token = (process.env.GITHUB_TOKEN ?? '').trim();
if (!token) throw new Error('GITHUB_TOKEN tidak ada.');

const NAME = 'presensi-digital-smp-45-3-kedungpring';
const API = 'https://api.github.com';
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'opencode'
};

const hide = (text) => (text ?? '').split(token).join('[secret:GITHUB_TOKEN]');

async function api(path, init = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...headers, ...init.headers }
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  return { status: response.status, data };
}

function git(args) {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.stdout) process.stdout.write(hide(result.stdout));
  if (result.stderr) process.stderr.write(hide(result.stderr));
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log('1. Memverifikasi token GitHub');
const me = await api('/user');
if (me.status !== 200) {
  throw new Error(
    `Token GitHub ditolak (${me.status}). Gunakan classic PAT dengan scope "repo": https://github.com/settings/tokens`
  );
}
const owner = me.data.login;
console.log(`  ok  ${owner}`);

console.log(`2. Menyiapkan repository private ${owner}/${NAME}`);
const existing = await api(`/repos/${owner}/${NAME}`);
let repo;
if (existing.status === 200) {
  repo = existing.data;
  if (!repo.private) {
    throw new Error(`Repository ${repo.full_name} sudah ada dan bersifat public. Tidak diubah otomatis.`);
  }
  console.log(`  ok  sudah ada: ${repo.html_url}`);
} else {
  const created = await api('/user/repos', {
    method: 'POST',
    body: JSON.stringify({
      name: NAME,
      private: true,
      description: 'Presensi digital SMP EMPAT LIMA 3 KEDUNGPRING (React, TypeScript, Supabase, PWA)',
      has_issues: true,
      has_wiki: false
    })
  });
  if (created.status !== 201) {
    const reason = created.data?.message ?? JSON.stringify(created.data).slice(0, 200);
    throw new Error(
      `Gagal membuat repository (${created.status}): ${reason}. ` +
      'Fine-grained token tidak dapat membuat repo; gunakan classic PAT dengan scope "repo" atau berikan URL repo yang sudah ada.'
    );
  }
  repo = created.data;
  console.log(`  ok  dibuat: ${repo.html_url}`);
}

console.log('3. Menambahkan remote origin');
const remotes = spawnSync('git', ['remote'], { encoding: 'utf8' });
if ((remotes.stdout ?? '').split(/\s+/).includes('origin')) {
  git(['remote', 'remove', 'origin']);
}
git(['remote', 'add', 'origin', `https://github.com/${owner}/${NAME}.git`]);
console.log('  ok  origin = https://github.com/' + owner + '/' + NAME + '.git');

console.log('4. Mendorong cabang main');
git(['push', `https://x-access-token:${token}@github.com/${owner}/${NAME}.git`, 'main:main']);

console.log(`\nSelesai: ${repo.html_url}`);
