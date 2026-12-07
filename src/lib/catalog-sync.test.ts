import { describe, it, expect } from 'vitest'
import { pickRemovedUploads, parseProductImages } from './product-images'
import { storagePathFromUploadUrl } from './storage-paths'

describe('pickRemovedUploads (синхронизация удаления файлов галереи)', () => {
  it('заменённые фото возвращаются к удалению', () => {
    const removed = pickRemovedUploads(
      ['/uploads/products/a.jpg', '/uploads/products/b.jpg'],
      ['/uploads/products/b.jpg', '/uploads/products/c.jpg']
    )
    expect(removed).toEqual(['/uploads/products/a.jpg'])
  })
  it('внешние URL (CDN/соцсети) не трогаем', () => {
    const removed = pickRemovedUploads(
      ['https://cdn.example.com/x.jpg', '/uploads/products/a.jpg'],
      []
    )
    expect(removed).toEqual(['/uploads/products/a.jpg'])
  })
  it('без изменений — пустой список', () => {
    const g = ['/uploads/products/a.jpg', '/uploads/products/b.jpg']
    expect(pickRemovedUploads(g, g)).toEqual([])
  })
  it('дубликаты и мусор не дублируются в результате', () => {
    const removed = pickRemovedUploads(
      ['/uploads/products/a.jpg', '/uploads/products/a.jpg ', ''],
      []
    )
    expect(removed).toEqual(['/uploads/products/a.jpg'])
  })
  it('главное фото сохраняется через parseProductImages', () => {
    const urls = parseProductImages({ imageUrl: '/uploads/products/main.jpg', imagesJson: JSON.stringify(['/uploads/products/other.jpg']) })
    expect(urls[0]).toBe('/uploads/products/main.jpg')
    expect(urls).toHaveLength(2)
  })
})

describe('storagePathFromUploadUrl (защита удаления от выхода за папку)', () => {
  it('валидный путь товара распознаётся', () => {
    expect(storagePathFromUploadUrl('/uploads/products/abc-123.jpg', 'products')).toBe('products/abc-123.jpg')
  })
  it('query и hash отбрасываются', () => {
    expect(storagePathFromUploadUrl('/uploads/products/a.jpg?v=2#x', 'products')).toBe('products/a.jpg')
  })
  it('чужая папка — null', () => {
    expect(storagePathFromUploadUrl('/uploads/orders/a.jpg', 'products')).toBeNull()
  })
  it('обход пути — null', () => {
    expect(storagePathFromUploadUrl('/uploads/products/../../.env', 'products')).toBeNull()
    expect(storagePathFromUploadUrl('/uploads/products/..%2f..%2f.env', 'products')).toBeNull()
    expect(storagePathFromUploadUrl('/uploads/products/sub/dir.jpg', 'products')).toBeNull()
  })
  it('внешний URL и не-файл — null', () => {
    expect(storagePathFromUploadUrl('https://cdn.example.com/a.jpg', 'products')).toBeNull()
    expect(storagePathFromUploadUrl('/uploads/products/.hidden', 'products')).toBeNull()
    expect(storagePathFromUploadUrl('', 'products')).toBeNull()
  })
  it('допустимое имя файла: латиница/цифры/дефис/точка/подчёркивание', () => {
    expect(storagePathFromUploadUrl('/uploads/products/PM-refix_2.webp', 'products')).toBe('products/PM-refix_2.webp')
  })
})
