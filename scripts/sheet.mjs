// dev helper: contact sheet of images on paper. node scripts/sheet.mjs out.png H file...
import sharp from 'sharp'
const [out, H, ...f] = process.argv.slice(2); let x = 10; const parts = []
for (const i of f) { const { data, info } = await sharp(i).resize({ height: +H }).png().toBuffer({ resolveWithObject: true }); parts.push({ input: data, left: x, top: 10 }); x += info.width + 10 }
await sharp({ create: { width: x, height: +H + 20, channels: 3, background: '#ece2cc' } }).composite(parts).png().toFile(out)
