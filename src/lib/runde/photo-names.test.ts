import { expect, it } from 'vitest'
import { photoFilename, photosZipFilename } from './photo-names'

it('names photos by tree number, owner and order, so they sort like the evening', () => {
  expect(photoFilename({ position: 3, name: 'Familie Müller' }, 2)).toBe('03-familie-mueller-2.jpg')
  expect(photoFilename({ position: 12, name: '🎄' }, 1)).toBe('12-baum-1.jpg')
  expect(photoFilename({ position: 1, name: null }, 1)).toBe('01-baum-1.jpg')
  expect(photosZipFilename('Bei Paul')).toBe('bei-paul-fotos.zip')
})
