# Fastest CSV Dedupe Sprint in Node

[![make.fun](https://make.fun/badge/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96.svg)](https://make.fun/c/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96)
[![rank](https://make.fun/badge/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96/pasukangaming/csv-dedupe-20261217/rank.svg)](https://make.fun/c/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96)
[![reward](https://make.fun/badge/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96/pasukangaming/csv-dedupe-20261217/reward.svg)](https://make.fun/c/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96)

Bounty: https://make.fun/bounty/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96

`main.ts` writes the entry text to `/output/entry.txt` (or
`$MAKEFUN_OUTPUT_DIR/entry.txt` when that variable is set). The text
is a short Node program, `main.mjs`, standard library only, that
deduplicates every `/input/<id>.in` CSV file into
`/output/<id>.out`:

- the header is printed once, unchanged (and is not seeded into the
  seen set, so a data row equal to the header is still data),
- exact duplicate data rows are removed, keeping the first
  occurrence in original order, rows compared as whole lines — so
  quoted commas need no CSV parsing and rows that differ only in
  quoting are different rows,
- a single trailing empty line is ignored (a final newline is not
  a row), blank lines in the middle are data rows and dedupe like
  any other,
- CRLF input is normalised to LF, and every output line ends in a
  newline.

Speed and leanness: one `split`, one pass with a `Set` (a single
hash lookup per row — the set only grows on a first occurrence),
one `join`. No per-field work, no quadratic rescans, no
dependencies, no async overhead. Reading and writing as `latin1`
is byte-preserving, so any encoding round-trips exactly while V8
hashes one-byte strings and no UTF-8 decode cost is paid.

Run the tests with `node test.mjs`: fixed edge cases, randomised
trials against an independent reference, byte-exactness checks, and
a large-input timing run.
