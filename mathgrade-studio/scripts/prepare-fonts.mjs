import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

// Pretendard v1.3.9, OFL-1.1. Fetch at build time; browsers use our own origin.
const url = 'https://raw.githubusercontent.com/orioncactus/pretendard/v1.3.9/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2';
const expected = '49c54b5152a184a243e85f7281ed338b6569987e';
const directory = new URL('../public/fonts/', import.meta.url);
const target = new URL('PretendardVariable.woff2', directory);
const matches = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') === expected;
let existing;
try { existing = await readFile(target); } catch (error) { if (error.code !== 'ENOENT') throw error; }
if (!existing || !matches(existing)) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Pretendard download failed: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!matches(bytes)) throw new Error('Pretendard did not match the pinned Git blob.');
  await mkdir(directory, { recursive: true });
  await writeFile(target, bytes);
}
console.log('Pretendard v1.3.9 ready (verified, self-hosted).');
