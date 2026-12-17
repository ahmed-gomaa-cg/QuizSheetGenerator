export const pt = 25.4 / 72
export const defaults = {
  main: 30,
  compact: 12,
  courseSize: 15,
  nameSize: 13,
  idSize: 12.5,
  dataSize: 10,
  border: 0.65,
  radius: 3,
  course: true,
  name: true,
  id: true,
  group: true,
  section: true,
  version: true,
  grade: true,
  diameter: 23,
  gradeStroke: 0.8,
  marksSize: 14,
  margin: 7,
  frame: true,
  frameStroke: 0.8,
  ruling: 'Lined',
  spacing: 8,
  lineStroke: 0.46,
  gray: 186,
  position: 'Inside Header',
}

// Text metrics are injected so pagination and fitting do not depend on the DOM.
export function layout(d, quiz, student, page, measure) {
  const items = [],
    first = page === 1,
    m = d.margin,
    left = m + 3,
    right = 210 - left
  const h = first ? d.main : d.compact,
    bottom = left + h
  const grade = first && d.grade,
    split = right - d.diameter - 7.5
  const college = first && (student.college || quiz.college)
  const start = left + 3 + (college ? 13 : 0),
    end = (grade ? split : right) - 3
  const line = (x, y, u, v, width = 0.5, gray = 155, role = 'divider') =>
    items.push({ kind: 'line', x, y, u, v, width, gray, role })
  const box = (x, y, w, h, r, width = d.border, gray = 100) =>
    items.push({ kind: 'box', x, y, w, h, r: Math.min(r, w / 2, h / 2), width, gray })
  const text = (value, x, y, size, bold, field) =>
    items.push({ kind: 'text', value, x, y, size, bold, field })
  if (d.frame) box(m, m, 210 - 2 * m, 297 - 2 * m, 3.5, d.frameStroke)
  box(left, left, right - left, h, d.radius)
  function fit(value, field, size, bold, w, h) {
    for (; size >= 8; size = Math.max(8, size - 0.25)) {
      const metric = measure(value, size, bold, field)
      if (metric.w <= w && metric.h <= h) return { ...metric, size }
      if (size === 8) break
    }
    throw Error(
      `${field} does not fit on page ${page}. Increase header space or reduce margins or grade size.`,
    )
  }
  if (grade) {
    const r = d.diameter / 2,
      cx = right - 4.5 - r,
      cy = left + h / 2
    if (h < d.diameter + 4) throw Error('Increase main header height to at least grade diameter + 4 mm.')
    line(split, left + 3, split, bottom - 3)
    box(cx - r, cy - r, 2 * r, 2 * r, r, d.gradeStroke, 70)
    line(cx - r, cy, cx + r, cy, d.gradeStroke, 70)
    const size = fit(quiz.marks, 'Total Marks', d.marksSize, true, 1.32 * r, r * 0.68).size
    text(quiz.marks, cx, cy + r * 0.48, size, true, 'Total Marks')
  }
  if (college) {
    // Reserve a separate 10 mm circle and gutter, even when the title is hidden.
    const cx = left + 8, cy = left + 7
    box(cx - 5, cy - 5, 10, 10, 5, 0.8, 70)
    const size = fit(college, 'College', 11, true, 7, 5).size
    text(college, cx, cy, size, true, 'College')
  }
  const number = `Page ${page} of ${quiz.pages}`
  const identity = [],
    details = first ? [] : identity
  if (d.name) {
    const words = student.name.trim().split(/\s+/, 4)
    const name = words.length > 3 ? words.slice(0, 3).join(' ') : student.name
    identity.push(['Student Name', name, d.nameSize])
  }
  if (d.id) identity.push(['Student ID', student.id, d.idSize])
  if (first && d.group) details.push(['Group', student.group, d.dataSize])
  if (first && d.section) details.push(['Section', student.section, d.dataSize])
  if (d.version && student.version) details.push(['Version', student.version, d.dataSize, true])
  if (d.position === 'Inside Header') details.push(['', number, d.dataSize])
  const titles = []
  if (first && d.course) titles.push(['Course Name', student.course || quiz.course])
  if (first && quiz.exam) titles.push(['Exam Name', quiz.exam])
  const rows = (first ? [identity, details] : [identity]).filter((row) => row.length)
  const band = (h - 2) / (rows.length + Number(!!titles.length) || 1)
  let y = left + 1 + band / 2
  if (titles.length) {
    const gap = 6
    let runs, width
    for (let size = d.courseSize; ; size = Math.max(8, size - 0.25)) {
      runs = titles.map(([field, value]) => ({
        field, value, ...fit(value, field, size, true, end - start, band - 1.6),
      }))
      width = runs.reduce((sum, run) => sum + run.w, gap * (runs.length - 1))
      if (width <= end - start) break
      if (size === 8) throw Error('Course Name and Exam Name are too wide. Shorten the titles.')
    }
    let x = Math.max(start, Math.min(105 - width / 2, end - width))
    for (const run of runs) {
      text(run.value, x + run.w / 2, y, run.size, true, run.field)
      x += run.w + gap
    }
    if (runs.length === 2) {
      const divider = x - gap - runs[1].w - gap / 2
      line(divider, y - 2, divider, y + 2)
    }
    if (rows.length) line(start, y + band / 2, end, y + band / 2)
    y += band
  }
  for (const row of rows) {
    // Share unused space, shrinking only after trying the natural widths.
    let cells, spare
    for (let delta = 0; ; delta += 0.25) {
      cells = row.map(([field, value, preferred, badge]) => {
        const label = field ? field + ':' : '',
          bold = !!field
        const a = label
          ? fit(label, field, Math.max(8, d.dataSize - delta), false, end - start, band - 1.6)
          : { w: 0 }
        const b = fit(
          value,
          field || 'Page number',
          Math.max(8, preferred - delta),
          bold,
          end - start,
          band - (badge ? 3.1 : 1.6),
        )
        return {
          field,
          label,
          value,
          a,
          b,
          badge,
          bold,
          w: a.w + (label ? 1.6 : 0) + b.w + (badge ? 4 : 0),
        }
      })
      spare = end - start - cells.reduce((sum, c) => sum + c.w, 0)
      if (spare >= 3 * (cells.length - 1)) break
      if (delta >= 20)
        throw Error(
          `${row.map((c) => c[0] || 'Page').join(' / ')} too wide on page ${page}. Reduce margins or hide a field.`,
        )
    }
    let x = start
    for (const c of cells) {
      if (c.label) text(c.label, x + c.a.w / 2, y, c.a.size, false, c.field + ' label')
      const center = x + c.w - c.b.w / 2 - (c.badge ? 2 : 0)
      if (c.badge) box(center - c.b.w / 2 - 2, y - c.b.h / 2 - 0.9, c.b.w + 4, c.b.h + 1.8, 1.2)
      text(c.value, center, y, c.b.size, c.bold, c.field || 'Page')
      x += c.w + spare / Math.max(1, cells.length - 1)
    }
    y += band
  }
  const footer = d.position.startsWith('Bottom')
  if (footer) {
    const a = fit(number, 'Page', d.dataSize, false, right - left - 6, 5)
    const x = d.position.endsWith('Left')
        ? left + 3 + a.w / 2
      : d.position.endsWith('Right')
        ? right - 3 - a.w / 2
        : 105
    text(number, x, 297 - m - 6, a.size, false, 'Page')
  }
  if (d.ruling === 'Lined') {
    const firstLine = bottom + (first ? 10 : 12),
      last = 297 - m - (footer ? 12 : 8)
    for (let i = 0; firstLine + i * d.spacing <= last + 1e-6; i++) {
      const yy = firstLine + i * d.spacing
      line(m + 5, yy, 205 - m, yy, d.lineStroke, d.gray, 'rule')
    }
  }
  return items
}
