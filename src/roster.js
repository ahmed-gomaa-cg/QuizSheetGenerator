export const fields = {
  id: 'ID', name: 'Student Name', group: 'Group', section: 'Section',
  college: 'College', course: 'Course Name',
}
export const optional = new Set(['college', 'course'])
const normalize = (s) => s.toLowerCase().replace(/\s+/gu, '')
const courseHeaders = [
  ['Course Name', 'Course Title', 'Subject Name', 'Subject Title', 'Module Name', 'Module Title',
    'اسم المادة', 'اسم المقرر', 'اسم المقرر الدراسي', 'اسم المادة الدراسية', 'عنوان المقرر', 'عنوان المادة'],
  ['Course', 'Subject', 'Module', 'المادة', 'المقرر', 'المقرر الدراسي', 'المادة الدراسية', 'مادة', 'مقرر'],
]
const headerKey = (label) => normalize(label.normalize('NFKC'))
  .replace(/[_\-ـ\u064b-\u065f\u200e\u200f]/gu, '').replace(/[أإآ]/gu, 'ا')
function courseColumn(headers) {
  for (const aliases of courseHeaders) {
    const keys = new Set(aliases.map(headerKey))
    const matches = headers.filter((h) => keys.has(headerKey(h.label)))
    if (matches.length) return matches.length === 1 ? matches[0].col : ''
  }
  return ''
}
export function autoMap(headers) {
  return Object.fromEntries(
    Object.entries(fields).map(([field, label]) => {
      if (field === 'course') return [field, courseColumn(headers)]
      const matches = headers.filter((h) => normalize(h.label) === normalize(label))
      return [field, matches.length === 1 ? matches[0].col : '']
    }),
  )
}
export function readID(cell) {
  if (!cell.numeric) return cell.value
  const { value, format } = cell
  if (!/^\d{1,15}$/.test(value) || !/^(?:General|@|0{1,64})$/i.test(format))
    throw Error('Ambiguous or imprecise numeric ID. Re-enter as text from the original source.')
  return format.startsWith('0') ? value.padStart(format.length, '0') : value
}
export function validate(rows, mapping, defaults = {}) {
  const errors = [],
    students = [],
    ids = new Map(),
    used = new Set()
  for (const [key, label] of Object.entries(fields)) {
    if (!mapping[key] && optional.has(key)) continue
    if (!mapping[key]) errors.push(`Map the ${label} column.`)
    else if (used.has(mapping[key]))
      errors.push(`Column ${mapping[key]} is already mapped. Choose another for ${label}.`)
    used.add(mapping[key])
  }
  if (!rows.length) errors.push('No student rows. Upload a populated workbook.')
  if (errors.length) return { errors, students }
  for (const { row, cells } of rows) {
    const student = { row }
    for (const [key, label] of Object.entries(fields)) {
      const col = mapping[key],
        cell = cells.get(col)
      student[key] = cell?.value.trim() || ''
      try {
        if (cell?.problem) throw Error(cell.problem)
        if (key === 'course' && !col) student.course = defaults.course?.trim() || ''
        if (key === 'college') {
          student.college = (student.college || defaults.college?.trim() || '').toUpperCase()
          if (!['', 'IT', 'BA'].includes(student.college)) throw Error('Use IT, BA or leave blank.')
          continue
        }
        if (key === 'course' && !student.course) throw Error(col
          ? `Fill in the course in Excel cell ${col}${row} and upload again, or correct the column mapping.`
          : 'Map the course column or enter one course in Quiz setup.')
        if (!student[key]) throw Error('Required value is missing.')
        if (key === 'id') student.id = readID({ ...cell, value: student.id })
      } catch (error) {
        if (key === 'id' || key === 'course') student[key] = ''
        errors.push(`Row ${row}, ${col || 'default'} (${label}): ${error.message}`)
      }
    }
    if (student.id && student.course) {
      const key = JSON.stringify([student.id, student.course.normalize('NFC').toLowerCase().replace(/\s+/g, ' ')])
      if (!ids.has(key)) ids.set(key, { course: student.course, rows: [] })
      ids.get(key).rows.push(row)
    }
    students.push(student)
  }
  for (const { course, rows: list } of ids.values())
    if (list.length > 1)
      errors.push(
        `Rows ${list.join(', ')}, ${mapping.id} (ID): Duplicate ID in course “${course}”. Correct all conflicting rows.`,
      )
  return { students, errors }
}
