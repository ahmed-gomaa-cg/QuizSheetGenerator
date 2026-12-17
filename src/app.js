import { fonts } from './draw.js'
import { studentPanel } from './students.js'
import { designPanel } from './design.js'
import { navigation, show } from './preview.js'
import { generate } from './export.js'
import { download } from './download.js'
import workbook from '../assets/Students.xlsx'

const $ = (id) => document.getElementById(id)
let readStudents, readDesign, job
const steps = [...document.querySelectorAll('nav button')]
const titles = ['Set up your quiz', 'Students', 'Design your sheet', 'Review & export']
let current = 0
function go(index) {
  if (job || !readStudents) return
  current = index
  document.body.dataset.step = index + 1
  steps.forEach((step, i) => {
    $(step.getAttribute('aria-controls')).hidden = i !== index
    step.classList.toggle('past', i < index)
    if (i === index) step.setAttribute('aria-current', 'step')
    else step.removeAttribute('aria-current')
  })
  $('progress').textContent = `STEP 0${index + 1} / 04`
  $('heading').textContent = titles[index]
  $('previousStep').hidden = !index
  $('previousStep').textContent = index ? `‹  Back to ${steps[index - 1].lastChild.textContent}` : ''
  $('continue').hidden = index === 3
  $('continue').textContent = ['Next: Students →', 'Next: Sheet Design →', 'Review export →', ''][index]
  refresh()
  $('heading').focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
steps.forEach((step, i) => step.onclick = () => go(i))
$('previousStep').onclick = () => go(current - 1)
$('continue').onclick = () => go(current + 1)
$('fixCourse').onclick = () => {
  go(0)
  $('course').focus()
}
$('theme').onclick = () => {
  const dark = document.documentElement.classList.toggle('dark')
  $('theme').setAttribute('aria-pressed', String(dark))
}

function refresh(keepStatus = false) {
  if (!readStudents || job) return
  if (keepStatus !== true) $('status').textContent = ''
  const roster = readStudents(),
    count = roster.students.length
  const course = $('course').value.trim(),
    marks = $('marks').value.trim(),
    pages = $('pages').valueAsNumber
  const errors = {
    course: roster.needsCourse ? 'Map the Excel course column or enter one course for all rows.' : '',
    marks: Number.isFinite(+marks) && +marks > 0 ? '' : 'Enter a positive number.',
    pages: Number.isSafeInteger(pages) && pages > 0 ? '' : 'Enter a positive whole number.',
  }
  for (const [key, error] of Object.entries(errors)) {
    const visible = $(key).dataset.touched || count || $(key).validity.badInput
    $(key + 'Error').textContent = visible ? error : ''
    $(key).setAttribute('aria-invalid', String(!!(visible && error)))
  }
  const quiz = {
    course, college: $('college').value, exam: $('exam').value.trim(),
    marks: errors.marks ? '' : marks, pages: errors.pages ? 1 : pages,
  }
  let design,
    reason = ''
  try {
    design = readDesign()
  } catch (error) {
    reason = error.message
  }
  const issue = show(design, quiz, roster)
  const quizError = Object.values(errors).some(Boolean) ? 'Complete the quiz setup.' : ''
  const problem = reason || issue || quizError || roster.problem
  const quantity = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`
  const courses = new Set(roster.students.map(s => s.course).filter(Boolean))
  const title = courses.size > 1 ? quantity(courses.size, 'course') : [...courses][0] || course
  $('context').textContent = current === 0 ? 'Enter your quiz details and check the live A4 preview.' :
    [title, quiz.exam, quiz.marks && `${marks} marks`, !errors.pages && quantity(pages, 'page')].filter(Boolean).join('   ·   ')
  $('fixCourse').hidden = !roster.needsCourse
  $('courseHint').hidden = $('course').disabled
  $('titles').textContent = title || 'Not specified'
  $('format').textContent = design ? `A4 portrait · ${design.ruling}` : 'Check Sheet Design'
  $('versionReview').textContent = $('multiple').value === 'Yes' ? $('mode').selectedOptions[0].text : 'Off'
  $('person').textContent = roster.selected ? `${roster.selected.name} · ${roster.selected.id}` : 'None'
  $('designError').textContent = reason
  $('selection').textContent = `${quantity(count, 'student')} selected` + (errors.pages ? '' : `  ·  ${quantity(count * pages, 'page')}`)
  $('summary').textContent = errors.pages
    ? quantity(count, 'student')
    : `${quantity(count, 'student')} × ${quantity(pages, 'page')} · ${quantity(count, 'PDF')} · ${quantity(count * pages, 'page')} total`
  $('blocker').textContent = problem
  $('batch').disabled = !!problem
  $('single').disabled = !!problem || !roster.selected
  return { quiz, design, roster, problem }
}
async function run(batch) {
  if (job) return
  const { quiz, design, roster, problem } = refresh()
  if (problem || (!batch && !roster.selected)) return
  const students = batch ? roster.students : [roster.selected]
  const snapshot = structuredClone({ quiz, design, students })
  job = new AbortController()
  for (const button of [...steps, $('previousStep')]) button.disabled = true
  $('workspace').disabled = true
  $('downloads').hidden = true
  $('busy').hidden = false
  const bar = document.querySelector('progress')
  $('cancel').focus({ preventScroll: true })
  try {
    await generate(snapshot, batch, job.signal, (stage, i, n) => {
      bar.max = n
      bar.value = i
      $('status').textContent = `${stage} · ${i} / ${n}`
    })
    $('status').textContent = batch
      ? `ZIP ready · ${students.length} PDFs. Download started.`
      : 'Student PDF download started.'
  } catch (error) {
    $('status').textContent = job.signal.aborted
      ? 'Cancelled. No files downloaded.'
      : `Export stopped. ${error.message}`
  } finally {
    job = null
    for (const button of [...steps, $('previousStep')]) button.disabled = false
    $('workspace').disabled = false
    $('downloads').hidden = false
    $('busy').hidden = true
    refresh(true)
    $(batch ? 'batch' : 'single').focus({ preventScroll: true })
  }
}
new ResizeObserver(() =>
  document.documentElement.style.setProperty(
    '--dock',
    `${document.querySelector('footer').offsetHeight}px`,
  ),
).observe(document.querySelector('footer'))
fonts()
  .then(() => {
    readDesign = designPanel(refresh)
    readStudents = studentPanel(refresh)
    navigation(refresh)
    for (const input of $('quiz').querySelectorAll('input, select')) {
      input.oninput = input.onblur = () => {
        input.dataset.touched = 'yes'
        refresh()
      }
    }
    $('batch').onclick = () => run(true)
    $('single').onclick = () => run(false)
    $('workbookLink').onclick = () =>
      download(
        workbook,
        'Students.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      )
    $('cancel').onclick = () => job?.abort()
    refresh()
    $('workspace').disabled = false
    $('continue').disabled = false
  })
  .catch(() => {
    $('status').textContent =
      'Startup failed. Extract the full ZIP and open index.html in Chrome or Edge.'
  })
