import { fonts } from './draw.js'
import { studentPanel } from './students.js'
import { designPanel } from './design.js'
import { navigation, show } from './preview.js'
import { generate } from './export.js'
import { download } from './download.js'
import workbook from '../assets/Students.xlsx'

const $ = (id) => document.getElementById(id)
let readStudents, readDesign, job
function refresh(keepStatus = false) {
  if (!readStudents || job) return
  if (keepStatus !== true) $('status').textContent = ''
  const roster = readStudents(),
    count = roster.students.length
  const course = $('course').value.trim(),
    marks = $('marks').value.trim(),
    pages = $('pages').valueAsNumber
  const errors = {
    course: roster.needsCourse ? 'Enter a default course for rows without one.' : '',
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
  })
  .catch(() => {
    $('blocker').textContent =
      'Startup failed. Extract the full ZIP and open index.html in Chrome or Edge.'
  })
