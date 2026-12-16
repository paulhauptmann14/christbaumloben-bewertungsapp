// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DrinkStepper } from './drink-stepper'

function Harness({ initial = null, max }: { initial?: number | null; max?: number }) {
  const [value, setValue] = useState<number | null>(initial)
  return (
    <form data-testid="form">
      <DrinkStepper name="beer" label="Bier" lessLabel="Ein Bier weniger" moreLabel="Ein Bier mehr" value={value} onChange={setValue} max={max} />
    </form>
  )
}

const formValue = () => new FormData(screen.getByTestId('form') as HTMLFormElement).get('beer')
const more = () => screen.getByRole('button', { name: 'Ein Bier mehr' })
const less = () => screen.getByRole('button', { name: 'Ein Bier weniger' })

it('shows a dash for no value and submits an empty string', () => {
  render(<Harness />)
  expect(screen.getByText('–')).toBeVisible()
  expect(formValue()).toBe('')
})

it('plus from empty starts at 1, then counts up', async () => {
  render(<Harness />)
  await userEvent.click(more())
  expect(formValue()).toBe('1')
  await userEvent.click(more())
  expect(formValue()).toBe('2')
})

it('minus never goes below 0 and leaves an empty value empty', async () => {
  render(<Harness />)
  await userEvent.click(less())
  expect(formValue()).toBe('')
  await userEvent.click(more())
  await userEvent.click(less())
  expect(formValue()).toBe('0')
  await userEvent.click(less())
  expect(formValue()).toBe('0')
})

it('stops at the maximum', async () => {
  render(<Harness initial={98} max={99} />)
  await userEvent.click(more())
  expect(formValue()).toBe('99')
  await userEvent.click(more())
  expect(formValue()).toBe('99')
})

it('has tap targets of at least 48 px', () => {
  render(<Harness />)
  expect(more()).toHaveClass('size-12')
  expect(less()).toHaveClass('size-12')
})
