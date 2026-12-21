// Wandelt die Erklärung (Markdown) in eine eigenständige, lesbare HTML-Seite um.
// Aufruf: node scripts/md-to-html.mjs [quelle.md] [ziel.html]
// Unterstützt die Teilmenge von Markdown, die ERKLAERUNG.md braucht: Überschriften (1–4),
// Absätze, Tabellen, einfache Listen, Codeblöcke, Trennlinien, fett, Code im Text, Links
// und Bilder. Nicht unterstützt: verschachtelte Listen, Kursiv, Zitate mit mehreren Absätzen.
// Keine externen Abhängigkeiten.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcFile = process.argv[2] ? path.resolve(process.cwd(), process.argv[2]) : path.join(root, 'ERKLAERUNG.md')
const outFile = process.argv[3] ? path.resolve(process.cwd(), process.argv[3]) : srcFile.replace(/\.md$/i, '.html')

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function inline(text) {
  const codes = []
  let t = esc(text).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`)
  t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, href) => `<img src="${href}" alt="${alt}">`)
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => `<a href="${href}">${label}</a>`)
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`)
}

const lines = fs.readFileSync(srcFile, 'utf8').replace(/\r\n?/g, '\n').split('\n')
const html = []
let title = 'Erklärung'
let i = 0

const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))
const isTableSep = (line) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)

while (i < lines.length) {
  const line = lines[i]

  if (/^```/.test(line.trim())) {
    const buf = []
    i++
    while (i < lines.length && !/^```/.test(lines[i].trim())) buf.push(lines[i++])
    i++
    html.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`)
    continue
  }

  if (!line.trim()) { i++; continue }

  const h = line.match(/^(#{1,4})\s+(.*)$/)
  if (h) {
    const level = h[1].length
    if (level === 1) title = h[2].trim()
    html.push(`<h${level}>${inline(h[2].trim())}</h${level}>`)
    i++
    continue
  }

  if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { html.push('<hr>'); i++; continue }

  if (line.trim().startsWith('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
    const head = splitRow(line)
    i += 2
    const rows = []
    while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(splitRow(lines[i++]))
    html.push('<div class="table"><table>')
    html.push('<thead><tr>' + head.map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>')
    for (const r of rows) html.push('<tr>' + r.map(c => `<td>${inline(c)}</td>`).join('') + '</tr>')
    html.push('</tbody></table></div>')
    continue
  }

  if (/^\s*[-*]\s+/.test(line)) {
    const items = []
    while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''))
    html.push('<ul>' + items.map(t => `<li>${inline(t)}</li>`).join('') + '</ul>')
    continue
  }

  if (/^\s*\d+\.\s+/.test(line)) {
    const items = []
    while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''))
    html.push('<ol>' + items.map(t => `<li>${inline(t)}</li>`).join('') + '</ol>')
    continue
  }

  if (/^\s*>/.test(line)) {
    const buf = []
    while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''))
    html.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`)
    continue
  }

  const buf = []
  while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\s*[-*]\s|\s*\d+\.\s|\s*>|\s*\|)/.test(lines[i]) && !/^\s*(-{3,}|\*{3,})\s*$/.test(lines[i])) buf.push(lines[i++])
  if (!buf.length) { buf.push(lines[i++]) }
  const text = buf.join(' ').trim()
  const img = text.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
  if (img) html.push(`<p class="shot"><img src="${img[2]}" alt="${img[1]}"></p>`)
  else if (/^\*\*Bild \d+ –/.test(text)) html.push(`<p class="cap">${inline(text)}</p>`)
  else html.push(`<p>${inline(text)}</p>`)
}

const body = html.join('\n')
const page = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
:root { --ink:#1c2430; --muted:#5a6675; --red:#e2001a; --line:#d9dee5; --soft:#f4f6f8; --paper:#ffffff; }
* { box-sizing:border-box; }
html { background:#e9edf1; }
body { margin:0 auto; max-width:980px; padding:36px 44px 72px; background:var(--paper); color:var(--ink);
  font:17px/1.6 "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif; box-shadow:0 0 0 1px rgba(0,0,0,.06); }
h1 { font-size:34px; line-height:1.2; margin:0 0 10px; letter-spacing:-.01em; }
h1 + p { font-size:19px; color:var(--muted); margin:0 0 6px; }
h1 + p + p { color:var(--muted); }
h2 { font-size:25px; margin:44px 0 12px; padding-top:18px; border-top:4px solid var(--red); }
h3 { font-size:20px; margin:30px 0 8px; }
p { margin:10px 0; }
ul, ol { margin:10px 0 14px; padding-left:26px; }
li { margin:5px 0; }
strong { color:#0f1620; }
code { font:0.9em/1.4 Consolas, "SF Mono", Menlo, monospace; background:var(--soft); border:1px solid var(--line); border-radius:4px; padding:1px 5px; }
pre { background:#0f1620; color:#e8edf2; border-radius:8px; padding:16px 18px; overflow:auto; }
pre code { background:none; border:0; padding:0; color:inherit; font-size:14.5px; }
a { color:#0b57b7; }
hr { border:0; border-top:1px solid var(--line); margin:28px 0; }
.table { overflow-x:auto; margin:14px 0 18px; }
table { width:100%; border-collapse:collapse; font-size:15.5px; }
th, td { border:1px solid var(--line); padding:8px 11px; text-align:left; vertical-align:top; }
th { background:#f0f3f6; }
tbody tr:nth-child(even) td { background:#fafbfc; }
p.shot { margin:30px 0 6px; }
p.shot img { display:block; width:100%; height:auto; border-radius:8px; border:1px solid var(--line); }
p.cap { color:var(--muted); font-size:15.5px; margin:0 0 22px; }
p.cap strong { color:var(--ink); }
blockquote { margin:14px 0; padding:10px 16px; border-left:4px solid var(--red); background:var(--soft); }
@media (max-width:700px) { body { padding:22px 18px 48px; } h1 { font-size:27px; } h2 { font-size:22px; } }
@media print {
  html { background:#fff; }
  body { max-width:none; padding:0; box-shadow:none; font-size:11pt; }
  h2 { break-after:avoid; } h3 { break-after:avoid; }
  tr, p.shot img { break-inside:avoid; }
  a { color:inherit; }
}
</style>
</head>
<body>
${body}
</body>
</html>
`
fs.writeFileSync(outFile, page)
console.log(`HTML geschrieben: ${path.relative(root, outFile)} (${(Buffer.byteLength(page) / 1024).toFixed(0)} kB)`)
