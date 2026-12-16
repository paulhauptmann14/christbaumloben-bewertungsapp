// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setLiveResultsAction } from '@/app/runde/[code]/admin/actions'
import { LiveResultsSwitch } from './live-results-switch'

vi.mock('@/app/runde/[code]/admin/actions', () => ({ setLiveResultsAction: vi.fn() }))

beforeEach(() => vi.clearAllMocks())

it('is a labelled switch that reflects the current setting, with the hint attached', () => {
  render(<LiveResultsSwitch code="ABC123" enabled />)
  const toggle = screen.getByRole('switch', { name: 'Live-Ergebnisse für Gäste' })
  expect(toggle).toHaveAttribute('aria-checked', 'true')
  expect(toggle).toHaveAccessibleDescription(
    'Aus: Gäste sehen die Rangliste erst, wenn du die Runde beendest. Du siehst sie unter Ergebnisse immer.',
  )
})

it('switches off on click, announces it in an always-present live region', async () => {
  vi.mocked(setLiveResultsAction).mockResolvedValue({ ok: true, message: 'Gespeichert.' })
  const user = userEvent.setup()
  const { container } = render(<LiveResultsSwitch code="ABC123" enabled />)
  const region = container.querySelector('[aria-live="polite"]')!
  expect(region).toBeEmptyDOMElement()
  await user.click(screen.getByRole('switch'))
  await waitFor(() => expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false'))
  expect(region).toHaveTextContent('Gespeichert.')
  const fd = vi.mocked(setLiveResultsAction).mock.calls[0][2] as FormData
  expect(fd.get('enabled')).toBe('false')
})

it('keeps the old state and shows the message when saving fails', async () => {
  vi.mocked(setLiveResultsAction).mockResolvedValue({ message: 'Ungültige Anfrage. Bitte lade die Seite neu.' })
  const user = userEvent.setup()
  render(<LiveResultsSwitch code="ABC123" enabled={false} />)
  await user.click(screen.getByRole('switch'))
  expect(await screen.findByText('Ungültige Anfrage. Bitte lade die Seite neu.')).toBeInTheDocument()
  expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  const fd = vi.mocked(setLiveResultsAction).mock.calls[0][2] as FormData
  expect(fd.get('enabled')).toBe('true')
})
