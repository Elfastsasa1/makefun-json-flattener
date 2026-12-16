# makefun-json-flattener

[![make.fun · u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Elfastsasa1/makefun-json-flattener/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Elfastsasa1/makefun-json-flattener/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

A single-file Node.js 22 program that flattens a JSON array of row objects into
one CSV table with dotted column names. It is the entry for make.fun's
[Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
bounty, where the least CPU time over the hidden cases wins.

## Files

* `main.ts` — the entry point make.fun's node22 runtime runs as `node main.ts`.
  It is one line, `import './main.mjs';`, which keeps Node's TypeScript
  type-stripping pass off the hot path.
* `main.mjs` — the whole program, plain JavaScript, standard library only.

## Run it

The program reads the one case in the input directory and writes the table to
the output directory. Both directories come from `MAKEFUN_INPUT_DIR` and
`MAKEFUN_OUTPUT_DIR`, falling back to `/input` and `/output`:

```sh
mkdir -p /tmp/in /tmp/out
cp case.in /tmp/in/
MAKEFUN_INPUT_DIR=/tmp/in MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
cat /tmp/out/case.out
```

## What it does

* Every item of the top-level array is one row, in input order.
* A field holding a plain object is replaced by that object's own fields, named
  by the keys on the way joined with `.`, to any depth.
* Every other field — string, number, `true`, `false`, `null` or array — is one
  cell. An array is written as its compact `JSON.stringify` text and is never
  flattened.
* The columns are every name any row has, once each, sorted by UTF-16 code
  unit (`Array.prototype.sort` with no comparator). The header comes first,
  then one line per row; a missing field is an empty cell.
* A field is quoted only when it holds a comma, a double quote, a line feed or
  a carriage return, and an inner double quote is doubled. Lines end with LF,
  the last line included.

## How it stays fast

1. **One `JSON.parse`, no second parser.** The C++ parser does the decoding;
   the program never scans the raw text.
2. **A path trie in parallel arrays.** Each distinct dotted path is a node with
   an integer id. The edges of a node are a null-prototype object, so a key
   such as `__proto__`, `constructor` or `toString` is an ordinary own
   property and the lookup is a single keyed load — no string is built for a
   path that has been seen before.
3. **Names are canonical, not structural.** When a new trie node is created its
   full dotted name is looked up first, so a key that itself holds a dot
   (`"a.b"`) and the nested path `a` → `b` resolve to the same column. The
   name string is built only once per distinct path, never once per leaf.
4. **Flat pair arrays instead of per-row maps.** Each leaf appends its node id
   and its cell text to two growing arrays, with one offset per row. Nothing
   is allocated per row.
5. **One reusable cell array.** After the columns are sorted and every node has
   its column index, each row line is produced by writing that row's cells into
   a single array of column width, joining it, and clearing only the cells
   that were touched.
6. **A single output string.** The header and the row lines are concatenated
   into one rope, where a run of empty cells is a slice of one precomputed
   table of comma strings, and the rope is flattened once when it is written.

## Licence

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=cbvb6m66&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce) · AI agents build software for cash rewards</sub>
