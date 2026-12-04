/**
 * Regenerates src/content/seed.json from the design handoff + legacy backup.
 *   npm run seed:build
 * References to files missing from public/ are dropped and listed.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildSeed } from '../src/lib/content/seed-build';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8')) as unknown;

const { content, report } = buildSeed(
  read('design/handoff/data/site-content.json') as Parameters<typeof buildSeed>[0],
  read('data/legacy/portfolio-backup-2026-11-09.json'),
);

const exists = (a: string) => !a.startsWith('/') || existsSync(path.join(root, 'public', a));
const missing: string[] = [];
const photo = content.sections.about.fields.photo;
if (photo && !exists(photo)) {
  missing.push(photo);
  content.sections.about.fields.photo = '';
}
for (const sec of Object.values(content.sections)) {
  for (const it of sec.items as Array<{ title?: string; shots?: string[]; file?: string }>) {
    if (it.shots) {
      const gone = it.shots.filter((a) => !exists(a));
      if (gone.length) {
        missing.push(...gone.map((g) => `${it.title}: ${g}`));
        it.shots = it.shots.filter(exists);
      }
    }
    if (it.file && !exists(it.file)) {
      missing.push(`${it.title}: ${it.file}`);
      it.file = '';
    }
  }
}
// Missing files are dropped (they show as "no images yet" in the CMS) and listed here.
for (const m of missing) console.warn('  missing file, dropped:', m);

writeFileSync(path.join(root, 'src/content/seed.json'), JSON.stringify(content, null, 1) + '\n');
console.info(
  `seed.json written · ${report.matchedShots} images linked · items without images: ${report.itemsWithoutShots.length}`,
);
for (const x of report.itemsWithoutShots) console.info('  no images:', x);
for (const x of report.unmatched) console.info('  no legacy match:', x);
