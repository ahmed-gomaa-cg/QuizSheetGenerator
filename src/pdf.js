import { zlibSync, strToU8 } from 'fflate'
import { pt } from './layout.js'
import { stamp } from './draw.js'

const n = (x) => Number(x.toFixed(5))
function path({ kind, x, y, u, v, w, h, r }) {
  if (kind === 'line') return `${x} ${y} m ${u} ${v} l S`
  const b = y + h,
    a = x + w,
    k = r * 0.55228475
  return `${x + r} ${y} m ${a - r} ${y} l
    ${a - r + k} ${y} ${a} ${y + r - k} ${a} ${y + r} c ${a} ${b - r} l
    ${a} ${b - r + k} ${a - r + k} ${b} ${a - r} ${b} c ${x + r} ${b} l
    ${x + r - k} ${b} ${x} ${b - r + k} ${x} ${b - r} c ${x} ${y + r} l
    ${x} ${y + r - k} ${x + r - k} ${y} ${x + r} ${y} c h S`
}
function actualText(value) {
  let hex = 'FEFF'
  for (let i = 0; i < value.length; i++) hex += value.charCodeAt(i).toString(16).padStart(4, '0')
  return `/Span << /ActualText <${hex}> >> BDC`
}

// Small PDF 1.7 writer: vector geometry, isolated browser-shaped 406 dpi
// grayscale runs reused within one document, UTF-16BE replacement text.
export function pdf(pages) {
  const parts = [],
    offsets = [],
    kids = [],
    images = new Map()
  let length = 0,
    next = 3
  function push(data) {
    const bytes = typeof data === 'string' ? strToU8(data) : data
    parts.push(bytes)
    length += bytes.length
  }
  function object(id, body, bytes) {
    offsets[id] = length
    push(`${id} 0 obj\n<< ${body}`)
    if (bytes) {
      const zipped = zlibSync(bytes, { level: 4 })
      push(` /Filter /FlateDecode /Length ${zipped.length} >>\nstream\n`)
      push(zipped)
      push('\nendstream')
    } else push(' >>')
    push('\nendobj\n')
  }
  function image(item) {
    const key = JSON.stringify([item.value, item.size, item.bold, item.field === 'Student ID'])
    if (!images.has(key)) {
      const { canvas, w, h } = stamp(item),
        { width, height } = canvas
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
      const gray = new Uint8Array(width * height)
      for (let i = 0; i < gray.length; i++) gray[i] = pixels[i * 4]
      const id = next++
      object(
        id,
        `/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /Width ${width} /Height ${height} /BitsPerComponent 8`,
        gray,
      )
      images.set(key, { id, w, h })
    }
    return images.get(key)
  }
  push('%PDF-1.7\n%âãÏÓ\n')
  object(1, '/Type /Catalog /Pages 2 0 R')
  for (const items of pages) {
    const resources = new Set(),
      ops = [`q ${n(1 / pt)} 0 0 ${-n(1 / pt)} 0 ${n(297 / pt)} cm`]
    for (const i of items) {
      if (i.kind === 'text') {
        const { id, w, h } = image(i)
        resources.add(`/I${id} ${id} 0 R`)
        ops.push(
          `${actualText(i.value)} q ${w} 0 0 ${-h} ${n(i.x - w / 2)} ${n(i.y + h / 2)} cm /I${id} Do Q EMC`,
        )
      } else ops.push(`${n(i.gray / 255)} G ${n(i.width * pt)} w ${path(i)}`)
    }
    const stream = next++,
      page = next++
    object(stream, '', strToU8(ops.join('\n') + '\nQ'))
    object(
      page,
      `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(210 / pt)} ${n(297 / pt)}] /Resources << /XObject << ${[...resources].join(' ')} >> >> /Contents ${stream} 0 R`,
    )
    kids.push(`${page} 0 R`)
  }
  object(2, `/Type /Pages /Count ${kids.length} /Kids [${kids.join(' ')}]`)
  const start = length
  push(`xref\n0 ${next}\n0000000000 65535 f \n`)
  for (let i = 1; i < next; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  push(`trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`)
  const out = new Uint8Array(length)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}
