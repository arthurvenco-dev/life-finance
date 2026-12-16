// Gera as versões WebP da imagem do buraco negro e os ícones do PWA.
// Uso: node scripts/gerar-imagens.mjs image.png public
import sharp from 'sharp'
const [src, out] = process.argv.slice(2)
const m = await sharp(src).metadata()
console.log(m.width, m.height)
await sharp(src).webp({ quality: 82 }).toFile(out + '/media/buraco-negro.webp')
// ícones do PWA: recorte quadrado centrado no buraco negro
const cx = Math.round(m.width * 0.582), cy = Math.round(m.height * 0.499), s = Math.round(m.height * 0.7)
const crop = { left: cx - s / 2 | 0, top: cy - s / 2 | 0, width: s, height: s }
for (const n of [192, 512]) await sharp(src).extract(crop).resize(n, n).png({ palette: true, quality: 90, compressionLevel: 9 }).toFile(`${out}/icons/icon-${n}.png`)
await sharp(src).extract(crop).resize(180, 180).png({ palette: true, quality: 90, compressionLevel: 9 }).toFile(`${out}/icons/apple-touch-icon.png`)
