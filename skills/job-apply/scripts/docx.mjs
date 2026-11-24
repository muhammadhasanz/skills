#!/usr/bin/env node
// Plain text -> .docx in the cover-letter format: A4, margins 0.75", Calibri 12pt, line spacing 1.15, no paragraph gaps.
// Zero dependencies (Node.js 22+). Each input line is one paragraph; an empty line stays one empty line.
// Markdown markup is not rendered, so write the letter as plain text.
// Usage: node docx.mjs <input.md> <output.docx>  -> prints the page count (via Word when installed, else an estimate)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { crc32 } from 'node:zlib';

const [src, out] = process.argv.slice(2).map((f) => resolve(f.replace(/^~(?=$|[\\/])/, homedir())));
if (!out) {
  console.log('usage: node docx.mjs <input.md> <output.docx>');
  process.exit(1);
}
const lines = readFileSync(src, 'utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/).map((l) => l.trim());
// Control characters are invalid in XML and would make Word refuse the file.
const esc = (s) => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const font = '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>';
const para = (t) => `<w:p><w:pPr><w:spacing w:after="0" w:line="276" w:lineRule="auto"/>${font}</w:pPr>`
  + (t && `<w:r>${font}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`) + '</w:p>';
const xml = (body) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${body}`;

// Minimal zip writer (stored, no compression) - enough for the three parts of a .docx.
function zip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text), n = Buffer.from(name), h = Buffer.alloc(26); // fields shared by local + central header
    h.writeUInt16LE(20, 0); // version needed
    h.writeUInt16LE(0x21, 8); // date 1980-01-01
    h.writeUInt32LE(crc32(data), 10);
    h.writeUInt32LE(data.length, 14);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt16LE(n.length, 22);
    const sig = Buffer.alloc(4), lead = Buffer.alloc(6), tail = Buffer.alloc(14);
    sig.writeUInt32LE(0x04034b50);
    lead.writeUInt32LE(0x02014b50);
    lead.writeUInt16LE(20, 4); // version made by
    tail.writeUInt32LE(offset, 10);
    locals.push(sig, h, n, data);
    centrals.push(lead, h, tail, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

writeFileSync(out, zip([
  ['[Content_Types].xml', xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')],
  ['_rels/.rels', xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')],
  ['word/document.xml', xml(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines.map(para).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`)],
]));

let pages = '';
if (process.platform === 'win32') {
  const ps = `$w = New-Object -ComObject Word.Application; try { $w.DisplayAlerts = 0; $d = $w.Documents.Open('${out.replace(/'/g, "''")}', $false, $true); $d.ComputeStatistics(2); $d.Close(0) } finally { $w.Quit() }`;
  try {
    pages = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', timeout: 90000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {}
}
// ponytail: rough estimate (~85 chars per line, ~42 lines per page) when Word is absent; use a real renderer if this misleads.
const est = Math.ceil(lines.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 85)), 0) / 42);
console.log(/^\d+$/.test(pages) ? `OK ${out} - pages: ${pages} (Word)` : `OK ${out} - pages: ~${est} (estimate, Word not available)`);
