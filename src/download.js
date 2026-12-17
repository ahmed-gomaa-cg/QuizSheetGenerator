export function download(data, name, type) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([data], { type }))
  try {
    a.href = url
    a.download = name
    a.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
}
