import { chromium } from 'playwright-core'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir, release, cpus, totalmem } from 'node:os'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { sample, large, fixture } from './fixtures.js'
import { inspect, checkZip } from './inspect.js'

const dir = mkdtempSync(join(tmpdir(), 'اختبار Quiz Sheets '))
console.log('Temporary output:', dir)
const files = unzipSync(readFileSync('Quiz-Sheet-Generator.zip'))
assert.deepEqual(
  Object.keys(files).sort(),
  ['Guide.txt', 'LICENSES.txt', 'Students.xlsx', 'MultiCourse.xlsx', 'app.js', 'index.html', 'style.css'].sort(),
)
for (const [name, bytes] of Object.entries(files)) writeFileSync(join(dir, name), bytes)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
console.log(
  'Chrome',
  browser.version(),
  'OS',
  process.platform,
  release(),
  cpus()[0].model,
  Math.round(totalmem() / 2 ** 30),
  'GiB',
  process.version,
)
const page = await browser.newPage({
  offline: true,
  viewport: { width: 1440, height: 960 },
  acceptDownloads: true,
})
const errors = [],
  requests = [],
  downloads = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e)
})
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text())
    console.error(m.text())
  }
})
page.on('request', (r) => {
  if (!/^(file|blob|data):/.test(r.url())) requests.push(r.url())
})
page.on('requestfailed', (r) => errors.push(r.url()))
page.on('download', (d) => downloads.push(d.suggestedFilename()))
page.setDefaultTimeout(7500)
const el = (id) => page.locator('#' + id)
async function step(panel) {
  if (await el(panel).isHidden()) await page.locator(`nav button[aria-controls="${panel}"]`).click()
  assert.ok(await el(panel).isVisible())
}
async function reveal(control) {
  const panel = await control.evaluate(node => node.closest('.settings > [id]')?.id)
  if (panel) await step(panel)
  const closed = control.locator('xpath=ancestor::details[not(@open)]')
  while (await closed.count()) await closed.first().locator(':scope > summary').click()
  return control
}
const click = async id => (await reveal(el(id))).click(),
  fill = async (id, v) => (await reveal(el(id))).fill(v),
  choose = async (id, v) => (await reveal(el(id))).selectOption(v)
