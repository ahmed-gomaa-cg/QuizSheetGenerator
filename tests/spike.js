import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
const dir = mkdtempSync(tmpdir() + '/عربي quiz ')
await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {layout,defaults} from './src/layout.js'
import {measure,fonts} from './src/draw.js'
import {pdf} from './src/pdf.js'
window.run=async()=>{
  await fonts()
  return Array.from(pdf([1,2].map(p=>layout(defaults,{course:'Fluid Mechanics',marks:'20',pages:2},
    {name:'مريم Ali حسن',id:'00240125',group:'B',section:'3',version:'V3'},p,measure))))
}`,
  },
  bundle: true,
  loader: { '.woff2': 'dataurl' },
  outfile: dir + '/app.js',
})
writeFileSync(dir + '/index.html', '<script src="app.js"></script>')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ offline: true })
  await page.goto(pathToFileURL(dir + '/index.html').href)
  writeFileSync(dir + '/sample.pdf', Buffer.from(await page.evaluate(() => window.run())))
  console.log(dir)
} finally {
  await browser.close()
}
