import { openWorkbook } from './excel.js'
import { autoMap, fields, optional, validate } from './roster.js'
import { groups, assigned } from './versions.js'

const $ = (id) => document.getElementById(id)
export function studentPanel(change) {
  let book,
    sheet,
    students = [],
    filtered = [],
    included = [],
    visible = [],
    errors = [],
    selected,
    revision = 0,
    mode = 'none',
    buckets = new Map()
  const values = new Map(), excluded = new Set()
  const filters = [...$('filters').querySelectorAll('select')]
  function assignments(reset = true) {
    if (reset) values.clear()
    mode = $('multiple').value === 'No' ? 'none' : $('mode').value
    $('versions').hidden = mode === 'none'
    const root = $('assignments')
    root.replaceChildren()
    buckets = groups(included, mode)
    if (mode !== 'none' && !included.length)
      root.textContent = 'Select students to assign versions.'
    for (const [key, { label, count }] of buckets) {
      const field = document.createElement('label'),
        input = document.createElement('input')
      field.textContent = `${label} (${count})`
      input.placeholder = 'Version'
      input.value = values.get(key) || ''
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
  }
  function select(index) {
    selected = visible[index]
    $('student').selectedIndex = selected ? index : 0
    $('prev').disabled = index <= 0
    $('next').disabled = !selected || index >= visible.length - 1
    for (const tr of $('rows').children) tr.classList.toggle('active', +tr.dataset.row === selected?.row)
    change()
  }
  function table() {
    const query = $('search').value.trim().toLowerCase()
    const shown = filtered.filter(
      (s) => s.id.toLowerCase().includes(query) || s.name.toLowerCase().includes(query),
    )
    visible = shown.filter((s) => !excluded.has(s.row))
    $('allFiltered').disabled = !filtered.length
    $('allFiltered').checked = !!filtered.length && included.length === filtered.length
    $('allFiltered').indeterminate = included.length > 0 && included.length < filtered.length
    $('rows').replaceChildren()
    $('student').replaceChildren()
    $('student').disabled = !visible.length
    if (!visible.length) $('student').add(new Option(sheet ? 'No selected matches' : 'Sample student'))
    shown.forEach((s) => {
      const tr = $('rows').insertRow(),
        check = document.createElement('input'),
        button = document.createElement('button')
      tr.dataset.row = s.row
      tr.insertCell().textContent = s.row
      check.type = 'checkbox'
      check.setAttribute('aria-label', `Include row ${s.row}: ${s.name} — ${s.course}`)
      check.checked = !excluded.has(s.row)
      check.onchange = () => {
        if (check.checked) excluded.delete(s.row)
        else excluded.add(s.row)
        updateSelection()
        $(`include-${s.row}`).focus({ preventScroll: true })
      }
      check.id = `include-${s.row}`
      tr.insertCell().append(check)
      const avatar = document.createElement('span'), name = document.createElement('bdi')
      avatar.className = 'avatar'
      avatar.setAttribute('aria-hidden', 'true')
      avatar.textContent = s.name.split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase()
      name.textContent = s.name || 'Select'
      button.append(avatar, name)
      button.setAttribute('aria-label', `Preview ${s.name} — ${s.id}`)
      button.disabled = !check.checked
      button.onclick = () => select(visible.indexOf(s))
      tr.insertCell().append(button)
      for (const field of ['id', 'group', 'section', 'college', 'course']) {
        const cell = tr.insertCell()
        cell.dir = 'auto'
        cell.textContent = s[field]
      }
      if (check.checked) $('student').add(new Option(`${s.name} — ${s.id} · ${s.course}`, String(s.row)))
    })
    $('counts').textContent =
      `${included.length} selected · ${filtered.length} filtered · ${shown.length} shown · ${sheet?.rows.length || 0} rows · ${errors.length} errors`
    select(Math.max(0, visible.findIndex((s) => s.row === selected?.row)))
  }
  function updateSelection(reset = false) {
    filtered = students.filter((s) => filters.every((el) =>
      !el.value || el.value === (s[el.name] || '(None)')))
    included = filtered.filter((s) => !excluded.has(s.row))
    assignments(reset)
    table()
  }
  function populateFilters(reset) {
    if (reset) {
      excluded.clear()
      $('search').value = ''
      selected = null
      $('page').value = '1'
    }
    for (const el of filters) {
      const previous = reset ? '' : el.value
      el.replaceChildren(new Option('All', ''))
      const options = new Set(students.map((s) => s[el.name]))
      for (const value of [...options].sort()) el.add(new Option(value || '(None)', value || '(None)'))
      if (previous && ![...el.options].some((o) => o.value === previous))
        el.add(new Option(`${previous} (no matches)`, previous))
      el.value = previous
    }
    updateSelection(reset)
  }
  function courseSource(column) {
    const input = $('course')
    input.disabled = !!column
    if (column) input.value = ''
    input.placeholder = column ? 'Read from each Excel row' : 'e.g. Fluid Mechanics'
    $('courseSource').textContent = column
      ? `Course Name — Excel: ${column}` : 'Course Name (manual, all rows)'
  }
  function mapColumns(reset = true) {
    const mapping = Object.fromEntries(
      [...$('mapping').querySelectorAll('select')].map((el) => [el.name, el.value]),
    )
    for (const el of $('mapping').querySelectorAll('select'))
      for (const opt of el.options)
        opt.disabled =
          !!opt.value && opt.value !== el.value && Object.values(mapping).includes(opt.value)
    const courseSelect = $('mapping').querySelector('select[name=course]')
    courseSource(mapping.course && courseSelect.selectedOptions[0].textContent)
    ;({ students, errors } = validate(sheet.rows, mapping, {
      course: $('course').value, college: $('college').value,
    }))
    $('rowsError').textContent = errors.join('\n')
    populateFilters(reset)
  }
  function chooseSheet() {
    try {
      if (sheet) $('course').value = ''
      sheet = book.read($('sheet').selectedIndex)
      const mapping = autoMap(sheet.headers)
      $('mapping').replaceChildren()
      for (const [name, title] of Object.entries(fields)) {
        const label = document.createElement('label'),
          select = document.createElement('select')
        label.textContent = title + (name === 'college' ? ' (optional)' : '')
        select.name = name
        select.add(new Option(name === 'course' ? 'Manual course' : optional.has(name) ? 'Use default' : 'Choose column', ''))
        for (const h of sheet.headers) select.add(new Option(`${h.col} · ${h.label}`, h.col))
        select.value = mapping[name]
        select.onchange = () => mapColumns()
        label.append(select)
        $('mapping').append(label)
      }
      mapColumns()
      $('columns').open = !students.length && !!sheet.rows.length
    } catch {
      clear('Cannot read this worksheet. Save an unprotected .xlsx with values only and upload again.')
    }
  }
  function clear(message = '') {
    revision++
    if (sheet || !message) $('course').value = ''
    courseSource('')
    book = sheet = selected = null
    students = []
    errors = []
    $('workbook').hidden = true
    $('file').value = ''
    for (const id of ['sheet', 'mapping', 'rowsError', 'filename']) $(id).replaceChildren()
    $('importStatus').textContent = message
    populateFilters(true)
  }
  for (const id of ['course', 'college']) $(id).addEventListener('input', () => {
    if (sheet) mapColumns(false)
  })
  for (const el of filters) el.onchange = () => updateSelection()
  $('resetFilters').onclick = () => {
    for (const el of filters) el.value = ''
    updateSelection()
  }
  $('selectAll').onclick = () => {
    for (const s of filtered) excluded.delete(s.row)
    updateSelection()
  }
  $('clearSelection').onclick = () => {
    for (const s of filtered) excluded.add(s.row)
    updateSelection()
  }
  $('upload').onclick = () => $('file').click()
  $('allFiltered').onchange = () => $($('allFiltered').checked ? 'selectAll' : 'clearSelection').click()
  $('file').onchange = () => load($('file').files[0])
  const drop = $('drop')
  document.ondragover = document.ondrop = event => event.preventDefault()
  drop.ondragover = () => drop.classList.add('dragging')
  drop.ondragleave = event => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove('dragging')
  }
  drop.ondrop = event => {
    event.preventDefault()
    drop.classList.remove('dragging')
    if (!$('workspace').disabled) load(event.dataTransfer.files[0])
  }
  async function load(file) {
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
  $('multiple').onchange = $('mode').onchange = () => {
    assignments()
    change()
  }
  clear()
  return () => {
    const missing = [...buckets].filter(([key]) => !values.get(key)).map(([, g]) => g.label)
    return {
      loaded: !!sheet,
      needsCourse: !$('course').disabled && students.some((s) => !s.course),
      students: included.map((s) => assigned(s, mode, values)),
      selected: selected && assigned(selected, mode, values),
      problem:
        errors[0] ||
        (!sheet
          ? 'Upload an Excel roster to export.'
          : !included.length ? 'Select at least one student or change the download filters.'
          : missing.length
            ? 'Enter versions for ' + missing.join(', ')
            : ''),
    }
  }
}
