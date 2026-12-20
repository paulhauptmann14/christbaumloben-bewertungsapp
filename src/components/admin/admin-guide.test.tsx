// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AdminGuide } from './admin-guide'

it('walks through the evening in order', () => {
  render(<AdminGuide code="8GXBW5" />)
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  expect(headings).toEqual(['1. Vorbereiten', '2. Gäste einladen', '3. Loben', '4. Auflösen', 'Gut zu wissen'])
})

it('links to the tabs it talks about', () => {
  render(<AdminGuide code="8GXBW5" />)
  expect(screen.getByRole('link', { name: 'Allgemein' })).toHaveAttribute('href', '/runde/8GXBW5/admin/general')
  expect(screen.getByRole('link', { name: 'Bewertung' })).toHaveAttribute('href', '/runde/8GXBW5/admin/criteria')
  expect(screen.getByRole('link', { name: 'Bäume' })).toHaveAttribute('href', '/runde/8GXBW5/admin/trees')
  expect(screen.getByRole('link', { name: 'Teilen' })).toHaveAttribute('href', '/runde/8GXBW5/admin')
  expect(screen.getByRole('link', { name: 'Teilnehmer' })).toHaveAttribute('href', '/runde/8GXBW5/admin/participants')
})

it('names the numbers that matter', () => {
  render(<AdminGuide code="8GXBW5" />)
  const text = document.body.textContent ?? ''
  expect(text).toContain('+0,1')
  expect(text).toContain('mindestens 2 Bewertungen')
  expect(text).toContain('90 Tage')
  expect(text).toContain('bis zu 3 Fotos')
})
