// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PaletteToggle } from './palette-toggle'

beforeEach(() => {
  delete document.documentElement.dataset.theme
  document.documentElement.dataset.palette = 'red'
  document.cookie = 'cb_palette=; path=/; max-age=0'
  document.head.innerHTML = ''
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

it('switches from red-white to green-white and remembers it on this device', async () => {
  render(<PaletteToggle initial="red" />)
  await userEvent.click(screen.getByRole('button', { name: 'Grün-weißes Design' }))
  expect(document.documentElement.dataset.palette).toBe('green')
  expect(document.cookie).toContain('cb_palette=green')
  expect(screen.getByRole('button', { name: 'Rot-weißes Design' })).toBeInTheDocument()
})

it('switches back to red-white', async () => {
  document.documentElement.dataset.palette = 'green'
  render(<PaletteToggle initial="green" />)
  await userEvent.click(screen.getByRole('button', { name: 'Rot-weißes Design' }))
  expect(document.documentElement.dataset.palette).toBe('red')
  expect(document.cookie).toContain('cb_palette=red')
})

it('retints the browser bars for each system theme', async () => {
  document.head.innerHTML =
    '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f7f4f3">' +
    '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#140a0b">'
  render(<PaletteToggle initial="red" />)
  await userEvent.click(screen.getByRole('button', { name: 'Grün-weißes Design' }))
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')]
  expect(metas.map((m) => m.getAttribute('content'))).toEqual(['#f3f0e6', '#0c1813'])
})

it('retints the browser bars for the saved theme', async () => {
  document.documentElement.dataset.theme = 'dark'
  document.head.innerHTML = '<meta name="theme-color" content="#140a0b">'
  render(<PaletteToggle initial="red" />)
  await userEvent.click(screen.getByRole('button', { name: 'Grün-weißes Design' }))
  expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#0c1813')
})
