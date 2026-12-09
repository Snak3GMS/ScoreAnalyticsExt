import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const rootDir = resolve(import.meta.dirname, '..');
const extDir = join(rootDir, 'extension');
const manifestPath = join(extDir, 'manifest.json');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.manifest_version, 3, 'manifest_version must be 3');
assert.ok(manifest.name, 'manifest.name is required');
assert.ok(manifest.version, 'manifest.version is required');
assert.ok(manifest.action?.default_popup, 'action.default_popup is required');

const requiredFiles = [
  manifest.action.default_popup,
  manifest.icons?.['128'],
  'styles.css',
  'vendor/chart.js',
  'src/main.js',
];

for (const relPath of requiredFiles) {
  const fullPath = join(extDir, relPath);
  assert.ok(existsSync(fullPath), `Missing required extension file: ${relPath}`);
}

const srcDir = join(extDir, 'src');
const jsFiles = readdirSync(srcDir).filter((name) => name.endsWith('.js'));
assert.ok(jsFiles.length > 0, 'extension/src must contain JS modules');

for (const file of jsFiles) {
  const filePath = join(srcDir, file);
  execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe' });
}

console.log(`Checked manifest v${manifest.manifest_version} and ${jsFiles.length} JS modules.`);
