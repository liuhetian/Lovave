export interface ZipItem {
  filename: string
  exportName?: string | null
}

export async function downloadZip(req: {
  projectName: string
  items: ZipItem[]
}): Promise<void> {
  const r = await fetch('/api/audio/download-zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  })
  if (!r.ok) {
    const text = await r.text().catch(() => '')
    throw new Error(text || `download-zip ${r.status}`)
  }
  const blob = await r.blob()
  const cd = r.headers.get('content-disposition') ?? ''
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i)
  const plain = cd.match(/filename="([^"]+)"/)
  const name = star
    ? decodeURIComponent(star[1])
    : plain
      ? plain[1]
      : `${req.projectName}-audios.zip`
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 500)
}
