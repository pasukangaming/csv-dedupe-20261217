// Tests for the entry program embedded in main.ts. The entry text is
// materialised by running main.ts, then its hard-coded /input and
// /output paths are pointed at a temp sandbox so the exact judged
// code runs unmodified apart from those two directory names.
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sandbox = mkdtempSync(join(tmpdir(), 'csv-dedupe-'));
const genDir = join(sandbox, 'gen');
execFileSync(process.execPath, [join(here, 'main.ts')], {
  env: { ...process.env, MAKEFUN_OUTPUT_DIR: genDir },
});
const entry = readFileSync(join(genDir, 'entry.txt'), 'utf8');
assert.ok(entry.length >= 1 && entry.length <= 1000,
  `entry gate: ${entry.length} chars, must be 1..1000`);
assert.ok(entry.trim().length > 0, 'entry must not be only whitespace');

let caseNo = 0;
function run(files) {
  // files: { 'a.in': Buffer|string, ... } -> { 'a.out': Buffer, ... }
  const root = join(sandbox, 'case' + caseNo++);
  const inDir = join(root, 'input'), outDir = join(root, 'output');
  mkdirSync(inDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  for (const [name, data] of Object.entries(files)) {
    writeFileSync(join(inDir, name), data);
  }
  const prog = join(root, 'main.mjs');
  writeFileSync(prog, entry.replaceAll('/input', inDir).replaceAll('/output', outDir));
  execFileSync(process.execPath, [prog]);
  const outs = {};
  for (const name of Object.keys(files)) {
    if (!name.endsWith('.in')) continue;
    const outName = name.slice(0, -3) + '.out';
    assert.ok(existsSync(join(outDir, outName)), `missing ${outName}`);
    outs[outName] = readFileSync(join(outDir, outName));
  }
  return outs;
}
const text = (input, expected) => {
  const outs = run({ 'x.in': input });
  assert.strictEqual(outs['x.out'].toString('utf8'), expected,
    `input ${JSON.stringify(input)}`);
};

// --- fixed edge cases -------------------------------------------------
text('a,b\n1,2\n3,4\n1,2\n', 'a,b\n1,2\n3,4\n');        // basic dupe
text('a,b\n1,2\n3,4\n1,2', 'a,b\n1,2\n3,4\n');          // no final newline
text('a,b', 'a,b\n');                                    // header only, no newline
text('a,b\n', 'a,b\n');                                  // header only
text('a,b\n\n', 'a,b\n');                                // header + trailing empty ignored
text('', '');                                            // empty file
text('\n', '\n');                                        // empty header line
text('\n\n', '\n');                                      // empty header + trailing empty
text('h\na\n\n', 'h\na\n');                              // single trailing empty ignored
text('h\na\n\n\n', 'h\na\n\n');                          // only one ignored, one blank row kept
text('h\na\n\nb\n\na\n', 'h\na\n\nb\n');                 // blank middle row dedupes
text('h\nh\nh\n', 'h\nh\n');                             // data row == header is data, kept once
text('h\r\na\r\nb\r\na\r\n', 'h\na\nb\n');               // CRLF normalised + deduped
text('h\r\na\r\n\r\n', 'h\na\n');                        // CRLF trailing empty ignored
text('h\na\r\na\n', 'h\na\n');                           // mixed endings, same row
text('"x,y",z\n"a,b",1\n"a,b",1\na,b,1\n',
     '"x,y",z\n"a,b",1\na,b,1\n');                       // whole-line: quoting differs = differs
text('h\n a\na \n a\n', 'h\n a\na \n');                  // whitespace is significant
text('h\né,☃\né,☃\n', 'h\né,☃\n');                       // unicode rows
text('h\n1\n2\n3\n2\n1\n', 'h\n1\n2\n3\n');               // order = first occurrence

// byte-exactness: invalid UTF-8 bytes must round-trip, not merge
{
  const input = Buffer.concat([
    Buffer.from('h\n'), Buffer.from([0xff, 0x2c, 0x61, 0x0a]),
    Buffer.from([0xfe, 0x2c, 0x61, 0x0a]), Buffer.from([0xff, 0x2c, 0x61, 0x0a]),
  ]);
  const expected = Buffer.concat([
    Buffer.from('h\n'), Buffer.from([0xff, 0x2c, 0x61, 0x0a]),
    Buffer.from([0xfe, 0x2c, 0x61, 0x0a]),
  ]);
  assert.ok(run({ 'x.in': input })['x.out'].equals(expected), 'latin1 byte round-trip');
}

// multiple files, non-.in ignored
{
  const outs = run({ 'one.in': 'h\na\na\n', 'two.in': 'h\nb\n', 'skip.txt': 'h\na\n' });
  assert.strictEqual(outs['one.out'].toString(), 'h\na\n');
  assert.strictEqual(outs['two.out'].toString(), 'h\nb\n');
}

// --- randomised trials vs an independent reference ---------------------
function reference(input) {
  const lines = input.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  if (!lines.length) return '';
  const seen = new Set(), out = [lines[0]];
  for (const row of lines.slice(1)) {
    if (!seen.has(row)) { seen.add(row); out.push(row); }
  }
  return out.join('\n') + '\n';
}
let seed = 123456789;
const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let trial = 0; trial < 80; trial++) {
  const pool = Array.from({ length: 12 }, (_, i) => `v${i},${i * i}`);
  const rows = Array.from({ length: Math.floor(rand() * 200) },
    () => pool[Math.floor(rand() * pool.length)]);
  let input = 'id,sq\n' + rows.join('\n');
  if (rows.length && rand() < 0.8) input += '\n';
  if (rand() < 0.3) input += '\n'; // trailing empty line sometimes
  text(input, reference(input));
}

// --- large input: correctness + timing --------------------------------
{
  const N = 500_000, uniq = 50_000;
  const rows = new Array(N);
  for (let i = 0; i < N; i++) rows[i] = `${i % uniq},name${i % uniq},${(i % uniq) * 7}`;
  const input = 'id,name,val\n' + rows.join('\n') + '\n';
  const t0 = performance.now();
  const outs = run({ 'big.in': input });
  const ms = performance.now() - t0;
  const outLines = outs['big.out'].toString().split('\n');
  assert.strictEqual(outLines.length, uniq + 2); // header + uniq + final ''
  assert.strictEqual(outLines[1], '0,name0,0');
  assert.strictEqual(outLines[uniq], `${uniq - 1},name${uniq - 1},${(uniq - 1) * 7}`);
  console.log(`large: ${N} rows -> ${uniq} unique in ${ms.toFixed(0)} ms (incl. process start)`);
}

console.log(`ok: entry ${entry.length} chars, fixed cases, 80 random trials, byte-exact, large run`);
