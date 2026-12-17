import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { zipSync } from 'fflate'

const read = (path) => readFileSync(path)
const result = await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  format: 'iife',
  target: 'chrome110',
  loader: { '.woff2': 'dataurl', '.xlsx': 'binary' },
  write: false,
  minify: true,
})
const files = {
  'index.html': read('src/index.html'),
  'style.css': read('src/style.css'),
  'app.js': result.outputFiles[0].contents,
  'Students.xlsx': read('assets/Students.xlsx'),
  'MultiCourse.xlsx': read('MultiCourse.xlsx'),
  'Guide.txt': read('Guide.txt'),
}
const licenses = []
for (const name of ['fflate', '@fontsource/noto-sans-arabic', '@fontsource/inter']) {
  const dir = `node_modules/${name}`
  licenses.push(
    `${name} ${JSON.parse(read(dir + '/package.json')).version}\n\n${read(dir + '/LICENSE')}`,
  )
}
files['LICENSES.txt'] = Buffer.from(licenses.join('\n\n---------------------------------\n\n'))
mkdirSync('dist', { recursive: true })
function emit(path, data) {
  if (!existsSync(path) || !read(path).equals(data)) writeFileSync(path, data)
}
for (const [path, data] of Object.entries(files)) emit('dist/' + path, data)
const zip = zipSync(files, { mtime: new Date(2020, 0, 1) })
emit('Quiz-Sheet-Generator.zip', zip)
console.log(`Quiz-Sheet-Generator.zip · ${zip.length} bytes · ${Object.keys(files).join(', ')}`)
