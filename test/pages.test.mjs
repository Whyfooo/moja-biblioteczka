// Guards against old patterns coming back to the pages. Not a replacement for reviewing new innerHTML code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

for (const page of ['index.html', 'admin.html', 'stats.html', 'scan.html']) {
  const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');

  test(`${page}: no data interpolated into inline on* handlers`, () => {
    assert.doesNotMatch(html, /\son\w+\s*=\s*"[^"]*\$\{/);
    assert.doesNotMatch(html, /\son\w+\s*=\s*'[^']*\$\{/);
  });

  test(`${page}: Firebase is set up only in js/`, () => {
    assert.doesNotMatch(html, /firebaseConfig|initializeApp|gstatic\.com\/firebasejs/);
  });

  test(`${page}: local module imports are relative, so they work under /moja-biblioteczka/`, () => {
    const sources = [...html.matchAll(/\bfrom\s+["']([^"']+)["']/g)].map(m => m[1]);
    assert.ok(sources.length > 0);
    for (const source of sources) assert.match(source, /^\.\/js\/[a-z]+\.js$/);
  });
}

test('admin.html writes spineMm, never the v1 width', () => {
  const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /\bwidth:\s*(parse|document|width\b|deleteField)/);
  assert.doesNotMatch(html, /\bparseInt\(/);
});

test('the scanner never builds HTML from text, because its data comes from the model and the catalogues', () => {
  for (const file of ['scan.html', 'js/scanview.js', 'js/imageview.js', 'js/imageflow.js', 'js/rowview.js', 'js/rowflow.js']) {
    const code = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(code, /\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write/, file);
  }
});

test('every module loads the same Firebase SDK version, otherwise two copies would run side by side', () => {
  const folder = new URL('../js/', import.meta.url);
  const versions = readdirSync(folder).flatMap(file =>
    [...readFileSync(new URL(file, folder), 'utf8').matchAll(/firebasejs\/([\d.]+)\//g)].map(m => m[1]));
  assert.ok(versions.length > 4);
  assert.equal(new Set(versions).size, 1);
});
