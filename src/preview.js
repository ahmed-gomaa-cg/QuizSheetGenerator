import { layout } from './layout.js'
import { measure, preview } from './draw.js'
const $ = (id) => document.getElementById(id)
const sample = { name: 'Sara Ahmed', id: '00240124', group: 'A', section: '4' }
export function navigation(change) {
  let width = 0
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width && width !== entry.contentRect.width) {
      width = entry.contentRect.width
      change(true)
    }
  }).observe($('paper'))
  $('page').onchange = change
  $('back').onclick = () => {
    $('page').stepDown()
    change()
  }
  $('forward').onclick = () => {
    $('page').stepUp()
    change()
  }
  $('zoom').onchange = () => {
    const zoom = parseInt($('zoom').value)
    $('paper').style.width = zoom ? `${2.1 * zoom}mm` : ''
  }
  $('fit').onclick = () => {
    $('zoom').value = '0'
    $('zoom').onchange()
  }
}
export function show(design, quiz, roster) {
  const paper = $('paper'),
    student = roster.selected
  const page = Math.min(quiz.pages, Math.max(1, Math.floor(+$('page').value || 1)))
  $('page').max = quiz.pages
  $('page').value = page
  $('of').textContent = `of ${quiz.pages}`
  $('back').disabled = page === 1
  $('forward').disabled = page === quiz.pages
  const demo = !roster.loaded || !quiz.marks
  $('source').textContent = demo ? 'Sample data' : 'Roster data'
  $('source').classList.toggle('sample', demo)
  $('previewError').textContent = ''
  paper.hidden = true
  paper.width = 0
  paper.removeAttribute('aria-label')
  if (!student && roster.loaded) {
    $('previewError').textContent = roster.students.length
      ? 'No selected matches. Clear the search to preview.'
      : roster.problem
    return ''
  }
  if (!design) return ''
  try {
    const example = { ...sample, version: $('multiple').value === 'Yes' ? 'V1' : '' }
    const items = layout(
      design,
      { ...quiz, course: quiz.course || (student ? '' : 'Fluid Mechanics'), marks: quiz.marks || '20' },
      student || example,
      page,
      measure,
    )
    paper.hidden = false
    preview(paper, items)
    paper.setAttribute(
      'aria-label',
      items
        .filter((i) => i.kind === 'text')
        .map((i) => i.value)
        .join(' '),
    )
    return ''
  } catch (error) {
    paper.hidden = true
    return ($('previewError').textContent =
      (student ? `Row ${student.row}: ` : 'Sample: ') + error.message)
  }
}
