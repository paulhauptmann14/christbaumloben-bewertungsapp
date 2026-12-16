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

it('explains the optional bonus points of the Ausführlich preset, counting only the main criteria as rows', () => {
  render(<ScoringExplainer scale="five" criteria={PRESETS.detailed.criteria} />)
  expect(screen.getAllByText('zählt gleich')).toHaveLength(7)
  expect(screen.getByText(/Zusatzpunkte sind freiwillig/)).toHaveTextContent(
    '„Zusätzliche Elemente (Krippe etc.)“ und „USPs & Easter Eggs“ bringt +0,1 obendrauf, höchstens +1,0. Dadurch kann die Note über 5 liegen.',
  )
})

it('says nothing about bonus points without bonus criteria', () => {
  render(<ScoringExplainer scale="five" criteria={PRESETS.classic.criteria} />)
  expect(screen.queryByText(/Zusatzpunkte/)).not.toBeInTheDocument()
})
