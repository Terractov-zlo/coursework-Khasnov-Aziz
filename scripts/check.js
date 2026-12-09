import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : [],
  );
}
const paths = ['src', 'scripts', 'prisma', 'public', 'tests'].flatMap(files);
for (const path of paths)
  if (spawnSync(process.execPath, ['--check', path], { stdio: 'inherit' }).status !== 0)
    process.exit(1);
console.log(`Syntax checked: ${paths.length} JavaScript files.`);
