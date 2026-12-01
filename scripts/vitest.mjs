// Run Vitest from the project's canonical path. When a Windows terminal starts
// in "c:\..." (VS Code does this), Vitest loads its runner from that path while
// test files resolve it through realpath as "C:\...". The two runner copies make
// every suite fail with "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync.native(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const cli = path.join(path.dirname(createRequire(path.join(root, 'package.json')).resolve('vitest/package.json')), 'vitest.mjs');
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
