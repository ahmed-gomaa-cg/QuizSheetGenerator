import { unzipSync, strFromU8 } from 'fflate'

const all = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag))
const first = (node, tag) => node?.getElementsByTagNameNS('*', tag)[0]
const rich = (node) =>
  all(node, 't')
    .filter((t) => t.parentNode.localName !== 'rPh')
    .map((t) => t.textContent)
    .join('')
function requireValid(condition) {
  if (!condition) throw Error('Invalid workbook structure.')
}
function column(n) {
  let name = ''
  while (n) {
    n--
    name = String.fromCharCode(65 + (n % 26)) + name
    n = Math.floor(n / 26)
  }
  return name
}
function columnNumber(name) {
  return [...name].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
}

// Only parse workbook parts. Never follow URLs, calculate formulas or load embedded content.
export function openWorkbook(buffer) {
  requireValid(buffer.byteLength <= 25 * 1024 * 1024)
  let total = 0
  const files = unzipSync(new Uint8Array(buffer), {
    filter: (entry) => {
      if (
        !/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[\w.-]+\.xml)$/.test(
          entry.name,
        )
      )
        return false
      total += entry.originalSize
      requireValid(total <= 64 * 1024 * 1024)
      return true
    },
  })
  function xml(path) {
    requireValid(files[path])
    const source = strFromU8(files[path])
    requireValid(!/<!DOCTYPE/i.test(source))
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    requireValid(!first(doc, 'parsererror'))
    return doc
  }
  const book = xml('xl/workbook.xml'),
    relations = xml('xl/_rels/workbook.xml.rels')
  const targets = new Map(
    all(relations, 'Relationship')
      .filter(
        (r) =>
          r.getAttribute('Type')?.endsWith('/worksheet') && r.getAttribute('TargetMode') !== 'External',
      )
      .map((r) => [r.getAttribute('Id'), r.getAttribute('Target').replace(/^\/?(?:xl\/)?/, 'xl/')]),
  )
  const sheets = all(book, 'sheet')
    .map((s) => ({
      name: s.getAttribute('name'),
      path: targets.get([...s.attributes].find((a) => a.localName === 'id')?.value),
    }))
    .filter((s) => s.path)
  requireValid(sheets.length)
  const strings = files['xl/sharedStrings.xml'] ? all(xml('xl/sharedStrings.xml'), 'si').map(rich) : []
  const formats = new Map([
    ['0', 'General'],
    ['1', '0'],
    ['49', '@'],
  ])
  let styles = ['General']
  if (files['xl/styles.xml']) {
    const doc = xml('xl/styles.xml')
    for (const f of all(doc, 'numFmt'))
      formats.set(f.getAttribute('numFmtId'), f.getAttribute('formatCode'))
    const xfs = first(doc, 'cellXfs')
    if (xfs) styles = all(xfs, 'xf').map((x) => formats.get(x.getAttribute('numFmtId') || '0'))
  }
  function read(index) {
    const doc = xml(sheets[index].path),
      rows = [],
      columns = new Set(),
      ranges = all(doc, 'col')
    const data = first(doc, 'sheetData')
    requireValid(data)
    let previous = 0
    for (const tr of all(data, 'row')) {
      const row = Number(tr.getAttribute('r') || previous + 1),
        cells = new Map()
      requireValid(Number.isInteger(row) && row > previous && row <= 1048576)
      previous = row
      let n = 0
      for (const td of all(tr, 'c')) {
        const address = td.getAttribute('r') || column(n + 1) + row
        const match = /^([A-Z]{1,3})(\d+)$/.exec(address)
        requireValid(match && +match[2] === row && !cells.has(match[1]))
        const col = match[1],
          type = td.getAttribute('t') || 'n'
        n = columnNumber(col)
        const style =
          td.getAttribute('s') ??
          tr.getAttribute('s') ??
          ranges
            .find((c) => +c.getAttribute('min') <= n && +c.getAttribute('max') >= n)
            ?.getAttribute('style') ??
          0
        let value = first(td, 'v')?.textContent ?? '',
          problem = ''
        if (first(td, 'f')) problem = 'Formula cell. Paste values only.'
        else if (type === 'inlineStr') value = rich(td)
        else if (type === 's') {
          requireValid(/^\d+$/.test(value) && strings[value] !== undefined)
          value = strings[value]
        } else if (!['n', 'str'].includes(type))
          problem = 'Unsupported cell or Excel error. Paste as text.'
        if (!problem && !value.trim()) continue
        cells.set(col, { value: value.trim(), numeric: type === 'n', format: styles[style], problem })
        columns.add(col)
      }
      if (cells.size) rows.push({ row, cells })
    }
    const header = rows.shift()
    const headers = [...columns]
      .sort((a, b) => columnNumber(a) - columnNumber(b))
      .map((col) => ({ col, label: header?.cells.get(col)?.value || '' }))
    return { headers, rows }
  }
  return { sheets, read }
}
