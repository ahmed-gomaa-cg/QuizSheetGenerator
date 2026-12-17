import { zipSync } from 'fflate'
import { pdfName, archiveName } from './names.js'
import { layout } from './layout.js'
import { measure } from './draw.js'
import { pdf } from './pdf.js'
import { download } from './download.js'

export async function generate({ quiz, design, students }, batch, signal, progress) {
  const files = Object.create(null),
    used = new Set(),
    names = []
  const total = students.length
  if (!total || total > 65535) throw Error('Use a roster with 1–65,535 students.')
  if (students.some((s) => !s.course)) throw Error('Every selected row needs a course.')
  const courses = new Set(students.map((s) => s.course))
  const archive = archiveName(courses.size === 1 ? [...courses][0] : 'Multiple Courses')
  let last = 0,
    size = 0,
    current = null
  async function pause(stage, i, force = false) {
    if (force || performance.now() - last > 35) {
      progress(stage, i, total)
      await new Promise((resolve) => setTimeout(resolve, 0))
      last = performance.now()
    }
    signal.throwIfAborted()
  }
  try {
    for (const [index, s] of students.entries()) {
      current = s
      names.push(pdfName(s, used))
      for (let page = 1; page <= quiz.pages; page++) {
        layout(design, quiz, s, page, measure)
        await pause('Checking', index)
      }
    }
    await pause('Generating', 0, true)
    for (const [index, s] of students.entries()) {
      current = s
      const pages = []
      for (let page = 1; page <= quiz.pages; page++) {
        pages.push(layout(design, quiz, s, page, measure))
        await pause('Generating', index)
      }
      const bytes = pdf(pages)
      size += bytes.length
      if (size > 512 * 1024 * 1024)
        throw Error('Archive too large. Split the workbook into smaller rosters.')
      files[names[index]] = bytes
      await pause('Generating', index + 1)
    }
    current = null
    if (Object.keys(files).length !== total) throw Error('File count mismatch. No archive downloaded.')
    await pause('Finishing', total, true)
    if (batch) download(zipSync(files, { level: 0 }), archive, 'application/zip')
    else download(files[names[0]], names[0], 'application/pdf')
  } catch (error) {
    if (signal.aborted || !current) throw error
    throw Error(`Row ${current.row}: ${error.message}`)
  }
}
