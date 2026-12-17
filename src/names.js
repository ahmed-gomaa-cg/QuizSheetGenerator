function safe(value) {
  const cleaned =
    value
      .normalize('NFC')
      .replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '_')
      .trim()
      .replace(/[. ]+$/, '') || '_'
  return /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$) *(?:\.|$)/i.test(cleaned)
    ? '_' + cleaned
    : cleaned
}
const bytes = (s) => new TextEncoder().encode(s).length
function shorten(name, tail) {
  const max = 240 - bytes(tail)
  let head = '',
    size = 0
  for (const char of name) {
    size += bytes(char)
    if (size > max || head.length + char.length + tail.length > 180) break
    head += char
  }
  if (!head) throw Error('ID too long for a safe filename. Check the source ID.')
  return safe(head) + tail
}
export const archiveName = (course) => shorten(safe(course), '.zip')
export function pdfName(student, used) {
  let count = 1,
    file
  do {
    const suffix = count === 1 ? '' : ` (${count})`
    file = shorten(safe(student.name), ` - ${safe(student.id)}${suffix}.pdf`)
    count++
  } while (used.has(file.toUpperCase()))
  used.add(file.toUpperCase())
  return file
}
