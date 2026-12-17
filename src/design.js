import { defaults } from './layout.js'
import { controls, checkDesign, parseTemplate, serialize } from './template.js'
import { download } from './download.js'

const $ = (id) => document.getElementById(id)
const storageKey = 'quiz.sheet.design.v1'
export function designPanel(change) {
  const inputs = {},
    message = (text) => {
      $('designStatus').textContent = text
    }
  for (const [group, fields] of Object.entries(controls)) {
    const details = document.createElement('details'),
      title = document.createElement('summary'),
      grid = document.createElement('div')
    title.textContent = group
    grid.className = 'grid'
    details.append(title, grid)
    $('design').append(details)
    for (const [key, [name, min, max]] of Object.entries(fields)) {
      const label = document.createElement('label')
      const el = document.createElement(Array.isArray(min) ? 'select' : 'input')
      inputs[key] = el
      el.id = 'design-' + key
      if (Array.isArray(min)) {
        for (const option of min) el.add(new Option(option, option))
        label.className = 'wide'
      } else if (min === undefined) {
        el.type = 'checkbox'
        label.className = 'check'
      } else {
        el.type = 'number'
        el.min = min
        el.max = max
        el.step = key === 'gray' ? '1' : 'any'
      }
      label.append(name, el)
      grid.append(label)
      el.oninput = () => {
        message('')
        change()
      }
    }
  }
  function apply(d) {
    for (const [key, el] of Object.entries(inputs)) {
      if (el.type === 'checkbox') el.checked = d[key]
      else el.value = d[key]
    }
  }
  function read() {
    return checkDesign(
      Object.fromEntries(
        Object.entries(inputs).map(([key, el]) => [
          key,
          el.type === 'checkbox' ? el.checked : el.type === 'number' ? el.valueAsNumber : el.value,
        ]),
      ),
    )
  }
  function storage(action) {
    try {
      return action(localStorage)
    } catch {
      throw Error('Local storage unavailable. Use Export JSON and Import JSON instead.')
    }
  }
  function action(id, fn) {
    $(id).onclick = () => {
      try {
        message(fn())
        change()
      } catch (error) {
        message(error.message)
      }
    }
  }
  action('save', () => {
    const text = serialize(read())
    storage((s) => s.setItem(storageKey, text))
    return 'Design saved locally.'
  })
  action('load', () => {
    const text = storage((s) => s.getItem(storageKey))
    if (!text) throw Error('No saved design. Save a template or import JSON.')
    apply(parseTemplate(text))
    return 'Saved design loaded.'
  })
  action('reset', () => {
    apply(defaults)
    return 'Default design restored.'
  })
  action('exportDesign', () => {
    download(serialize(read()), 'Quiz Design.json', 'application/json')
    return 'Design exported.'
  })
  $('importDesign').onclick = () => $('json').click()
  $('json').onchange = async () => {
    const file = $('json').files[0]
    $('json').value = ''
    if (!file) return
    try {
      if (file.size > 65536) throw Error('Template too large.')
      apply(parseTemplate(await file.text()))
      message('Design imported.')
      change()
    } catch (error) {
      message(error.message)
    }
  }
  apply(defaults)
  return read
}
