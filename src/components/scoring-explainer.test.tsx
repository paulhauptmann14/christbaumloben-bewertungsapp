// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { PRESETS } from '@/lib/runde/presets'
import { ScoringExplainer } from './scoring-explainer'

it('says every criterion counts the same in the classic preset', () => {
  render(<ScoringExplainer scale="five" criteria={PRESETS.classic.criteria} />)
  expect(screen.getAllByText('zählt gleich')).toHaveLength(5)
  expect(screen.getByText(/Jedes Kriterium zählt gleich viel/)).toBeInTheDocument()
})

it('shows percentages when the weights differ', () => {
  render(<ScoringExplainer scale="five" criteria={[{ name: 'Schmuck', weight: 3 }, { name: 'Spitze', weight: 1 }]} />)
  expect(screen.getByText('75 %')).toBeInTheDocument()
  expect(screen.getByText('25 %')).toBeInTheDocument()
  expect(screen.getByText(/gewichtete Durchschnitt/)).toBeInTheDocument()
})

it('only explains the stars for a single criterion', () => {
  render(<ScoringExplainer scale="five" criteria={PRESETS.simple.criteria} />)
  expect(screen.getByText(/Die Note sind deine Sterne/)).toBeInTheDocument()
})
