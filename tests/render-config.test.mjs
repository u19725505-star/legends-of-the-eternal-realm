// Static checks of the Render Blueprint (render.yaml): it must publish every file the game needs and nothing risky.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const yaml = readFileSync(join(ROOT, 'render.yaml'), 'utf8');
const field = (name) => (yaml.match(new RegExp(`^\\s*-?\\s*${name}:\\s*(.+)$`, 'm')) || [])[1]?.trim();

test('render.yaml declares a free static site deployed from main after checks pass', () => {
  assert.equal(field('runtime'), 'static');
  assert.equal(field('branch'), 'main');
  assert.equal(field('autoDeployTrigger'), 'checksPass', 'tests must gate the Render deploy');
  assert.equal(field('staticPublishPath'), 'dist');
  assert.ok(!/\bplan:/.test(yaml), 'no paid plan is requested');
});

test('the Render build command stages every file index.html needs into dist/', () => {
  const cmd = field('buildCommand');
  assert.ok(cmd, 'buildCommand exists');
  const copied = (cmd.match(/cp -r (.+) dist\/?/) || [])[1]?.split(/\s+/) || [];
  assert.ok(copied.length > 0, 'build command copies files into dist/');
  for (const p of copied) assert.ok(existsSync(join(ROOT, p)), `${p} exists in the repo`);
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(m[1])) continue;
    assert.ok(copied.some((c) => m[1] === c || m[1].startsWith(`${c}/`)), `${m[1]} is published by the build command`);
  }
  assert.ok(!copied.some((c) => /tests|docs|node_modules|\.junie|\.git/.test(c)), 'no tooling is published');
});

test('render.yaml sets security headers and revalidates unfingerprinted modules', () => {
  for (const h of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy']) {
    assert.ok(yaml.includes(`name: ${h}`), `${h} header present`);
  }
  for (const p of ['/index.html', '/js/*', '/css/*']) {
    const block = yaml.split('- path: ').find((b) => b.startsWith(p));
    assert.ok(block && /Cache-Control/.test(block) && /no-cache/.test(block), `${p} is served with no-cache`);
  }
});
