import { defaults } from './layout.js'

const size = [8, 24],
  stroke = [0.1, 2]
export const controls = {
  Header: {
    main: ['Main height (mm)', 24, 65],
    compact: ['Compact height (mm)', 10, 32],
    courseSize: ['Course (pt)', ...size],
    nameSize: ['Name (pt)', ...size],
    idSize: ['ID (pt)', ...size],
    dataSize: ['Other data (pt)', ...size],
    border: ['Border (pt)', ...stroke],
    radius: ['Corner radius (mm)', 0, 5],
    course: ['Show course'],
    name: ['Show name'],
    id: ['Show ID'],
    group: ['Show group'],
    section: ['Show section'],
    version: ['Show version'],
  },
  Grade: {
    grade: ['Show grade circle'],
    diameter: ['Diameter (mm)', 14, 40],
    gradeStroke: ['Stroke (pt)', ...stroke],
    marksSize: ['Marks (pt)', ...size],
  },
  Page: {
    margin: ['Margins (mm)', 5, 22],
    frame: ['Show frame'],
    frameStroke: ['Frame stroke (pt)', ...stroke],
    position: [
      'Page Number Position',
      ['Inside Header', 'Bottom Center', 'Bottom Left', 'Bottom Right', 'Hidden'],
    ],
  },
  Ruling: {
    ruling: ['Style', ['Lined', 'Blank']],
    spacing: ['Spacing (mm)', 4, 20],
    lineStroke: ['Line stroke (pt)', ...stroke],
    gray: ['Gray (50–235)', 50, 235],
  },
}
export function checkDesign(d) {
  if (!d || Object.keys(d).length !== Object.keys(defaults).length)
    throw Error('Invalid template fields.')
  for (const section of Object.values(controls))
    for (const [key, [label, min, max]] of Object.entries(section)) {
      const v = d[key]
      if (max !== undefined) {
        if (!Number.isFinite(v) || v < min || v > max || (key === 'gray' && !Number.isInteger(v)))
          throw Error(`${label}: enter ${min} to ${max}${key === 'gray' ? ' (whole numbers)' : ''}.`)
      } else if (min ? !min.includes(v) : typeof v !== 'boolean')
        throw Error(`Invalid ${label} setting.`)
    }
  if (d.grade && d.main < d.diameter + 4)
    throw Error('Main height must be at least grade diameter + 4 mm.')
  return d
}
export function serialize(d) {
  return JSON.stringify({ schema: 1, design: checkDesign(d) }, null, 2)
}
export function parseTemplate(text) {
  let value
  try {
    value = JSON.parse(text)
  } catch {
    throw Error('Choose a valid JSON design file.')
  }
  if (value?.schema !== 1 || Object.keys(value).length !== 2)
    throw Error('Unsupported template version or content.')
  return checkDesign(value.design)
}
