/** Lê o arquivo detectando a codificação (bancos brasileiros costumam usar Windows-1252). */
export async function readText(file: File) {
  const buf = await file.arrayBuffer()
  const head = new TextDecoder('ascii').decode(buf.slice(0, 600))
  if (/CHARSET:\s*1252|encoding="?windows-1252|ISO-8859-1/i.test(head)) {
    return new TextDecoder('windows-1252').decode(buf)
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}
