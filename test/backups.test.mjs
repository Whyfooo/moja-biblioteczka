import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { backupFileName, newestFromToday, readBackups, writeNewBackup } from '../scripts/lib/backups.mjs';

const date = new Date(2026, 11, 5, 8, 7); // local time

test('backupFileName contains the local date and time', () => {
  assert.equal(backupFileName(date), 'backup-2026-12-05-0807.json');
  assert.equal(backupFileName(date, 2), 'backup-2026-12-05-0807-2.json');
});

test('writeNewBackup never overwrites and readBackups sorts by createdAt', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'backups-test-'));
  try {
    const first = await writeNewBackup(dir, date, JSON.stringify({ createdAt: '2026-12-05T09:00:00.000Z' }));
    const second = await writeNewBackup(dir, date, JSON.stringify({ createdAt: '2026-12-05T08:00:00.000Z' }));
    assert.equal(basename(first), 'backup-2026-12-05-0807.json');
    assert.equal(basename(second), 'backup-2026-12-05-0807-2.json');
    assert.match(await readFile(first, 'utf8'), /09:00/);
    assert.deepEqual((await readBackups(dir)).map(b => b.file), [basename(second), basename(first)]);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('newestFromToday ignores other days', () => {
  const at = (file, ...args) => ({ file, createdAt: new Date(...args).toISOString() });
  const backups = [at('old', 2026, 11, 4, 23, 59), at('morning', 2026, 11, 5, 0, 1), at('noon', 2026, 11, 5, 12, 0)];
  assert.equal(newestFromToday(backups, date).file, 'noon');
  assert.equal(newestFromToday(backups.slice(0, 1), date), undefined);
});
