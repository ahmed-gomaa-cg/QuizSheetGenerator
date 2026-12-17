import assert from 'node:assert/strict'
import { PDFDocument, PDFName } from 'pdf-lib'
import { inflateSync } from 'node:zlib'
import { unzipSync } from 'fflate'

// Parse downloaded bytes independently of the drawing/layout modules.
export async function inspect(bytes, count) {
  const doc = await PDFDocument.load(bytes)
  assert.equal(doc.getPageCount(), count)
  return doc.getPages().map((page) => {
    const { width, height } = page.getSize()
    assert.ok(
      Math.abs((width * 25.4) / 72 - 210) < 0.001 && Math.abs((height * 25.4) / 72 - 297) < 0.001,
    )
    const stream = page.node.lookup(PDFName.of('Contents'))
    const raw = inflateSync(stream.contents).toString()
    const labels = [...raw.matchAll(/ActualText <FEFF([\da-f]+)>.*? cm \/I(\d+) Do/g)].map(
      ([, hex, id]) => {
        const image = page.node
          .Resources()
          .lookup(PDFName.of('XObject'))
          .lookup(PDFName.of('I' + id))
        assert.equal(image.dict.lookup(PDFName.of('Subtype')).toString(), '/Image')
        return Buffer.from(hex, 'hex').swap16().toString('utf16le')
      },
    )
    const rules = raw.split('\n').filter((line) => line.includes(' w 12 ') && line.includes(' m 198 '))
    return { labels, rules, raw }
  })
}
export async function checkZip(bytes, students, count, versions = [], course = 'Fluid Mechanics') {
  const files = unzipSync(bytes)
  assert.equal(Object.keys(files).length, students.length)
  for (const [index, [id, name, group, section]] of students.entries()) {
    const filename = `${name} - ${id}.pdf`
    assert.ok(Object.hasOwn(files, filename), `Missing ${filename}`)
    const pages = await inspect(files[filename], count)
    for (const [i, page] of pages.entries()) {
      const expected = [
        ...(!i ? ['20', course] : []),
        'Student Name:',
        name.trim().split(/\s+/, 3).join(' '),
        'Student ID:',
        id,
        ...(!i ? ['Group:', group, 'Section:', section] : []),
        ...(versions.length ? ['Version:', versions[index]] : []),
        `Page ${i + 1} of ${count}`,
      ]
      assert.deepEqual(page.labels, expected)
      assert.equal(page.rules.length, i ? 32 : 30)
      assert.equal((page.raw.match(/ c h S/g) || []).length, 2 + Number(!i) + Number(!!versions.length))
    }
  }
  return files
}
