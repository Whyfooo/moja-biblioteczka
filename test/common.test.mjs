import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml, escapeAttr, safeCoverUrl, safeColor,
  defaultSpineWidth, spineWidth, docsToArray,
} from '../js/common.js';

const XSS_PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '"><svg onload=alert(1)>',
  '" onmouseover="alert(1)',
  "' onmouseover='alert(1)",
  "');alert(1);//",
  '</option></select><script>alert(1)</script>',
];

for (const escape of [escapeHtml, escapeAttr]) {
  test(`${escape.name}: XSS payloads keep no markup or quotes`, () => {
    for (const payload of XSS_PAYLOADS) {
      assert.doesNotMatch(escape(payload), /[<>"']/, payload);
    }
  });

  test(`${escape.name}: exact output`, () => {
    assert.equal(escape(`<a b="c" d='e'>&`), '&lt;a b=&quot;c&quot; d=&#39;e&#39;&gt;&amp;');
    assert.equal(escape('&amp;'), '&amp;amp;');
    assert.equal(escape('Zażółć gęślą jaźń 📝 第1巻'), 'Zażółć gęślą jaźń 📝 第1巻');
  });

  test(`${escape.name}: non-string values`, () => {
    assert.equal(escape(0), '0');
    assert.equal(escape(6.5), '6.5');
    assert.equal(escape(false), 'false');
    assert.equal(escape(null), '');
    assert.equal(escape(undefined), '');
    assert.equal(escape({ toString: () => '<b>' }), '&lt;b&gt;');
  });
}

const COVER = 'https://whyfooo.github.io/moja-biblioteczka/covers/test_1.webp';

test('safeCoverUrl: accepts covers on the allowed host unchanged', () => {
  for (const url of [COVER, COVER.replace('.webp', '.WEBP'), COVER.replace('.webp', '.jpg')]) {
    assert.equal(safeCoverUrl(url), url);
  }
  assert.equal(safeCoverUrl(COVER.replace('github.io', 'github.io:443')), COVER);
});

test('safeCoverUrl: accepts covers from the image repository, not from its lookalikes', () => {
  const own = 'https://biblioteczka-obrazy.github.io/obrazy/covers/aaaaaaaaaaaaaaaaaaaa-0123456789ab.webp';
  assert.equal(safeCoverUrl(own), own);
  for (const host of ['x-biblioteczka-obrazy.github.io', 'biblioteczka-obrazy.github.io.evil.example', 'raw.githubusercontent.com']) {
    assert.equal(safeCoverUrl(own.replace('biblioteczka-obrazy.github.io', host)), null, host);
  }
});

test('safeCoverUrl: rejects everything else', () => {
  const rejected = [
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', ' javascript:alert(1)',
    'javascript://whyfooo.github.io/%0Aalert(1)',
    'data:text/html,<script>alert(1)</script>', 'data:image/svg+xml,<svg onload=alert(1)>',
    'blob:https://whyfooo.github.io/abc', 'file:///C:/x.webp', 'ftp://whyfooo.github.io/x.webp',
    'http://whyfooo.github.io/x.webp', '//whyfooo.github.io/x.webp', 'covers/x.webp', '/covers/x.webp',
    'https://evil.example/x.webp', 'https://whyfooo.github.io.evil.example/x.webp',
    'https://evil-whyfooo.github.io/x.webp', 'https://sub.whyfooo.github.io/x.webp',
    'https://whyfooo.github.io@evil.example/x.webp', 'https://user:pass@whyfooo.github.io/x.webp',
    'https://whyfooo.github.io:8443/x.webp', 'https://whyfooo.github.io./x.webp',
    'https://covers.openlibrary.org/b/id/1-L.jpg',
    'https://', '', '   ', null, undefined, 0, 42, {}, [COVER], { toString: () => COVER },
  ];
  for (const value of rejected) assert.equal(safeCoverUrl(value), null, String(value));
});

test('safeCoverUrl: result cannot break out of an attribute or CSS url()', () => {
  const tail = `a'b"c(d)e\\f`;
  for (const url of [`${COVER}/${tail}`, `${COVER}?${tail}`, `${COVER}#${tail}`]) {
    const safe = safeCoverUrl(url);
    assert.ok(safe.startsWith('https://whyfooo.github.io/'));
    assert.doesNotMatch(safe, /['"()\\<>\s]/, safe);
  }
  assert.equal(safeCoverUrl(`${COVER}?'()\\`), `${COVER}?%27%28%29%5C`);
});

test('safeColor: only #rrggbb passes', () => {
  assert.equal(safeColor('#4a7a5a', 'x'), '#4a7a5a');
  assert.equal(safeColor('#4A7A5A', 'x'), '#4A7A5A');
  const rejected = [
    'red', '#fff', '#12345g', '#1234567', ' #123456', '#123456\n', 'url(https://evil.example/x)',
    '#000000;background:url(https://evil.example/x)', '#000000"><script>alert(1)</script>',
    '', null, undefined, 123456, ['#123456'],
  ];
  for (const value of rejected) assert.equal(safeColor(value, 'fallback'), 'fallback', String(value));
});

test('default spine widths by type', () => {
  assert.equal(defaultSpineWidth('light novel'), 13);
  for (const type of ['manga', 'manhwa', 'special', 'other', undefined]) {
    assert.equal(defaultSpineWidth(type), 9);
  }
});

test('spineWidth: keeps measurements, otherwise uses the default', () => {
  assert.equal(spineWidth(20, 'light novel'), 20);
  assert.equal(spineWidth(8.5, 'manga'), 8.5);
  for (const bad of [0, -5, NaN, Infinity, null, undefined, '', '9px;background:url(https://evil.example/x)']) {
    assert.equal(spineWidth(bad, 'manga'), 9, String(bad));
    assert.equal(spineWidth(bad, 'light novel'), 13, String(bad));
  }
});

test('docsToArray: adds document IDs', () => {
  const snapshot = { docs: [{ id: 'a', data: () => ({ name: 'Test' }) }] };
  assert.deepEqual(docsToArray(snapshot), [{ id: 'a', name: 'Test' }]);
});
