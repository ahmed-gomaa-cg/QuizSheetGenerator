import latin from '@fontsource/inter/files/inter-latin-400-normal.woff2'
import strong from '@fontsource/inter/files/inter-latin-700-normal.woff2'
import arabic from '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff2'
import { pt } from './layout.js'

export async function fonts() {
  for (const [name, url, weight] of [
    ['Inter', latin, '400'],
    ['Inter', strong, '700'],
    ['Arabic', arabic, '700'],
  ]) {
    const face = new FontFace(name, `url(${url})`, { weight })
    document.fonts.add(await face.load())
  }
}
const scale = 16,
  probe = document.createElement('canvas').getContext('2d')
function prepare(ctx, value, size, bold, field) {
  ctx.font = `${bold ? 700 : 400} ${size * pt * scale}px Inter, Arabic`
  ctx.direction =
    field !== 'Student ID' && /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(value)
      ? 'rtl'
      : 'ltr'
  ctx.textAlign = 'center'
}
export function measure(value, size, bold, field) {
  prepare(probe, value, size, bold, field)
  const t = probe.measureText(value)
  const width =
    Math.ceil(Math.max(t.width, 2 * t.actualBoundingBoxLeft, 2 * t.actualBoundingBoxRight)) + 6
  const height = Math.ceil(t.actualBoundingBoxAscent + t.actualBoundingBoxDescent) + 6
  return { w: width / scale, h: height / scale, baseline: 3 + t.actualBoundingBoxAscent }
}
export function stamp({ value, size, bold, field }) {
  const { w, h, baseline } = measure(value, size, bold, field)
  const canvas = document.createElement('canvas')
  canvas.width = w * scale
  canvas.height = h * scale
  const ctx = canvas.getContext('2d')
  prepare(ctx, value, size, bold, field)
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'black'
  ctx.fillText(value, canvas.width / 2, baseline)
  return { canvas, w, h }
}
export function preview(canvas, items) {
  const ctx = canvas.getContext('2d')
  const pixels = Math.round(canvas.getBoundingClientRect().width * devicePixelRatio) || 1680
  canvas.width = pixels
  canvas.height = Math.round((pixels * 297) / 210)
  ctx.scale(canvas.width / 210, canvas.height / 297)
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 210, 297)
  ctx.imageSmoothingQuality = 'high'
  for (const item of items) {
    const { x, y, w, h, r, width, gray } = item
    if (item.kind === 'text') {
      const image = stamp(item)
      ctx.drawImage(image.canvas, x - image.w / 2, y - image.h / 2, image.w, image.h)
    } else {
      ctx.beginPath()
      ctx.lineWidth = width * pt
      ctx.strokeStyle = `rgb(${gray} ${gray} ${gray})`
      if (item.kind === 'box') ctx.roundRect(x, y, w, h, r)
      else {
        ctx.moveTo(x, y)
        ctx.lineTo(item.u, item.v)
      }
      ctx.stroke()
    }
  }
}
