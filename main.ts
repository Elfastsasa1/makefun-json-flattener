// Fastest Nested JSON Flattener to Dotted CSV — make.fun bounty
// u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce
//
// Reads the one /input/<id>.in (a JSON array of row objects) and writes the
// flattened CSV table to /output/<id>.out.
//
// Method: JSON.parse once, then a single pass over the parsed tree. Dotted
// paths are nodes of a trie held in parallel arrays; the trie edges are
// null-prototype objects, so keys such as __proto__ and constructor stay
// ordinary own properties. A new trie node is looked up by its full dotted
// name before it is created, so a key that itself holds a dot ("a.b") and the
// nested path a -> b land on the very same column. Every leaf appends
// (node id, cell text) to flat arrays, so no per-row Map or object is ever
// allocated. The columns are the paths that held a leaf, sorted with the
// default UTF-16 code-unit order, and each row line is produced by filling one
// reusable cell array and joining it.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const IN_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

let caseId = '';
for (const entry of readdirSync(IN_DIR)) {
  if (entry.endsWith('.in')) {
    caseId = entry.slice(0, -3);
    break;
  }
}

const rows = JSON.parse(readFileSync(join(IN_DIR, caseId + '.in'), 'utf8'));

const NEEDS_QUOTES = /[",\n\r]/;

// --- trie -------------------------------------------------------------------
// node 0 is the row root and holds no name of its own.
const nodeName: string[] = [''];
const nodeKids: object[] = [Object.create(null)];
const nodeCol: number[] = [-1]; // -1 never a leaf, -2 a leaf whose index is pending
const byName = new Map<string, number>();
const noKids = Object.create(null);

const pairNode: number[] = [];
const pairText: string[] = [];
const rowStart: number[] = [0];

function flatten(source: object, parent: number): void {
  const edges = nodeKids[parent];
  for (const key in source) {
    const value = source[key];
    let node = edges[key];
    if (node === undefined) {
      const name = parent === 0 ? key : nodeName[parent] + '.' + key;
      const known = byName.get(name);
      if (known === undefined) {
        node = nodeName.length;
        nodeName.push(name);
        nodeKids.push(noKids);
        nodeCol.push(-1);
        byName.set(name, node);
      } else {
        node = known;
      }
      edges[key] = node;
    }
    const kind = typeof value;
    if (kind === 'object') {
      if (value === null) {
        pairNode.push(node);
        pairText.push('');
        nodeCol[node] = -2;
      } else if (Array.isArray(value)) {
        const text = JSON.stringify(value);
        pairNode.push(node);
        pairText.push(NEEDS_QUOTES.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text);
        nodeCol[node] = -2;
      } else {
        if (nodeKids[node] === noKids) nodeKids[node] = Object.create(null);
        flatten(value, node);
      }
    } else if (kind === 'string') {
      pairNode.push(node);
      pairText.push(
        NEEDS_QUOTES.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value,
      );
      nodeCol[node] = -2;
    } else {
      pairNode.push(node);
      pairText.push('' + value);
      nodeCol[node] = -2;
    }
  }
}

const rowCount = rows.length;
for (let r = 0; r < rowCount; r++) {
  flatten(rows[r], 0);
  rowStart.push(pairNode.length);
}

// --- columns ----------------------------------------------------------------
const columns: string[] = [];
for (let n = 1; n < nodeName.length; n++) {
  if (nodeCol[n] === -2) columns.push(nodeName[n]);
}
columns.sort();
const columnCount = columns.length;

const indexOfName = new Map<string, number>();
for (let i = 0; i < columnCount; i++) indexOfName.set(columns[i], i);
for (let n = 1; n < nodeName.length; n++) {
  if (nodeCol[n] === -2) nodeCol[n] = indexOfName.get(nodeName[n]) as number;
}

const headerCells = new Array<string>(columnCount);
for (let i = 0; i < columnCount; i++) {
  const name = columns[i];
  headerCells[i] = NEEDS_QUOTES.test(name) ? '"' + name.replaceAll('"', '""') + '"' : name;
}

const lines = new Array<string>(rowCount + 1);
lines[0] = headerCells.join(',');

const cells = new Array<string>(columnCount);
cells.fill('');

for (let r = 0; r < rowCount; r++) {
  const from = rowStart[r];
  const to = rowStart[r + 1];
  for (let i = from; i < to; i++) cells[nodeCol[pairNode[i]]] = pairText[i];
  lines[r + 1] = cells.join(',');
  for (let i = from; i < to; i++) cells[nodeCol[pairNode[i]]] = '';
}

writeFileSync(join(OUT_DIR, caseId + '.out'), lines.join('\n') + '\n');
