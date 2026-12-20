// Baut den 3D-Zugsimulator als eine einzige, offline im Browser zu öffnende HTML-Datei.
// Ergebnis: public/db-simulator-3d.html (und dist/db-simulator-3d.html, falls dist existiert).
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const entry = path.resolve(root, 'src/simulator/standalone.jsx')

const result = await build({
  configFile: false,
  root,
  plugins: [react()],
  logLevel: 'warn',
  build: {
    write: false,
    target: 'es2020',
    minify: 'esbuild',
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      input: entry,
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'app.js',
        assetFileNames: 'app.[ext]',
      },
    },
  },
})

const outputs = (Array.isArray(result) ? result : [result]).flatMap(r => r.output || [])
let js = ''
let css = ''
for (const out of outputs) {
  if (out.type === 'chunk' && out.isEntry) js += out.code
  else if (out.type === 'asset' && String(out.fileName).endsWith('.css')) css += String(out.source)
}
if (!js) throw new Error('Einzeldatei-Build: kein JavaScript erzeugt')
if (js.includes('import.meta')) console.warn('Hinweis: import.meta im Bundle vorhanden')

const safeJs = js.replace(/<\/script/gi, '<\\/script')
const safeCss = css.replace(/<\/style/gi, '<\\/style')
const favicon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='10' fill='%23e2001a'/%3E%3Ctext x='32' y='45' font-family='Arial' font-size='34' font-weight='bold' text-anchor='middle' fill='white'%3EDB%3C/text%3E%3C/svg%3E"

const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
<title>DB Simulator · 3D · Einzeldatei</title>
<meta name="description" content="3D-Zugsimulator als Einzeldatei: ICE 4, ICE 3, IC 2 und ICE Spezial durch Deutschland."/>
<meta name="theme-color" content="#0b141c"/>
<link rel="icon" href="${favicon}"/>
<style>${safeCss}</style>
</head>
<body>
<div id="root"></div>
<script>${safeJs}</script>
</body>
</html>
`

const publicFile = path.join(root, 'public', 'db-simulator-3d.html')
fs.mkdirSync(path.dirname(publicFile), { recursive: true })
fs.writeFileSync(publicFile, html)
console.log(`Einzeldatei geschrieben: public/db-simulator-3d.html (${(Buffer.byteLength(html) / 1024).toFixed(0)} kB)`)

const distDir = path.join(root, 'dist')
if (fs.existsSync(distDir)) {
  fs.writeFileSync(path.join(distDir, 'db-simulator-3d.html'), html)
  console.log('Kopie in dist/db-simulator-3d.html geschrieben')
}
