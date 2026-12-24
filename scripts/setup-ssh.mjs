import { spawnSync } from 'node:child_process';
import { mkdir, access, chmod } from 'node:fs/promises';
import { resolve } from 'node:path';

// La clave privada permanece en .local/ (ignorada por Git). Nunca se imprime.
const key = resolve(import.meta.dirname, '../.local/ssh/matrixh3o_ed25519');
await mkdir(resolve(key, '..'), { recursive: true });
let exists = true;
try { await access(key); } catch { exists = false; }
if (!exists) {
  const result = spawnSync('ssh-keygen', ['-t', 'ed25519', '-C', 'pericristodbz@gmail.com', '-f', key, '-N', ''], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || 'No se pudo crear la clave SSH');
  await chmod(key, 0o600);
}
console.log(`Clave exclusiva preparada. Añade SOLO el archivo .pub a GitHub: ${key}.pub`);
