export function keyFor(student, mode) {
  return JSON.stringify(mode === 'section' ? [student.group, student.section] : [student.group])
}
export function groups(students, mode) {
  const result = new Map()
  if (mode === 'none') return result
  for (const s of students) {
    const key = keyFor(s, mode)
    if (!result.has(key))
      result.set(key, {
        label: `Group ${s.group}` + (mode === 'section' ? ` · Section ${s.section}` : ''),
        count: 0,
      })
    result.get(key).count++
  }
  return result
}
export function assigned(student, mode, values) {
  return { ...student, version: mode === 'none' ? '' : values.get(keyFor(student, mode))?.trim() || '' }
}
