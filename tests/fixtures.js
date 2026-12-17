import { readFileSync } from 'node:fs'
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate'

export const sample = [
  ['00240123', 'أحمد محمد علي إبراهيم', 'A', '3'],
  ['00240124', 'Sara Ahmed', 'A', '4'],
  ['00240125', 'مريم Ali حسن', 'B', '3'],
  ['00240126', 'Omar Hassan', 'A', '3'],
]
export const large = Array.from({ length: 200 }, (_, i) => [
  String(i + 1).padStart(8, '0'),
  `Student ${i + 1}`,
  i % 2 ? 'A' : 'B',
  String(i % 5),
])
const headers = ['ID', 'Student Name', 'Group', 'Section']
function worksheet(rows) {
  return strToU8(
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
      .map(
        (row, i) =>
          `<row r="${i + 1}">${row
            .map(
              (v, j) =>
                `<c r="${'ABCDEF'[j]}${i + 1}" ` +
                (typeof v === 'string'
                  ? `t="inlineStr"><is><t>${v.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</t></is></c>`
                  : v.raw + '</c>'),
            )
            .join('')}</row>`,
      )
      .join('')}</sheetData></worksheet>`,
  )
}
export function fixture(rows, two = false, extraHeaders = []) {
  const files = unzipSync(readFileSync('assets/Students.xlsx'))
  const update = (name, a, b) => {
    files[name] = strToU8(strFromU8(files[name]).replace(a, b))
  }
  files['xl/worksheets/sheet1.xml'] = worksheet([[...headers, ...extraHeaders], ...rows])
  update(
    'xl/styles.xml',
    '<numFmts count="0"/>',
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="00000000"/></numFmts>',
  )
  update(
    'xl/styles.xml',
    /<cellXfs count="(\d+)">/,
    (_, n) => `<cellXfs count="${+n + 1}"><xf numFmtId="164"/>`,
  )
  if (two) {
    update(
      'xl/workbook.xml',
      '</sheets>',
      '<sheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" name="جامعة" sheetId="2" r:id="extra"/></sheets>',
    )
    update(
      'xl/_rels/workbook.xml.rels',
      '</Relationships>',
      '<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml" Id="extra"/></Relationships>',
    )
    update(
      '[Content_Types].xml',
      '</Types>',
      '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    )
    files['xl/worksheets/sheet2.xml'] = worksheet([
      ['الاسم', 'رقم', ' group ', 'SECTION', 'Other'],
      [],
      ['Test', { raw: 's="0" t="n"><v>240123</v>' }, '0', '0', 'extra'],
    ])
  }
  return {
    name: 'fixture.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(zipSync(files)),
  }
}
