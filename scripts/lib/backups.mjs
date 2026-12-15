// Backup files: naming and reading. No Firestore access.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BACKUP_DIR = fileURLToPath(new URL('../../backups/', import.meta.url));

const pad = n => String(n).padStart(2, '0');
const localDay = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** backup-2026-12-15-1810.json (local time). attempt > 1 adds a suffix: backup-2026-12-15-1810-2.json */
export function backupFileName(date, attempt = 1) {
  const suffix = attempt > 1 ? `-${attempt}` : '';
  return `backup-${localDay(date)}-${pad(date.getHours())}${pad(date.getMinutes())}${suffix}.json`;
}

/** Writes a new backup file and returns its path. Never overwrites: the 'wx' flag fails if the file exists. */
export async function writeNewBackup(dir, date, content) {
  for (let attempt = 1; ; attempt++) {
    const file = join(dir, backupFileName(date, attempt));
    try {
      await writeFile(file, content, { encoding: 'utf8', flag: 'wx' });
      return file;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

/** All backups in the directory, oldest first (by createdAt). */
export async function readBackups(dir = BACKUP_DIR) {
  const files = (await readdir(dir).catch(() => [])).filter(f => /^backup-.*\.json$/.test(f));
  const backups = await Promise.all(files.map(async file => ({
    file, ...JSON.parse(await readFile(join(dir, file), 'utf8')),
  })));
  return backups.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** The newest backup made on the same local day as `now`, or undefined. */
export function newestFromToday(backups, now = new Date()) {
  return backups.filter(b => localDay(new Date(b.createdAt)) === localDay(now)).at(-1);
}
