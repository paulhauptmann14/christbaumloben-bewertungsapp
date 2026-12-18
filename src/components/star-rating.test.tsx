// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StarRating } from './star-rating'

function Harness() {
  const [value, setValue] = useState<number | null>(null)
  return (
    <form data-testid="form">
      <StarRating name="c_1" label="Aroma" value={value} onChange={setValue} />
    </form>
  )
}

const formValue = () => new FormData(screen.getByTestId('form') as HTMLFormElement).get('c_1')

it('selects a value by click and exposes it to the form', async () => {
  render(<Harness />)
  expect(screen.getByRole('radiogroup', { name: 'Aroma' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('radio', { name: '4 von 5 Sternen' }))
  expect(screen.getByRole('radio', { name: '4 von 5 Sternen' })).toHaveAttribute('aria-checked', 'true')
  expect(formValue()).toBe('4')
})

it('supports arrow keys', async () => {
  render(<Harness />)
  await userEvent.click(screen.getByRole('radio', { name: '2 von 5 Sternen' }))
  await userEvent.keyboard('{ArrowRight}{ArrowRight}')
  expect(formValue()).toBe('4')
  await userEvent.keyboard('{ArrowLeft}')
  expect(formValue()).toBe('3')
  await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
  expect(formValue()).toBe('5')
})

it('names the chosen step below the criterion', async () => {
  render(<Harness />)
  await userEvent.click(screen.getByRole('radio', { name: '4 von 5 Sternen' }))
  expect(screen.getByRole('radiogroup', { name: 'Aroma' })).toHaveAccessibleDescription('Prächtig')
  await userEvent.click(screen.getByRole('radio', { name: '1 von 5 Sternen' }))
  expect(screen.getByText('Auch schön!')).toBeVisible()
})

it('says "fehlt" in the stage line of a row that still needs stars, and drops it once a star is set', async () => {
  function Missing() {
    const [value, setValue] = useState<number | null>(null)
    return <StarRating name="c_1" label="Geschmack" value={value} onChange={setValue} invalid={value === null} />
  }
  render(<Missing />)
  expect(screen.getByText('fehlt')).toBeVisible()
  expect(screen.getByRole('radiogroup', { name: 'Geschmack' })).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByRole('radiogroup', { name: 'Geschmack' })).toHaveAccessibleDescription('fehlt')
  await userEvent.click(screen.getByRole('radio', { name: '3 von 5 Sternen' }))
  expect(screen.queryByText('fehlt')).not.toBeInTheDocument()
  expect(screen.getByRole('radiogroup', { name: 'Geschmack' })).not.toHaveAttribute('aria-invalid')
})

function ClearableHarness() {
  const [value, setValue] = useState<number | null>(null)
  return (
    <form data-testid="form">
      <StarRating name="c_1" label="Krippe" value={value} onChange={setValue} clearable />
    </form>
  )
}

it('clearable: says "keine" when empty and clears by tapping the selected star again', async () => {
  render(<ClearableHarness />)
  expect(screen.getByRole('radiogroup', { name: 'Krippe' })).toHaveAccessibleDescription('keine')
  await userEvent.click(screen.getByRole('radio', { name: '3 von 5 Sternen' }))
  expect(formValue()).toBe('3')
  expect(screen.queryByText('keine')).not.toBeInTheDocument()
  // Another star just moves the value
  await userEvent.click(screen.getByRole('radio', { name: '2 von 5 Sternen' }))
  expect(formValue()).toBe('2')
  await userEvent.click(screen.getByRole('radio', { name: '2 von 5 Sternen' }))
  expect(formValue()).toBe('')
  expect(screen.getByText('keine')).toBeVisible()
})

it('clearable: Backspace and Delete clear the value', async () => {
  render(<ClearableHarness />)
  await userEvent.click(screen.getByRole('radio', { name: '4 von 5 Sternen' }))
  await userEvent.keyboard('{Backspace}')
  expect(formValue()).toBe('')
  await userEvent.click(screen.getByRole('radio', { name: '4 von 5 Sternen' }))
  await userEvent.keyboard('{Delete}')
  expect(formValue()).toBe('')
})

it('not clearable: tapping the selected star keeps it, Backspace does nothing, no "keine"', async () => {
  render(<Harness />)
  expect(screen.queryByText('keine')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('radio', { name: '4 von 5 Sternen' }))
  await userEvent.click(screen.getByRole('radio', { name: '4 von 5 Sternen' }))
  await userEvent.keyboard('{Backspace}')
  expect(formValue()).toBe('4')
})

it('lays every row out the same on phones: name on top, stars below (side by side only from sm)', () => {
  render(<StarRating name="c1" label="Größe im Verhältnis zum Raum" value={null} clearable onChange={() => {}} />)
  const row = screen.getByRole('radiogroup', { name: 'Größe im Verhältnis zum Raum' }).parentElement!
  // No flex-wrap: whether the stars wrapped used to depend on the label's length
  expect(row).not.toHaveClass('flex-wrap')
  expect(row).toHaveClass('grid-cols-1', 'sm:grid-cols-[minmax(0,1fr)_auto]')
})
