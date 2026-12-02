// Разовый скрипт: проставляет галереи (главное фото + ракурсы) демо-товарам
// в текущей базе. Запуск: bun scripts/update-product-galleries.ts
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

const GALLERY_DIR = '/products/gallery'
const GALLERIES: Record<string, string[]> = {
  'Медовик «Классический»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_side.png`,
    `${GALLERY_DIR}/cake_classic_top.png`,
    `${GALLERY_DIR}/cake_classic_box.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
  ],
  'Свадебный торт «Ярусный»': [
    `${GALLERY_DIR}/cake_classic_side.png`,
    `${GALLERY_DIR}/cake_classic_top.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
    `${GALLERY_DIR}/cake_classic_box.png`,
  ],
  'Детский торт «Зоопарк»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_side.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
  ],
  'Бенто-торт «Мини-повод»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_box.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
  ],
  'Шоколадный торт «Трюфель»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
    `${GALLERY_DIR}/cake_classic_side.png`,
  ],
  'Торт без сахара «Лёгкий»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
  ],
}

async function main() {
  let updated = 0
  for (const [title, extras] of Object.entries(GALLERIES)) {
    const product = await db.product.findFirst({ where: { title } })
    if (!product) {
      console.log(`— не найден: ${title}`)
      continue
    }
    const urls = [product.imageUrl ?? '', ...extras].filter(Boolean)
    await db.product.update({
      where: { id: product.id },
      data: { imageUrl: urls[0], imagesJson: JSON.stringify(urls.slice(0, 7)) },
    })
    updated++
    console.log(`✓ ${title}: ${urls.length} фото`)
  }
  console.log(`Готово, обновлено товаров: ${updated}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
