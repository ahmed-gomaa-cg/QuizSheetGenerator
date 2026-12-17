import test from 'node:test'
import assert from 'node:assert/strict'
import { readID, validate, autoMap } from '../src/roster.js'
import { assigned, groups } from '../src/versions.js'
import { layout, defaults } from '../src/layout.js'
import { serialize, parseTemplate } from '../src/template.js'
import { pdfName, archiveName } from '../src/names.js'

const mapping = autoMap(
  [' ID ', 'Student   NAME', 'group', 'Section', 'ignored'].map((label, i) => ({
    label,
    col: 'ABCDE'[i],
  })),
)
const row = (row, id, name = 'Name') => ({
  row,
  cells: new Map([id, name, '0', '0'].map((value, i) => ['ABCD'[i], { value }])),
})
test('normalized headers, text IDs, zero values and duplicate names', () => {
  assert.deepEqual(mapping, { id: 'A', name: 'B', group: 'C', section: 'D', college: '', course: '' })
  const { students, errors } = validate([row(4, ' 001 '), row(7, '002')], mapping, { course: 'Math' })
  assert.deepEqual(errors, [])
  assert.deepEqual(students[0], { row: 4, id: '001', name: 'Name', group: '0', section: '0', college: '', course: 'Math' })
})
test('prefer unique explicit titles over generic aliases, never infer from codes or ties', () => {
  const course = (...labels) => autoMap(labels.map((label, i) => ({ label, col: 'ABC'[i] }))).course
  for (const alias of ['Course_Name', ' Subject NAME ', 'course-title', 'Module Name',
    'اسم المادة', 'اسم المقرر', 'إسم المقرر الدراسي'])
    assert.equal(course('Course', alias, 'Subject Code'), 'B')
  for (const alias of ['Subject', 'Module', 'المادة', 'المقرر'])
    assert.equal(course('Course Code', alias), 'B')
  assert.equal(course('Course ID', 'Subject Code'), '')
  assert.equal(course('Course', 'Course Name', 'Subject Name'), '')
  assert.equal(course('Subject', 'المادة'), '')
})
test('mapped course is authoritative; college still defaults and does not separate duplicates', () => {
  const map = { ...mapping, ...Object.fromEntries(Object.entries(autoMap([
    { label: 'College', col: 'E' }, { label: ' Course ', col: 'F' },
  ])).filter(([, col]) => col)) }
  const rows = [row(2, '01'), row(9, '01')]
  rows[0].cells.set('E', { value: 'it' }).set('F', { value: 'Civil Law' })
  assert.match(validate(rows, map).errors.join(), /Row 9.*course/)
  const missing = validate(rows, map, { course: 'Civil Law' })
  assert.equal(missing.students[1].course, '')
  assert.equal(missing.errors.length, 1)
  assert.match(missing.errors[0], /Row 9, F.*F9/)
  rows[1].cells.set('F', { value: ' civil  LAW ' })
  assert.match(validate(rows, map, { college: 'BA' }).errors.join(), /Rows 2, 9.*Duplicate ID.*Civil Law/)
  rows[1].cells.set('F', { value: 'Math' })
  const { students, errors } = validate(rows, map, { course: 'Math', college: 'BA' })
  assert.deepEqual(errors, [])
  assert.deepEqual(students.map((s) => [s.college, s.course]), [['IT', 'Civil Law'], ['BA', 'Math']])
  rows[1].cells.set('E', { value: 'Other' })
  assert.match(validate(rows, map).errors.join(), /Row 9, E/)
})
test('ambiguous and formatted numeric IDs', () => {
  const numeric = (value) => readID({ numeric: true, value, format: '00000000' })
  assert.equal(numeric('240123'), '00240123')
  for (const v of ['1234567890123456', '1E15', '1.2']) assert.throws(() => numeric(v))
})
test('unresolved course or ID never forms a duplicate pair', () => {
  const rows = [row(2, '001'), row(3, '001')]
  for (const r of rows) r.cells.set('E', { value: '  ' })
  for (const course of ['', 'E']) {
    const { errors } = validate(rows, { ...mapping, course })
    assert.equal(errors.length, 2)
    assert.doesNotMatch(errors.join(), /Duplicate/)
  }
  for (const field of ['A', 'E']) {
    rows[0].cells.set('E', { value: 'Math' })
    rows[1].cells.set('E', { value: 'Math' })
    rows[0].cells.get(field).problem = 'Formula not supported'
    assert.equal(validate(rows, { ...mapping, course: 'E' }).errors.length, 1)
    delete rows[0].cells.get(field).problem
  }
})
test('report all conflicting rows and missing fields', () => {
  const { errors } = validate([row(2, ' 001'), row(8, '001', ''), row(9, '001')], mapping, { course: 'Math' })
  assert.match(errors.join(' '), /Row 8, B.*Rows 2, 8, 9, A/)
  assert.ok(validate([row(2, '1')], { ...mapping, id: 'B' }).errors.length)
  assert.ok(validate([], mapping).errors.length)
})
test('active mode and composite keys isolate equal sections', () => {
  const students = ['A3', 'A4', 'B3', 'A3'].map(([group, section]) => ({ group, section }))
  for (const [mode, expected] of [
    ['group', ['V1', 'V1', 'V2', 'V1']],
    ['section', ['V1', 'V2', 'V3', 'V1']],
  ]) {
    const values = new Map([...groups(students, mode).keys()].map((key, i) => [key, 'V' + (i + 1)]))
    assert.deepEqual(
      students.map((s) => assigned(s, mode, values).version),
      expected,
    )
    assert.equal(assigned(students[0], 'none', values).version, '')
  }
})
const sheet = (page, d = {}, name = 'Name') =>
  layout(
    { ...defaults, ...d },
    { course: 'Course', pages: 3, marks: '20' },
    { name, id: '001', group: 'A', section: '3' },
    page,
    (v, size) => ({ w: (v.length * size) / 6, h: size / 4 }),
  )
