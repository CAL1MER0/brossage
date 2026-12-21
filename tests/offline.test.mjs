import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { APP_VERSION } from '../js/version.js';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const assets = JSON.parse(
  sw
    .match(/const ASSETS = (\[[\s\S]*?\]);/)[1]
    .replace(/'/g, '"')
    .replace(/,\s*\]/, ']'),
);

test('the offline cache name follows the app version', () => {
  assert.match(sw, new RegExp(`CACHE_NAME = \`\\$\\{NAMESPACE\\}-${APP_VERSION.replace(/\./g, '\\.')}\``));
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  assert.equal(pkg.version, APP_VERSION);
});

test('every file the app needs is in the offline cache, and exists', () => {
  const needed = [
    'index.html',
    'manifest.webmanifest',
    ...['js', 'css', 'data'].flatMap((dir) => readdirSync(new URL(`${dir}/`, root)).map((f) => `${dir}/${f}`)),
    ...readdirSync(new URL('icons/', root)).map((f) => `icons/${f}`),
  ];
  for (const file of needed) assert.ok(assets.includes(file), `${file} missing from ASSETS in sw.js`);
  for (const file of assets.filter((a) => a !== './')) assert.ok(existsSync(new URL(file, root)), `${file} does not exist`);
});