const block = async () => assert.ok(await el('batch').isDisabled(), 'Expected blocked batch')
const ready = async () => assert.ok(await el('batch').isEnabled(), await el('blocker').innerText())
const paper = () => el('paper').getAttribute('aria-label')
const versions = page.locator('#assignments input')
async function assign(list) {
  await step('setup')
  assert.equal(await versions.count(), list.length)
  for (const [i, v] of list.entries()) await versions.nth(i).fill(v)
}
async function upload(file = 'Sample.xlsx') {
  await step('students')
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('upload')])
  await picker.setFiles(file)
  await page.waitForFunction(
    () =>
      !document.querySelector('#workbook').hidden ||
      document.querySelector('#importStatus').textContent.startsWith('Cannot'),
  )
}
async function uploadLegacy(file) {
  await upload(file)
  await fill('course', 'Fluid Mechanics')
  await step('students')
}
async function download(id, name) {
  if (id === 'batch') await ready()
  const start = performance.now()
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click(id)])
  assert.equal(d.suggestedFilename(), name)
  const path = join(dir, name)
  await d.saveAs(path)
  return { bytes: readFileSync(path), seconds: ((performance.now() - start) / 1000).toFixed(2) }
}
try {
  await page.goto(pathToFileURL(join(dir, 'index.html')).href)
  await page.waitForFunction(() => !document.querySelector('#workspace').disabled)
  assert.deepEqual(await page.evaluate(() => [...document.fonts].map((f) => f.status)), [
    'loaded',
    'loaded',
    'loaded',
  ])
  await page.screenshot({ path: join(dir, 'desktop.png') })
  assert.match(await paper(), /Page 1 of 1/)
  await block()
  assert.deepEqual(
    (await download('workbookLink', 'Students.xlsx')).bytes,
    Buffer.from(files['Students.xlsx']),
  )
  console.log('PASS offline startup, 3 font faces, sample preview, template download')
  const credit = page.locator('footer .credit')
  assert.ok(await credit.isVisible())
  assert.equal(await credit.innerText(), 'Developed By Eng. Ahmed Gomaa')
  await upload(join(dir, 'Students.xlsx'))
  assert.deepEqual(await page.locator('#mapping select').evaluateAll((nodes) =>
    nodes.map((node) => node.selectedOptions[0].textContent)), [
    'A · ID', 'B · Student Name', 'C · Group', 'D · Section', 'E · College', 'F · Course Name',
  ])
  await block()
  await fill('marks', '20')
  await fill('pages', '3')
  await fill('exam', 'Midterm')
  await el('continue').press('Enter')
  assert.ok(await el('students').isVisible())
  const dataTransfer = await page.evaluateHandle(bytes => {
    const data = new DataTransfer()
    data.items.add(new File([Uint8Array.from(bytes)], 'MultiCourse.xlsx'))
    return data
  }, [...files['MultiCourse.xlsx']])
  await el('drop').dispatchEvent('dragover', { dataTransfer })
  assert.ok(await el('drop').evaluate(node => node.classList.contains('dragging')))
  await el('drop').dispatchEvent('drop', { dataTransfer })
  await dataTransfer.dispose()
  await page.locator('#rows tr').nth(5).waitFor()
  await ready()
  assert.match(await paper(), /IT Data Structures Midterm/)
  const capture = async name => {
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished)))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
    await page.screenshot({ path: join(dir, name + '.png') })
  }
  await page.setViewportSize({ width: 1360, height: 900 })
  await click('previousStep')
  assert.equal(await el('exam').inputValue(), 'Midterm')
  await capture('1-setup')
  await click('continue')
  await capture('2-students')
  const light = await page.locator('body').evaluate(node => getComputedStyle(node).color)
  await click('theme')
  assert.equal(await el('theme').getAttribute('aria-pressed'), 'true')
  await capture('2-students-dark')
  assert.notEqual(await page.locator('body').evaluate(node => getComputedStyle(node).color), light)
  await click('allFiltered')
  await block()
  await click('allFiltered')
  await click('include-2')
  await fill('search', 'Noah')
  await click('continue')
  assert.ok(await el('sheetDesign').isVisible())
  await page.getByLabel('Blank', { exact: true }).check()
  await click('previousStep')
  assert.equal(await el('search').inputValue(), 'Noah')
  await fill('search', '')
  assert.ok(!await el('include-2').isChecked())
  await click('include-2')
  await page.locator('#rows button').first().click()
  await click('theme')
  await click('continue')
  assert.ok(await page.getByLabel('Blank', { exact: true }).isChecked())
  await page.getByLabel('Lined', { exact: true }).check()
  await page.getByRole('button', { name: 'Increase Line spacing (mm)' }).click()
  assert.equal(await el('design-spacing').inputValue(), '9')
  await page.getByRole('button', { name: 'Decrease Line spacing (mm)' }).click()
  assert.equal(await el('design-spacing').inputValue(), '8')
  await capture('3-design')
  await page.setViewportSize({ width: 1280, height: 720 })
  await capture('laptop-design')
  await step('students')
  await capture('laptop-students')
  await click('continue')
  await page.setViewportSize({ width: 1360, height: 900 })
  await click('continue')
  assert.ok(await el('review').isVisible())
  await capture('4-export')
  console.log('PASS keyboard, drop, theme, selection, back navigation, ruling and four populated steps')
  const mixed = unzipSync((await download('batch', 'Multiple Courses.zip')).bytes)
  assert.equal(Object.keys(mixed).length, 6)
  for (const [suffix, college, course] of [['', 'IT', 'Data Structures'], [' (2)', 'BA', 'Business Analytics']]) {
    const bytes = mixed[`Maya Reed - 000101${suffix}.pdf`]
    writeFileSync(join(dir, `Demo-${college}.pdf`), bytes)
    const pages = await inspect(bytes, 3)
    assert.deepEqual(pages[0].labels.slice(0, 4), ['20', college, course, 'Midterm'])
    assert.match(pages[0].raw, /18 12 m 18 12 l/)
    for (const p of pages.slice(1)) {
      assert.doesNotMatch(p.labels.join(' '), /IT|BA|Midterm|Data Structures|Business Analytics/)
      assert.doesNotMatch(p.raw, /18 12 m 18 12 l/)
    }
    for (const p of pages) assert.doesNotMatch(p.labels.join(' '), /Developed|Gomaa/)
  }
  await choose('filterCollege', 'BA')
  assert.match(await paper(), /BA Business Analytics Midterm/)
  const ba = await inspect((await download('single', 'Maya Reed - 000101.pdf')).bytes, 3)
  assert.equal(ba[0].labels.join(' '), await paper())
  await click('forward')
  assert.equal(ba[1].labels.join(' '), await paper())
  await click('back')
  await choose('filterCourse', 'Data Structures')
  await block()
  assert.ok(await el('paper').isHidden())
  await choose('filterCollege', 'IT')
  await choose('multiple', 'Yes')
  await versions.first().fill('V1')
  await block()
  await choose('filterGroup', 'A')
  await choose('filterSection', '1')
  await ready()
  assert.match(await el('summary').innerText(), /2 PDFs · 6 pages/)
  await click('clearSelection')
  await block()
  assert.ok(await el('single').isDisabled())
  await click('selectAll')
  await fill('search', 'Noah')
  const subset = unzipSync((await download('batch', 'Data Structures.zip')).bytes)
  assert.deepEqual(Object.keys(subset), ['Maya Reed - 000101.pdf', 'Noah Lake - 000102.pdf'])
  for (const [file, bytes] of Object.entries(subset)) {
    const [first] = await inspect(bytes, 3)
    assert.ok(first.labels.includes(file.split(' - ')[0]))
    assert.match(first.labels.join(' '), /IT Data Structures Midterm.*Group: A Section: 1 Version: V1/)
  }
  await fill('search', '')
  await click('include-2')
  assert.match(await paper(), /Noah Lake/)
  assert.deepEqual(Object.keys(unzipSync((await download('batch', 'Data Structures.zip')).bytes)), ['Noah Lake - 000102.pdf'])
  await choose('multiple', 'No')
  const courseMap = page.locator('#mapping select[name=course]')
  const fullID = '0001234567890123456'
  const student = [fullID, ...sample[0].slice(1)]
  for (const header of ['Subject', 'اسم المقرر الدراسي']) {
    await upload(fixture([[...student, 'Math'], [...student, 'الفيزياء']], false, [header]))
    await ready()
    assert.equal(await courseMap.inputValue(), 'E')
    assert.ok((await el('courseSource').innerText()).includes(`Excel: E · ${header}`))
    assert.ok(await el('course').isDisabled())
    assert.equal(await el('course').inputValue(), '')
    const files = unzipSync((await download('batch', 'Multiple Courses.zip')).bytes)
    assert.equal(Object.keys(files).length, 2)
    for (const [suffix, title] of [['', 'Math'], [' (2)', 'الفيزياء']]) {
      const pages = await inspect(files[`${student[1]} - ${fullID}${suffix}.pdf`], 3)
      assert.deepEqual(pages[0].labels.slice(0, 3), ['20', title, 'Midterm'])
      for (const p of pages) assert.ok(p.labels.includes(fullID) && p.labels.includes('أحمد محمد علي'))
    }
    await choose('filterCourse', 'الفيزياء')
    assert.match(await paper(), /الفيزياء Midterm/)
    const filtered = unzipSync((await download('batch', 'الفيزياء.zip')).bytes)
    assert.equal(Object.keys(filtered).length, 1)
    assert.equal((await inspect(Object.values(filtered)[0], 3))[0].labels.join(' '), await paper())
  }
  console.log('PASS English and Arabic Excel headers, repeated full ID, PDF titles and filtered ZIP')
  await upload(fixture([[...sample[0], 'it', 'Math'], [...sample[0], '', '']], false, ['College', 'Course']))
  assert.equal(await el('filterCollege').inputValue(), '')
  assert.match(await el('counts').innerText(), /2 selected/)
  await block()
  assert.match(await el('rowsError').innerText(), /Row 3, F.*course.*F3/)
  assert.equal(await el('courseError').innerText(), '')
  await (await reveal(courseMap)).selectOption('')
  await block()
  assert.doesNotMatch(await el('rowsError').innerText(), /Duplicate/)
  await fill('course', 'Math')
  await block()
  assert.match(await el('rowsError').innerText(), /Rows 2, 3.*Duplicate ID.*Math/)
  await (await reveal(courseMap)).selectOption('F')
  await block()
  assert.equal(await el('course').inputValue(), '')
  assert.doesNotMatch(await el('rowsError').innerText(), /Duplicate/)
  await upload(fixture([[...sample[0], 'Math'], [...sample[0], ' math ']], false, ['المادة']))
  await block()
  assert.match(await el('rowsError').innerText(), /Rows 2, 3.*Duplicate ID.*Math/)
  await upload(fixture([[...sample[0], 'Math'], [...sample[0], 'Physics']], false, ['Other']))
  await block()
  await (await reveal(courseMap)).selectOption('E')
  await choose('college', 'BA')
  await ready()
  await click('next')
  assert.match(await paper(), /BA Physics Midterm/)
  await click('clear')
  await choose('college', '')
  assert.ok(await el('course').isEnabled())
  assert.match(await el('courseSource').innerText(), /manual/)
  await fill('exam', '')
  console.log('PASS footer, six headers, mixed courses, collisions, circle, exam, filters, scoped versions, ZIP content, defaults, duplicates and reset')
  await choose('multiple', 'Yes')
  assert.match(await paper(), /Version: V1/)
  await block()
  await choose('multiple', 'No')
  await upload()
  assert.equal(await page.locator('#rows tr').count(), 4)
  await click('fixCourse')
  assert.ok(await el('course').evaluate(node => node === document.activeElement))
  await fill('course', 'Fluid Mechanics')
  await fill('marks', '-5')
  await block()
  await fill('marks', '20.5')
  await fill('pages', '1.5')
  await block()
  await fill('pages', '1')
  await ready()
  assert.match(await paper(), /20\.5/)
  await fill('marks', '20')
  const one = await download('single', `${sample[0][1]} - ${sample[0][0]}.pdf`)
  const [first] = await inspect(one.bytes, 1)
  assert.equal(first.labels.join(' '), await paper())
  assert.ok(first.labels.includes('Page 1 of 1'))
  await fill('pages', '3')
  const arabic = await inspect((await download('single', 'أحمد محمد علي إبراهيم - 00240123.pdf')).bytes, 3)
  for (const { labels } of arabic) {
    assert.equal(labels[labels.indexOf('Student Name:') + 1], 'أحمد محمد علي')
  }
  assert.equal(await paper(), arabic[0].labels.join(' '))
  await click('forward')
  assert.equal(await paper(), arabic[1].labels.join(' '))
  assert.match(await paper(), /Page 2 of 3/)
  await click('back')
  await click('next')
  assert.match(await paper(), /Sara Ahmed/)
  await click('prev')
  await fill('search', 'إبراهيم')
  assert.match(await el('rows').innerText(), /أحمد محمد علي إبراهيم/)
  await fill('search', '00240125')
  assert.match(await paper(), /مريم Ali حسن/)
  const zip = 'Fluid Mechanics.zip'
  await checkZip((await download('batch', zip)).bytes, sample, 3)
  console.log(
    'PASS quiz validation, 1-page PDF, student/page navigation, filtered search exports 4 × 3 A4, versions off',
  )
  await fill('search', '')
  await choose('multiple', 'Yes')
  await block()
  await assign(['V1', 'V2'])
  await checkZip((await download('batch', zip)).bytes, sample, 3, ['V1', 'V1', 'V2', 'V1'])
  await choose('mode', 'section')
  await block()
  await assign(['V1', 'V2', 'V3'])
  const example = await download('batch', zip)
  const sampleFiles = await checkZip(example.bytes, sample, 3, ['V1', 'V2', 'V3', 'V1'])
  writeFileSync(join(dir, 'Example.zip'), example.bytes)
  writeFileSync(join(dir, 'Arabic.pdf'), sampleFiles[`${sample[0][1]} - ${sample[0][0]}.pdf`])
  writeFileSync(join(dir, 'Mixed.pdf'), sampleFiles[`${sample[2][1]} - ${sample[2][0]}.pdf`])
  await uploadLegacy()
  await block()
  assert.equal(await versions.first().inputValue(), '')
  await assign(['1', 'Model B', 'V3'])
  await click('next')
  assert.match(await paper(), /Version: Model B/)
  await choose('multiple', 'No')
  assert.doesNotMatch(await paper(), /Version|Model B/)
  console.log(
    'PASS group 3:1, section 2:1:1, reassignment, stale version removal; example',
    example.bytes.length,
    'bytes',
  )
  await uploadLegacy(
    fixture([
      sample[0],
      [],
      [sample[0][0], '', 'A', '3'],
      [{ raw: 't="n"><v>1234567890123456</v>' }, 'Long', 'B', '3'],
      ['01', { raw: 't="str"><f>1+1</f><v>2</v>' }, 'B', '3'],
    ]),
  )
  await block()
  assert.match(
    await el('rowsError').innerText(),
    /Row 4, B[\s\S]*imprecise[\s\S]*Formula[\s\S]*Rows 2, 4/,
  )
  await upload('assets/Students.xlsx')
  await block()
  assert.match(await el('rowsError').innerText(), /No student rows/)
  await uploadLegacy(fixture(sample, true))
  await ready()
  await choose('sheet', { label: 'جامعة' })
  await block()
  assert.equal(await el('course').inputValue(), '')
  await fill('course', 'Fluid Mechanics')
  await (await reveal(page.locator('select[name=name]'))).selectOption('A')
  await page.locator('select[name=id]').selectOption('B')
  await ready()
  assert.match(await paper(), /00240123/)
  assert.match(await el('rows').innerText(), /^3/)
  await download('single', 'Test - 00240123.pdf')
  await upload({ ...fixture([]), buffer: Buffer.from('corrupt') })
  await block()
  assert.equal(await page.locator('#rows tr').count(), 0)
  assert.match(await el('importStatus').innerText(), /Cannot/)
  const long = 'عبد الرحمن محمد أحمد علي إبراهيم حسن مصطفى'
  const names = [
    ['0001', long, 'A', '0'],
    ['0002', long, 'B', '0'],
    ['0003', 'مريم Ali حسن', 'A', '3'],
  ]
  await uploadLegacy(fixture(names))
  await checkZip((await download('batch', zip)).bytes, names, 3)
  await upload(fixture([['1', '<img src=x onerror=alert()>', 'A', '3']]))
  assert.equal(await page.locator('#rows img').count(), 0)
  await uploadLegacy(fixture([sample[0], ['1', 'W'.repeat(300), 'A', '3']]))
  const before = downloads.length
  await click('batch')
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Row 3'))
  assert.equal(downloads.length, before)
  console.log(
    'PASS invalid, empty, corrupt, formulas, precision, manual Arabic mapping, zero format, long/mixed and duplicate names, safe text, overflow preflight',
  )
  await uploadLegacy()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fill('search', '00240125')
  assert.match(await paper(), /مريم Ali حسن/)
  await fill('search', '')
  await page.locator('#rows button').first().click()
  await capture('mobile-students')
  await page.screenshot({ path: join(dir, 'mobile.png'), fullPage: true })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  for (const panel of ['sheetDesign', 'review', 'setup']) {
    await step(panel)
    await capture('mobile-' + panel)
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  }
  await page.setViewportSize({ width: 320, height: 640 })
  for (const panel of ['setup', 'students', 'sheetDesign', 'review']) {
    await step(panel)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), panel)
  }
  await page.setViewportSize({ width: 1440, height: 960 })
  await fill('design-diameter', '35')
  await block()
  await fill('design-main', '42')
  await fill('design-margin', '9')
  await fill('design-spacing', '10')
  await ready()
  await click('save')
  await click('reset')
  assert.equal(await el('design-main').inputValue(), '30')
  await click('load')
  assert.equal(await el('design-main').inputValue(), '42')
  const json = await download('exportDesign', 'Quiz Design.json')
  assert.doesNotMatch(json.bytes.toString(), /00240123|أحمد|Fluid Mechanics|V1/)
  await click('reset')
  await el('json').setInputFiles(join(dir, 'Quiz Design.json'))
  await page.waitForFunction(() => document.querySelector('#design-main').value === '42')
  for (const [key, value] of [
    ['margin', '9'],
    ['diameter', '35'],
    ['spacing', '10'],
  ])
    assert.equal(await el('design-' + key).inputValue(), value)
  const singleName = `${sample[0][1]} - ${sample[0][0]}.pdf`
  const custom = await inspect((await download('single', singleName)).bytes, 3)
  assert.equal(custom[0].labels.join(' '), await paper())
  assert.match(custom[0].raw, / w 14 64 m 196 64 l S/)
  await click('reset')
  await page.getByLabel('Blank', { exact: true }).check()
  await click('design-grade')
  await click('design-frame')
  await click('design-course')
  const blank = await inspect((await download('single', singleName)).bytes, 3)
  for (const p of blank) {
    assert.equal(p.rules.length, 0)
    assert.equal(p.raw.match(/ c h S/g).length, 1)
    assert.ok(!p.labels.includes('Fluid Mechanics') && !p.labels.includes('20'))
  }
  await click('reset')
  for (const position of ['Inside Header', 'Bottom Center', 'Bottom Left', 'Bottom Right', 'Hidden']) {
    await choose('design-position', position)
    const pages = await inspect((await download('single', singleName)).bytes, 3)
    for (const p of pages) {
      assert.equal(p.labels.filter((t) => t.startsWith('Page ')).length, position === 'Hidden' ? 0 : 1)
      if (position.startsWith('Bottom')) {
        assert.ok(+p.rules.at(-1).split(' ')[5] <= 278)
        const last = p.raw
          .split('\n')
          .filter((l) => l.includes('ActualText'))
          .at(-1)
          .split(' cm')[0]
          .split(' ')
        assert.ok(+last.at(-1) > 282)
        const center = +last.at(-2) + Number(last.at(-6)) / 2
        assert.ok(
          position.endsWith('Center')
            ? Math.abs(center - 105) < 0.01
            : position.endsWith('Left')
              ? center < 40
              : center > 170,
        )
      }
    }
  }
  console.log(
    'PASS mobile width, design persistence, JSON privacy, custom output and five numbering positions',
  )
  await click('reset')
  await click('clear')
  await block()
  assert.doesNotMatch(await paper(), /00240123/)
  await uploadLegacy(fixture(large))
  await ready()
  assert.equal(await page.locator('#rows .avatar').count(), 200)
  await page.locator('#rows button').last().click()
  assert.ok((await paper()).includes(large.at(-1)[0]))
  await page.locator('#rows button').first().click()
  assert.match(await el('summary').innerText(), /600 pages/)
  const n = downloads.length
  await click('batch')
  await page.waitForFunction(
    () => /Generating · [1-9]/.test(document.querySelector('#status').textContent),
    null,
    { timeout: 60000 },
  )
  await click('cancel')
  await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Cancelled'))
  assert.equal(downloads.length, n)
  await ready()
  const result = await download('batch', zip)
  await checkZip(result.bytes, large, 3)
  assert.equal(downloads.length, n + 1)
  console.log(
    `PASS cancel during generation, retry 200 PDFs × 3 A4, all names/IDs/rules checked: ${result.seconds} s, ${result.bytes.length} bytes`,
  )
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log('PASS no non-local requests or browser errors')
} catch (error) {
  console.error(
    await page
      .locator('body')
      .innerText({ timeout: 2000 })
      .then((s) => s.slice(-1000)),
  )
  throw error
} finally {
  await browser.close()
}
