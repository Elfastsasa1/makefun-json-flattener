// Fastest Nested JSON Flattener to Dotted CSV — make.fun bounty
// u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce
//
// Reads the one /input/<id>.in (a JSON array of row objects) and writes the
// flattened CSV table to /output/<id>.out.
//
// Method: JSON.parse once, then a single pass over the parsed tree. Dotted
// paths are nodes of a trie held in parallel arrays; the edges of a node are a
// null-prototype object, so a key such as __proto__, constructor or toString
// is an ordinary own property and the lookup is one keyed load — no string is
// built for a path that has been seen before. A new trie node is looked up by
// its full dotted name before it is created, so a key that itself holds a dot
// ("a.b") and the nested path a -> b land on the very same column. Every leaf
// appends its node id and its cell text to two flat arrays, so nothing is
// allocated per row.
//
// The columns are the paths that ever held a leaf, sorted with the default
// UTF-16 code-unit order. A row is sparse, so its line is not built by
// joining a full-width array of cells: the row's column indices are sorted and
// the line is assembled from a precomputed table of comma runs plus the few
// cells the row holds, concatenated into one rope that is flattened when the
// file is written.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const IN_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caseFile = readdirSync(IN_DIR).find((entry) => entry.endsWith('.in')) ?? '';
const caseId = caseFile.slice(0, -3);

const rows = JSON.parse(readFileSync(join(IN_DIR, caseFile), 'utf8'));

const NEEDS_QUOTES = /[",\n\r]/;

// --- trie -------------------------------------------------------------------
// node 0 is the row root and holds no name of its own.
const nodeName = [''];
const nodeKids = [Object.create(null)];
const nodeCol = [-1]; // -1 never a leaf, -2 a leaf whose column index is pending
const byName = new Map();
const noKids = Object.create(null);

const pairNode = [];
const pairText = [];
const rowStart = [0];

function flatten(source, parent) {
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
        // An array of two or more items always holds a comma, so it always
        // needs quoting; only the empty and the one-item array can be plain.
        const text = JSON.stringify(value);
        pairNode.push(node);
        if (value.length > 1) pairText.push('"' + text.replaceAll('"', '""') + '"');
        else if (value.length === 0) pairText.push(text);
        else pairText.push(NEEDS_QUOTES.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text);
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
const columns = [];
for (let n = 1; n < nodeName.length; n++) {
  if (nodeCol[n] === -2) columns.push(nodeName[n]);
}
columns.sort();
const columnCount = columns.length;

const indexOfName = new Map();
for (let i = 0; i < columnCount; i++) indexOfName.set(columns[i], i);
for (let n = 1; n < nodeName.length; n++) {
  if (nodeCol[n] === -2) nodeCol[n] = indexOfName.get(nodeName[n]);
}

const headerCells = new Array(columnCount);
for (let i = 0; i < columnCount; i++) {
  const name = columns[i];
  headerCells[i] = NEEDS_QUOTES.test(name) ? '"' + name.replaceAll('"', '""') + '"' : name;
}

// --- output -----------------------------------------------------------------
// runs[g] is a run of g commas, so a row costs a handful of concatenations
// instead of a full-width join, and the rope is flattened once when written.
const commas = columnCount > 1 ? ','.repeat(columnCount - 1) : '';
const runs = new Array(columnCount);
for (let i = 0; i < columnCount; i++) runs[i] = commas.slice(0, i);

const cellOf = new Array(columnCount);
cellOf.fill('');
const order = [];

let table = headerCells.join(',') + '\n';

for (let r = 0; r < rowCount; r++) {
  const from = rowStart[r];
  const width = rowStart[r + 1] - from;
  if (width === 0) {
    table += commas;
    table += '\n';
    continue;
  }
  for (let i = 0; i < width; i++) {
    const column = nodeCol[pairNode[from + i]];
    cellOf[column] = pairText[from + i];
    order[i] = column;
  }
  for (let a = 1; a < width; a++) {
    const held = order[a];
    let b = a - 1;
    while (b >= 0 && order[b] > held) {
      order[b + 1] = order[b];
      b--;
    }
    order[b + 1] = held;
  }
  let previous = -1;
  for (let i = 0; i < width; i++) {
    const column = order[i];
    const gap = previous === -1 ? column : column - previous;
    if (gap > 0) table += runs[gap];
    table += cellOf[column];
    previous = column;
  }
  const trailing = columnCount - 1 - previous;
  if (trailing > 0) table += runs[trailing];
  table += '\n';
  for (let i = 0; i < width; i++) cellOf[order[i]] = '';
}

writeFileSync(join(OUT_DIR, caseId + '.out'), table);
