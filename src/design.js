import { defaults } from './layout.js'
import { controls, checkDesign, parseTemplate, serialize } from './template.js'
import { download } from './download.js'

const $ = (id) => document.getElementById(id)
const storageKey = 'quiz.sheet.design.v1'
const common = {
  spacing: 'Line spacing (mm)', margin: 'Page margin (mm)',
  name: 'Student name', id: 'Student ID', grade: 'Grade circle on first page', frame: 'Page frame',
}

function stepper(label, input, name) {
  const field = document.createElement('div')
  const adjust = (delta, action) => {
    const button = document.createElement('button')
    button.textContent = delta > 0 ? '+' : '−'
    button.setAttribute('aria-label', `${action} ${name}`)
    button.onclick = () => {
      const value = input.value === '' ? defaults[input.id.slice(7)] : input.valueAsNumber + delta
      input.value = Math.max(+input.min, Math.min(+input.max, value))
      input.dispatchEvent(new Event('input'))
    }
    return button
  }
  label.htmlFor = input.id
  field.className = 'stepper'
  field.append(label, adjust(-1, 'Decrease'), input, adjust(1, 'Increase'))
  return field
}

export function designPanel(change) {
  const inputs = {},
    message = (text) => {
      $('designStatus').textContent = text
    }
  const choices = [...$('writing').querySelectorAll('[name=ruling]')]
  for (const radio of choices) radio.oninput = () => {
    message('')
    change()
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
      if (key === 'ruling') continue
      const label = document.createElement('label')
      const el = document.createElement(Array.isArray(min) ? 'select' : 'input')
      inputs[key] = el
      el.id = 'design-' + key
      if (Array.isArray(min)) {
        for (const option of min) el.add(new Option(option, option))
        label.className = 'wide'
      } else if (min === undefined) {
        el.type = 'checkbox'
        el.setAttribute('role', 'switch')
        label.className = 'check'
      } else {
        el.type = 'number'
        el.min = min
        el.max = max
        el.step = key === 'gray' ? '1' : 'any'
      }
      label.append(common[key] || name, el)
      if (!common[key]) grid.append(label)
      else if (el.type === 'checkbox') $('switches').append(label)
      else $('writing').append(stepper(label, el, common[key]))
      el.oninput = () => {
        message('')
        change()
      }
    }
  }
  $('writing').append(inputs.margin.parentElement)
  function apply(d) {
    for (const radio of choices) radio.checked = radio.value === d.ruling
    for (const [key, el] of Object.entries(inputs)) {
      if (el.type === 'checkbox') el.checked = d[key]
      else el.value = d[key]
    }
  }
  function read() {
    return checkDesign({
      ruling: choices.find(radio => radio.checked).value,
      ...Object.fromEntries(
        Object.entries(inputs).map(([key, el]) => [
          key,
          el.type === 'checkbox' ? el.checked : el.type === 'number' ? el.valueAsNumber : el.value,
        ]),
      ),
    })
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
