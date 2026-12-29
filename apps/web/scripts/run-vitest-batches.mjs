import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

const testRoot = join(process.cwd(), 'src', '__tests__');
const batchSize = Number.parseInt(process.env.VITEST_BATCH_SIZE ?? '1', 10);

if (!Number.isInteger(batchSize) || batchSize < 1) {
  throw new Error('VITEST_BATCH_SIZE must be a positive integer.');
}

function collectTests(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectTests(path);
    return /\.test\.(?:ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

const tests = collectTests(testRoot).sort();
if (tests.length === 0) {
  throw new Error(`No Web test files found under ${testRoot}`);
}

const pnpmScript = process.env.npm_execpath;
function runVitest(files, batchNumber, batchCount) {
  console.log(
    `\\n[web tests] Batch ${batchNumber}/${batchCount}: ${files.length} file(s)`,
  );
  const args = ['exec', 'vitest', 'run', ...files.map((file) => relative(process.cwd(), file))];
  const command = pnpmScript ? process.execPath : 'pnpm';
  const commandArgs = pnpmScript ? [pnpmScript, ...args] : args;
  const result = spawnSync(command, commandArgs, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
    shell: process.platform === 'win32' && !pnpmScript,
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const batchCount = Math.ceil(tests.length / batchSize);
console.log(`[web tests] Running ${tests.length} files in ${batchCount} isolated batches of up to ${batchSize}.`);

for (let offset = 0; offset < tests.length; offset += batchSize) {
  runVitest(tests.slice(offset, offset + batchSize), Math.floor(offset / batchSize) + 1, batchCount);
}

console.log(`\\n[web tests] All ${tests.length} files passed across ${batchCount} fresh Vitest processes.`);
