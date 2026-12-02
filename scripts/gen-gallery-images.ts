// Генерация демо-галереи ракурсов торта (главное фото + до 6 ракурсов).
// Запуск: bun scripts/gen-gallery-images.ts [start] [count]
import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'

const OUT = 'public/products/gallery'
const IMAGES: { name: string; prompt: string }[] = [
  {
    name: 'cake_classic_cut',
    prompt:
      'Slice cut from a round honey layer cake medovik, thin honey cake layers with white sour cream filling visible in cross-section, on a white ceramic plate with fresh raspberries, soft studio food photography, creamy beige background, high quality, detailed',
  },
  {
    name: 'cake_classic_side',
    prompt:
      'Round honey layer cake medovik decorated with cream rosettes and fresh berries, three-quarter side view on rustic wooden table, soft natural light, professional food photography, high quality',
  },
  {
    name: 'cake_classic_top',
    prompt:
      'Top-down flat lay view of a round honey cake decorated with cream flowers, walnuts and berries, professional food photography, cream linen tablecloth background, high quality',
  },
  {
    name: 'cake_classic_box',
    prompt:
      'Round cream cake placed inside an elegant open kraft paper gift box with satin ribbon, delivery packaging, minimal beige background, professional product photography, high quality',
  },
  {
    name: 'cake_classic_texture',
    prompt:
      'Close-up macro shot of moist honey cake layers and sour cream filling texture, fork lifting a juicy piece, professional food photography, warm light, high quality',
  },
  {
    name: 'cake_classic_decor',
    prompt:
      'Extreme close-up of piped cream flower decorations and fresh raspberries on top of a honey cake surface, macro dessert photography, soft light, high quality, detailed',
  },
]

async function main() {
  const start = Number(process.argv[2] ?? 0)
  const count = Number(process.argv[3] ?? IMAGES.length)
  fs.mkdirSync(OUT, { recursive: true })
  const zai = await ZAI.create()

  for (const img of IMAGES.slice(start, start + count)) {
    const out = `${OUT}/${img.name}.png`
    if (fs.existsSync(out) && fs.statSync(out).size > 10000) {
      console.log(`skip (exists): ${out}`)
      continue
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await zai.images.generations.create({ prompt: img.prompt, size: '1024x1024' })
        const b64 = res.data[0]?.base64
        if (!b64) throw new Error('empty base64')
        fs.writeFileSync(out, Buffer.from(b64, 'base64'))
        console.log(`ok: ${out} (${fs.statSync(out).size} bytes)`)
        break
      } catch (e) {
        console.log(`attempt ${attempt} failed for ${img.name}: ${e instanceof Error ? e.message : e}`)
        if (attempt === 3) console.log(`FAILED: ${img.name}`)
        else await new Promise((r) => setTimeout(r, 2000 * attempt))
      }
    }
  }
  console.log('GALLERY_SCRIPT_DONE')
}

void main()
