export const fields = { id: 'ID', name: 'Student Name', group: 'Group', section: 'Section' }
const normalize = (s) => s.toLowerCase().replace(/\s+/gu, '')
export function autoMap(headers) {
  return Object.fromEntries(
    Object.entries(fields).map(([field, label]) => {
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
export function validate(rows, mapping) {
  const errors = [],
    students = [],
    ids = new Map(),
    used = new Set()
  for (const [key, label] of Object.entries(fields)) {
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
        if (!student[key]) throw Error('Required value is missing.')
        if (key === 'id') student.id = readID({ ...cell, value: student.id })
      } catch (error) {
        errors.push(`Row ${row}, ${col} (${label}): ${error.message}`)
      }
    }
    if (student.id) {
      if (!ids.has(student.id)) ids.set(student.id, [])
      ids.get(student.id).push(row)
    }
    students.push(student)
  }
  for (const list of ids.values())
    if (list.length > 1)
      errors.push(
        `Rows ${list.join(', ')}, ${mapping.id} (ID): Duplicate ID. Correct all conflicting rows.`,
      )
  return { students, errors }
}
