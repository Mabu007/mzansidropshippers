import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const files = ['proxy.js'];
async function collect(directory) {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch { return; }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(path);
  }
}
for (const directory of ['api', 'assets/js', 'scripts']) await collect(directory);

let failed = false;
for (const file of [...new Set(files)]) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write(result.stderr || ('Syntax check failed: ' + file + '\n'));
  }
}
if (failed) process.exit(1);
process.stdout.write('JavaScript syntax check passed for ' + files.length + ' files.\n');
