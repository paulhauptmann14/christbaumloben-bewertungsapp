import { describe, expect, it } from 'vitest'
import {
  adminLoginSchema,
  directionSchema,
  idSchema,
  createTastingSchema,
  joinSchema,
  settingsSchema,
  parseRatingForm,
  wineSchema,
} from './validation'

const fd = (entries: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(entries)) f.set(k, v)
  return f
}

describe('createTastingSchema', () => {
  const valid = { name: '  Weinabend 2026 ', description: '', preset: 'five', pin: '1234' }
  it('accepts and trims valid input', () => {
    expect(createTastingSchema.parse(valid)).toEqual({ ...valid, name: 'Weinabend 2026', description: null })
  })
  it('keeps a description with its line breaks', () => {
    const parsed = createTastingSchema.parse({ ...valid, description: '  Rieslinge von der Mosel.\r\nBitte Brot mitbringen. ' })
    expect(parsed.description).toBe('Rieslinge von der Mosel.\nBitte Brot mitbringen.')
  })
  it('rejects empty names, bad pins and unknown presets', () => {
    expect(createTastingSchema.safeParse({ ...valid, name: '   ' }).success).toBe(false)
    expect(createTastingSchema.safeParse({ ...valid, pin: '123' }).success).toBe(false)
    expect(createTastingSchema.safeParse({ ...valid, pin: '12a4' }).success).toBe(false)
    expect(createTastingSchema.safeParse({ ...valid, pin: '1234567890123' }).success).toBe(false)
    expect(createTastingSchema.safeParse({ ...valid, preset: 'fancy' }).success).toBe(false)
  })
})

describe('settingsSchema', () => {
  it('takes name and description, empty description → null', () => {
    expect(settingsSchema.parse({ name: ' Neu ', description: '   ' })).toEqual({ name: 'Neu', description: null })
  })
  it('allows 300 characters after normalising line breaks and squeezes blank lines', () => {
    // Browsers send CRLF – a textarea's maxLength counts it as one character, so must we
    const text = `${'a'.repeat(149)}\r\n${'b'.repeat(150)}`
    expect(settingsSchema.parse({ name: 'X', description: text }).description).toHaveLength(300)
    expect(settingsSchema.safeParse({ name: 'X', description: 'a'.repeat(301) }).success).toBe(false)
    expect(settingsSchema.parse({ name: 'X', description: 'a\n\n\n\nb' }).description).toBe('a\n\nb')
  })
})

describe('joinSchema', () => {
  it('trims names and limits length to 40', () => {
    expect(joinSchema.parse({ name: ' Paul ' })).toEqual({ name: 'Paul' })
    expect(joinSchema.safeParse({ name: 'x'.repeat(41) }).success).toBe(false)
    expect(joinSchema.safeParse({ name: '' }).success).toBe(false)
  })
})

describe('adminLoginSchema', () => {
  it('normalizes the code', () => {
    expect(adminLoginSchema.parse({ code: '7kx92p', pin: '1234' })).toEqual({ code: '7KX92P', pin: '1234' })
    expect(adminLoginSchema.safeParse({ code: 'nope', pin: '1234' }).success).toBe(false)
  })
})

describe('wineSchema', () => {
  const base = { name: 'Nordmanntanne', description: '' }
  const error = (raw: Record<string, string>, field: string) => {
    const result = wineSchema.safeParse(raw)
    return result.success ? undefined : result.error.issues.find((i) => i.path[0] === field)?.message
  }

  it('maps an empty description to null', () => {
    expect(wineSchema.parse({ ...base, description: ' ' })).toEqual({ name: 'Nordmanntanne', description: null })
  })
  it('requires a name and caps it at 80 characters', () => {
    expect(error({ ...base, name: '  ' }, 'name')).toBe('Bitte gib einen Namen ein.')
    expect(wineSchema.safeParse({ ...base, name: 'x'.repeat(80) }).success).toBe(true)
    expect(error({ ...base, name: 'x'.repeat(81) }, 'name')).toBe('Maximal 80 Zeichen.')
  })
  it('trims the optional description, maps empty to null and caps it at 200 characters', () => {
    expect(wineSchema.parse({ ...base, description: '  Dicht & gerade ' }).description).toBe('Dicht & gerade')
    expect(wineSchema.parse({ ...base, description: '' }).description).toBeNull()
    expect(wineSchema.safeParse({ ...base, description: 'x'.repeat(200) }).success).toBe(true)
    expect(error({ ...base, description: 'x'.repeat(201) }, 'description')).toBe('Maximal 200 Zeichen.')
  })
})

describe('parseRatingForm', () => {
  const criteria = [
    { id: 'a', scaleMin: 1, scaleMax: 5 },
    { id: 'b', scaleMin: 1, scaleMax: 5 },
  ]
  it('returns values and trimmed notes', () => {
    expect(parseRatingForm(fd({ c_a: '4', c_b: '5', notes: '  Apfel ' }), criteria)).toEqual({
      ok: true, values: { a: 4, b: 5 }, notes: 'Apfel',
    })
  })
  it('maps empty notes to null', () => {
    const r = parseRatingForm(fd({ c_a: '1', c_b: '2', notes: '' }), criteria)
    expect(r.ok && r.notes).toBeNull()
  })
  it('flags missing and out-of-range values', () => {
    const r = parseRatingForm(fd({ c_a: '6' }), criteria)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort()).toEqual(['c_a', 'c_b'])
  })
  it('names the criteria that still need stars', () => {
    const named = [
      { id: 'a', name: 'Geruch', scaleMin: 1, scaleMax: 5 },
      { id: 'b', name: 'Geschmack', scaleMin: 1, scaleMax: 5 },
      { id: 'c', name: 'Abgang', scaleMin: 1, scaleMax: 5 },
    ]
    const message = (entries: Record<string, string>) => {
      const r = parseRatingForm(fd(entries), named)
      return r.ok ? null : r.message
    }
    expect(message({ c_a: '3', c_b: '', c_c: '4' })).toBe('Bei Geschmack fehlen noch Sterne.')
    expect(message({ c_a: '', c_b: '2', c_c: '4' })).toBe('Bei Geruch fehlen noch Sterne.')
    expect(message({ c_a: '', c_b: '', c_c: '4' })).toBe('Bei Geruch und Geschmack fehlen noch Sterne.')
    expect(message({})).toBe('Bei Geruch, Geschmack und Abgang fehlen noch Sterne.')
  })
  it('falls back to a generic message without criterion names', () => {
    const r = parseRatingForm(fd({ c_a: '1' }), criteria)
    if (!r.ok) expect(r.message).toBe('Bitte vergib für jedes Kriterium Sterne.')
    else throw new Error('expected failure')
  })
  it('reports too long notes on their own', () => {
    const r = parseRatingForm(fd({ c_a: '1', c_b: '2', notes: 'x'.repeat(1001) }), criteria)
    if (!r.ok) expect(r.message).toBe('Die Notiz ist zu lang. Maximal 1000 Zeichen.')
    else throw new Error('expected failure')
  })
})

describe('bound action arguments', () => {
  it('accepts only UUIDs as ids', () => {
    expect(idSchema.safeParse('6f1c1a5e-1111-4222-8333-944455556666').success).toBe(true)
    expect(idSchema.safeParse('not-a-uuid').success).toBe(false)
    expect(idSchema.safeParse(42).success).toBe(false)
  })
  it('accepts only up or down as direction', () => {
    expect(directionSchema.safeParse('up').success).toBe(true)
    expect(directionSchema.safeParse('sideways').success).toBe(false)
  })
})
