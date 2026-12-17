// Writes the judged entry text: one short Node program (main.mjs)
// that deduplicates CSV rows. Correctness first (header once and
// unchanged, exact whole-line duplicates removed keeping the first
// occurrence in original order, a single trailing empty line
// ignored, every output line newline-terminated), then speed and
// leanness (one split, one Set pass, one join), then clarity.
import { mkdirSync, writeFileSync } from 'node:fs';

const entry = `// main.mjs: fast CSV dedupe, Node stdlib only. Whole-line
// compare (no CSV parsing): one split, Set pass, join. O(n).
import{readFileSync,writeFileSync,readdirSync}from'node:fs';
for(const name of readdirSync('/input')){
 if(!name.endsWith('.in'))continue;
 // latin1: byte-preserving, hashes fast, no UTF-8 decode
 const lines=readFileSync('/input/'+name,'latin1').split('\\n');
 const blank=s=>s===''||s==='\\r';
 const clean=s=>s.endsWith('\\r')?s.slice(0,-1):s; // CRLF -> LF
 if(blank(lines.at(-1)))lines.pop(); // final newline: not a row
 if(lines.length>1&&blank(lines.at(-1)))lines.pop(); // ignore 1 trailing empty
 const seen=new Set(),out=lines.length?[clean(lines[0])]:[]; // header once, not in seen
 for(let i=1;i<lines.length;i++){
  const row=clean(lines[i]),size=seen.size;
  if(seen.add(row).size>size)out.push(row); // 1 lookup; first wins, order kept
 }
 writeFileSync('/output/'+name.slice(0,-3)+'.out',
  out.length?out.join('\\n')+'\\n':'','latin1');
}
`;

const dir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(dir, { recursive: true });
writeFileSync(dir + '/entry.txt', entry);
