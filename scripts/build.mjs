import { cp, mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist');
// Solo elimina el directorio generado conocido; nunca archivos del proyecto.
if (output !== resolve(root, 'dist')) throw new Error('Destino de build no válido');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of ['index.html', 'src', 'data']) {
  await cp(resolve(root, file), resolve(output, file), { recursive: true });
}
// assets/img1.png e img2.png son referencias de diseño, no contenido público.
await cp(resolve(root, 'public'), output, { recursive: true });
const password = process.env.PUBLIC_ADMIN_PASSWORD || 'peripremios-admin';
await writeFile(resolve(output, 'src/config.js'),
  `// Bloqueo de interfaz público, no autenticación segura.\nexport const ADMIN_PASSWORD = ${JSON.stringify(password)};\n`);
console.log('Build listo: dist/ · rutas relativas compatibles con /PERIPREMIOS/.');