test('student names on first and subsequent sheets use at most three words', () => {
  for (const [name, expected] of [
    ['أحمد محمد علي إبراهيم', 'أحمد محمد علي'],
    ['  مريم\tAli  حسن\u00a0سالم عمر', 'مريم Ali حسن'],
    ['مريم Ali حسن', 'مريم Ali حسن'],
    ['Sara  Ahmed', 'Sara  Ahmed'],
    ['Omar', 'Omar'],
  ]) {
    for (const page of [1, 2]) {
      assert.equal(sheet(page, {}, name).find((item) => item.field === 'Student Name').value, expected)
    }
  }
})
test('default geometry and safe footer positions', () => {
  for (const p of [1, 2]) {
    const items = sheet(p),
      rules = items.filter((i) => i.role === 'rule')
    assert.equal(rules.length, p === 1 ? 30 : 32)
    assert.equal(rules[0].y, p === 1 ? 50 : 34)
    assert.equal(rules.at(-1).y, 282)
    assert.equal(items.filter((i) => i.field === 'Total Marks').length, p === 1 ? 1 : 0)
    assert.equal(items.filter((i) => i.field === 'Version').length, 0)
    assert.equal(
      sheet(p, { ruling: 'Blank' }).some((i) => i.role === 'rule'),
      false,
    )
    for (const position of ['Inside Header', 'Bottom Left', 'Bottom Center', 'Bottom Right', 'Hidden']) {
      const list = sheet(p, { position }),
        numbers = list.filter((i) => i.field === 'Page')
      assert.equal(numbers.length, position === 'Hidden' ? 0 : 1)
      if (position.startsWith('Bottom'))
        assert.ok(numbers[0].y > list.filter((i) => i.role === 'rule').at(-1).y + 3)
    }
  }
})
test('design schema rejects unsafe values and extra data', () => {
  assert.deepEqual(parseTemplate(serialize(defaults)), defaults)
  for (const patch of [{ main: 24 }, { gray: -1 }, { spacing: 0 }, { name: 'person' }, { students: [] }])
    assert.throws(() => serialize({ ...defaults, ...patch }))
  assert.throws(() => parseTemplate('{"schema":2}'))
})
test('Windows names, truncation, Unicode and case-insensitive collisions', () => {
  const seen = new Set(),
    name = (name, id) => pdfName({ name, id }, seen)
  assert.equal(archiveName('CON. '), '_CON.zip')
  assert.equal(name('A/B', '00:1'), 'A_B - 00_1.pdf')
  assert.equal(name('a\\b', '00?1'), 'a_b - 00_1 (2).pdf')
  const long = name('اسم '.repeat(100), '00240123')
  assert.ok(Buffer.byteLength(long) <= 240 && long.endsWith(' - 00240123.pdf'))
})
