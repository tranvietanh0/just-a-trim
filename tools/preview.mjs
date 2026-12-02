// Builds dist/preview.html: the whole game in one file that opens by
// double-click, for playtesting without Reddit.
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'

const {outputFiles} = await build({
  bundle: true,
  entryPoints: ['src/client/game.ts'],
  format: 'iife',
  minify: true,
  target: 'es2023',
  write: false,
})
const js = outputFiles[0].text.replaceAll('</script', '<\\/script')
const font = await readFile('public/fonts/grandstander.woff2', 'base64')
const css = (await readFile('public/game.css', 'utf8')).replace(
  /url\([^)]*grandstander\.woff2[^)]*\)/,
  () => `url(data:font/woff2;base64,${font})`,
)
const html = (await readFile('public/game.html', 'utf8'))
  .replace(/<link rel="modulepreload"[^>]*>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace(
    /<script src="game\.js"[^>]*><\/script>/,
    () => `<script>${js}</script>`,
  )

await mkdir('dist', {recursive: true})
await writeFile('dist/preview.html', html)
console.log('dist/preview.html')
