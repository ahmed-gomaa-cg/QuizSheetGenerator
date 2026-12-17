import { openWorkbook } from './excel.js'
import { autoMap, fields, validate } from './roster.js'
import { groups, assigned } from './versions.js'

const $ = (id) => document.getElementById(id)
export function studentPanel(change) {
  let book,
    sheet,
    students = [],
    visible = [],
    errors = [],
    selected,
    revision = 0,
    mode = 'none',
    buckets = new Map()
  const values = new Map()
  function assignments() {
    values.clear()
    mode = $('multiple').value === 'No' ? 'none' : $('mode').value
    $('versions').hidden = mode === 'none'
    const root = $('assignments')
    root.replaceChildren()
    buckets = groups(students, mode)
    if (mode !== 'none' && !students.length)
      root.textContent = 'Upload and map a workbook to assign versions.'
    for (const [key, { label, count }] of buckets) {
      const field = document.createElement('label'),
        input = document.createElement('input')
      field.textContent = `${label} (${count})`
      input.placeholder = 'Version'
      input.required = true
      input.autocomplete = 'off'
      input.setAttribute('aria-label', `${label} version`)
      input.oninput = () => {
        values.set(key, input.value.trim())
        change()
      }
      field.append(input)
      root.append(field)
    }
    change()
  }
  function select(index) {
    selected = visible[index]
    $('student').selectedIndex = selected ? index : 0
    $('prev').disabled = index <= 0
    $('next').disabled = !selected || index >= visible.length - 1
    for (const tr of $('rows').children) tr.classList.toggle('active', tr.sectionRowIndex === index)
    change()
  }
  function table() {
    const query = $('search').value.trim().toLowerCase()
    visible = students.filter(
      (s) => s.id.toLowerCase().includes(query) || s.name.toLowerCase().includes(query),
    )
    $('rows').replaceChildren()
    $('student').replaceChildren()
    $('student').disabled = !visible.length
    if (!visible.length) $('student').add(new Option(students.length ? 'No matches' : 'Sample student'))
    visible.forEach((s, i) => {
      const tr = $('rows').insertRow(),
        button = document.createElement('button')
      tr.insertCell().textContent = s.row
      button.textContent = s.id || 'Select'
      button.onclick = () => select(i)
      tr.insertCell().append(button)
      for (const field of ['name', 'group', 'section']) {
        const cell = tr.insertCell()
        cell.dir = 'auto'
        cell.textContent = s[field]
      }
      $('student').add(new Option(`${s.name} — ${s.id}`, String(i)))
    })
    $('counts').textContent =
      `${visible.length} shown · ${sheet?.rows.length || 0} rows · ${errors.length} errors`
    select(Math.max(0, visible.indexOf(selected)))
  }
  function mapColumns() {
    const mapping = Object.fromEntries(
      [...$('mapping').querySelectorAll('select')].map((el) => [el.name, el.value]),
    )
    for (const el of $('mapping').querySelectorAll('select'))
      for (const opt of el.options)
        opt.disabled =
          !!opt.value && opt.value !== el.value && Object.values(mapping).includes(opt.value)
    ;({ students, errors } = validate(sheet.rows, mapping))
    $('rowsError').textContent = errors.join('\n')
    $('search').value = ''
    selected = null
    table()
    assignments()
  }
  function chooseSheet() {
    try {
      sheet = book.read($('sheet').selectedIndex)
      const mapping = autoMap(sheet.headers)
      $('mapping').replaceChildren()
      for (const [name, title] of Object.entries(fields)) {
        const label = document.createElement('label'),
          select = document.createElement('select')
        label.textContent = title
        select.name = name
        select.add(new Option('Choose column', ''))
        for (const h of sheet.headers) select.add(new Option(`${h.col} · ${h.label}`, h.col))
        select.value = mapping[name]
        select.onchange = mapColumns
        label.append(select)
        $('mapping').append(label)
      }
      mapColumns()
    } catch {
      clear('Cannot read this worksheet. Save an unprotected .xlsx with values only and upload again.')
    }
  }
  function clear(message = '') {
    revision++
    book = sheet = selected = null
    students = []
    errors = []
    $('workbook').hidden = true
    $('search').value = ''
    $('file').value = ''
    for (const id of ['sheet', 'mapping', 'rowsError', 'filename']) $(id).replaceChildren()
    $('importStatus').textContent = message
    $('page').value = '1'
    table()
    assignments()
  }
  $('upload').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const file = $('file').files[0]
    if (!file) return
    clear('Reading workbook…')
    const ticket = revision
    try {
      if (!/\.xlsx$/i.test(file.name) || file.size > 25 * 1024 * 1024) throw Error()
      const bytes = await file.arrayBuffer()
      if (ticket !== revision) return
      book = openWorkbook(bytes)
      $('filename').textContent = file.name
      for (const s of book.sheets) $('sheet').add(new Option(s.name))
      $('importStatus').textContent = ''
      $('workbook').hidden = false
      chooseSheet()
    } catch {
      if (ticket === revision)
        clear('Cannot open file. Upload a valid, unprotected .xlsx (up to 25 MB).')
    }
  }
  $('sheet').onchange = chooseSheet
  $('clear').onclick = () => clear()
  $('student').onchange = () => select($('student').selectedIndex)
  $('search').oninput = table
  $('prev').onclick = () => select(visible.indexOf(selected) - 1)
  $('next').onclick = () => select(visible.indexOf(selected) + 1)
  $('multiple').onchange = $('mode').onchange = assignments
  clear()
  return () => {
    const missing = [...buckets].filter(([key]) => !values.get(key)).map(([, g]) => g.label)
    return {
      students: students.map((s) => assigned(s, mode, values)),
      selected: selected && assigned(selected, mode, values),
      problem:
        errors[0] ||
        (!students.length
          ? 'Upload an Excel roster to export.'
          : missing.length
            ? 'Enter versions for ' + missing.join(', ')
            : ''),
    }
  }
}
