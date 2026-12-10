import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Build the assessment with its checked-in Mazer distribution. Demo pages keep their original Vite build.
const root = fileURLToPath(new URL('../', import.meta.url));
const destination = path.join(root, 'dist', 'desk');
const css = 'assets/static/css/mazer.css';
const stylesheet = await readFile(path.join(root, 'src', css), 'utf8');
const fonts = [...stylesheet.matchAll(/url\(\.\.\/fonts\/([\w.-]+)\)/g)].map(match => 'assets/static/fonts/' + match[1]);
const files = new Set(['index.html', css, 'assets/static/js/bootstrap.bundle.min.js', ...fonts]);
for (const file of files) {
  const to = path.join(destination, file);
  await mkdir(path.dirname(to), { recursive: true });
  await cp(path.join(root, 'src', file), to);
}
await cp(path.join(root, 'src/assets/desk'), path.join(destination, 'assets/desk'), { recursive: true });
await cp(path.join(root, 'LICENSE'), path.join(destination, 'LICENSE'));
await writeFile(path.join(destination, '.nojekyll'), '');
console.log('Built the Selvedge dashboard in dist/desk');

