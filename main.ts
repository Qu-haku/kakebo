// Package the static ledger and its verified JPEG captures for the make.fun grader.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('./', import.meta.url);
const shots = JSON.parse(readFileSync(new URL('shots.json', root), 'utf8'));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const appSource = new URL('app/', root);
const screenshots = new URL('screenshots/', root);

// This entry has a flat, static app with no lazy loads, assets, or external URLs.
const sourceOrder = ['index.html', 'data.js', 'main.js', 'style.css'];
const loadOrder = ['index.html', 'style.css', 'data.js', 'main.js'];
const appFiles = readdirSync(appSource).sort();
if (appFiles.join(',') !== [...sourceOrder].sort().join(',')) {
  throw new Error('Update the dossier file order to match app/index.html.');
}
const sources = new Map(appFiles.map(path => {
  const bytes = readFileSync(new URL(path, appSource));
  return [path, { bytes, gzip: gzipSync(bytes, { level: 9 }).length }];
}));
const raw = [...sources.values()].reduce((total, source) => total + source.bytes.length, 0);
const gzip = [...sources.values()].reduce((total, source) => total + source.gzip, 0);
const count = appFiles.length;
const load = [
  '## Load', '',
  `Totals: first load ${count} files, ${gzip} bytes gzip-9 (${raw} raw); later by import() 0 files, 0 bytes gzip-9; whole app ${count} files, ${raw} bytes`,
  `First load: ${count} files, ${raw} bytes raw, ${gzip} bytes gzip-9`,
  ...loadOrder.map(path => {
    const { bytes, gzip } = sources.get(path);
    return `  app/${path}: ${bytes.length} bytes raw, ${gzip} bytes gzip-9`;
  }),
  'Loaded later by import(): 0 files, 0 bytes raw, 0 bytes gzip-9',
  `Whole app: ${count} files, ${raw} bytes; 0 directories`,
  `Source files: ${count} (${raw} bytes)`,
  'Vendored files: 0 (0 bytes)',
  'Assets: none',
  'URLs in the source: 0',
  '', '## Sources', '',
];
const sections = sourceOrder.map(path => {
  const { bytes } = sources.get(path);
  const body = bytes.toString('utf8');
  const longest = Math.max(2, ...(body.match(/`+/g) ?? []).map(run => run.length));
  const fence = '`'.repeat(longest + 1);
  return `### app/${path} (${bytes.length} bytes)\n\n${fence}${path.split('.').at(-1)}\n${body.endsWith('\n') ? body : body + '\n'}${fence}\n`;
});
const text = [...load, ...sections].join('\n');
if (Buffer.byteLength(text) > 163840) throw new Error('The entry exceeds the dossier text cap.');

if (shots.length !== 4) throw new Error('The entry requires four screenshots.');
const images = [...shots].sort((a, b) => a.file.localeCompare(b.file)).map(({ file }) => {
  if (!/^[1-4]-[a-z-]+\.jpg$/.test(file)) throw new Error(`Invalid screenshot filename: ${file}`);
  const bytes = readFileSync(new URL(file, screenshots));
  if (bytes.length > 262144 || !bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    throw new Error(`Expected a JPEG of 262144 bytes or less: ${file}`);
  }
  return {
    base64: bytes.toString('base64'),
    media_type: 'image/jpeg',
    name: file,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
});

mkdirSync(output, { recursive: true });
cpSync(appSource, join(output, 'app'), { recursive: true });
mkdirSync(join(output, 'screenshots'), { recursive: true });
for (const { file } of shots) cpSync(new URL(file, screenshots), join(output, 'screenshots', file));
writeFileSync(join(output, 'dossier.json'), JSON.stringify({ cover: 0, images, schema: 'makefun/dossier/v1', text }));
