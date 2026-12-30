// Stops a deploy that would break the page, the competition rules or Hevy's terms.
import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const problems = [];
if ((await readFile(new URL('../public/privacy.html', import.meta.url), 'utf8')).includes('YOUR_CONTACT_EMAIL')) problems.push('Put a contact email in public/privacy.html (Hevy requires a privacy notice).');
for (const dir of ['../public/', '../src/']) for (const f of await readdir(new URL(dir, import.meta.url))) {
  if (f.endsWith('.js') && spawnSync(process.execPath, ['--check', fileURLToPath(new URL(dir + f, import.meta.url))]).status !== 0) problems.push(`${f} has a syntax error.`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('Preflight passed.');
