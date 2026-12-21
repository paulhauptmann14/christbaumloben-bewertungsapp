import { describe, expect, it } from 'vitest'
import { LIMITS } from './limits'
import {
  adminLoginSchema,
  directionSchema,
  idSchema,
  createRoundSchema,
  joinSchema,
  settingsSchema,
  parseRatingForm,
  criterionAddSchema,
  treeInputSchema,
  ratingPraiseSchema,
} from './validation'

const fd = (entries: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(entries)) f.set(k, v)
  return f
}

describe('createRoundSchema', () => {
  const valid = { name: '  Christbaumloben 2026 ', description: '', preset: 'classic', pin: '1234' }
  it('accepts and trims valid input', () => {
    expect(createRoundSchema.parse(valid)).toEqual({ ...valid, name: 'Christbaumloben 2026', description: null })
  })
  it('keeps a description with its line breaks', () => {
    const parsed = createRoundSchema.parse({ ...valid, description: '  Glühwein gibt es auch.\r\nBitte Brot mitbringen. ' })
    expect(parsed.description).toBe('Glühwein gibt es auch.\nBitte Brot mitbringen.')
  })
  it('rejects empty names, bad pins and unknown presets', () => {
    expect(createRoundSchema.safeParse({ ...valid, name: '   ' }).success).toBe(false)
    expect(createRoundSchema.safeParse({ ...valid, pin: '123' }).success).toBe(false)
    expect(createRoundSchema.safeParse({ ...valid, pin: '12a4' }).success).toBe(false)
    expect(createRoundSchema.safeParse({ ...valid, pin: '1234567890123' }).success).toBe(false)
    expect(createRoundSchema.safeParse({ ...valid, preset: 'fancy' }).success).toBe(false)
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

describe('treeInputSchema name and description', () => {
  const base = { name: 'Familie Huber', description: '' }
  const error = (raw: Record<string, string>, field: string) => {
    const result = treeInputSchema.safeParse(raw)
    return result.success ? undefined : result.error.issues.find((i) => i.path[0] === field)?.message
  }

  it('maps an empty description to null', () => {
    expect(treeInputSchema.parse({ ...base, description: ' ' })).toMatchObject({ name: 'Familie Huber', description: null })
  })
  it('requires a name and caps it at 60 characters', () => {
    expect(error({ ...base, name: '  ' }, 'name')).toBe('Bitte gib einen Namen ein.')
    expect(treeInputSchema.safeParse({ ...base, name: 'x'.repeat(60) }).success).toBe(true)
    expect(error({ ...base, name: 'x'.repeat(61) }, 'name')).toBe('Maximal 60 Zeichen.')
  })
  it('trims the optional description, maps empty to null and caps it at 200 characters', () => {
    expect(treeInputSchema.parse({ ...base, description: '  Nur Strohsterne ' }).description).toBe('Nur Strohsterne')
    expect(treeInputSchema.parse({ ...base, description: '' }).description).toBeNull()
    expect(treeInputSchema.safeParse({ ...base, description: 'x'.repeat(200) }).success).toBe(true)
    expect(error({ ...base, description: 'x'.repeat(201) }, 'description')).toBe('Maximal 200 Zeichen.')
  })
  it('explains height and species errors', () => {
    expect(error({ ...base, heightCm: '20' }, 'heightCm')).toBe('Die Höhe liegt zwischen 30 und 600 cm.')
    expect(error({ ...base, heightCm: 'hoch' }, 'heightCm')).toBe('Bitte gib die Höhe in ganzen Zentimetern an, z. B. 220.')
    expect(error({ ...base, species: 'palme' }, 'species')).toBe('Bitte wähle eine Baumart aus der Liste.')
  })
})

describe('parseRatingForm', () => {
  const criteria = [
    { id: 'a', scaleMin: 1, scaleMax: 5 },
    { id: 'b', scaleMin: 1, scaleMax: 5 },
  ]
  it('returns values and trimmed praise', () => {
    expect(parseRatingForm(fd({ c_a: '4', c_b: '5', praise: '  Apfel ' }), criteria)).toEqual({
      ok: true, values: { a: 4, b: 5 }, praise: 'Apfel', beer: null, schnaps: null, beerName: null, schnapsName: null,
    })
  })
  it('maps empty praise to null', () => {
    const r = parseRatingForm(fd({ c_a: '1', c_b: '2', praise: '' }), criteria)
    expect(r.ok && r.praise).toBeNull()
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
  it('reports too long praise on their own', () => {
    const r = parseRatingForm(fd({ c_a: '1', c_b: '2', praise: 'x'.repeat(281) }), criteria)
    if (!r.ok) expect(r.message).toBe('Das Lob ist zu lang. Maximal 280 Zeichen.')
    else throw new Error('expected failure')
  })
})

describe('parseRatingForm drink names', () => {
  const criteria = [{ id: 'a', scaleMin: 1, scaleMax: 5 }]
  it('trims names and maps empty to null', () => {
    const r = parseRatingForm(fd({ c_a: '3', beerName: '  Augustiner Helles ', schnapsName: '   ' }), criteria)
    expect(r).toMatchObject({ ok: true, beerName: 'Augustiner Helles', schnapsName: null })
  })
  it('rejects names over 60 characters per field', () => {
    const r = parseRatingForm(fd({ c_a: '3', beerName: 'x'.repeat(61), schnapsName: 'y'.repeat(60) }), criteria)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.fieldErrors).toEqual({ beerName: ['Maximal 60 Zeichen.'] })
      expect(r.message).toBe('Bitte prüf deine Eingaben.')
    }
  })
})

describe('parseRatingForm with bonus criteria and drinks', () => {
  const criteria = [
    { id: 'a', scaleMin: 1, scaleMax: 5 },
    { id: 'x', scaleMin: 1, scaleMax: 5, bonus: true },
  ]
  it('accepts an empty bonus field and leaves it out of the values', () => {
    expect(parseRatingForm(fd({ c_a: '4', c_x: '' }), criteria)).toEqual({
      ok: true, values: { a: 4 }, praise: null, beer: null, schnaps: null, beerName: null, schnapsName: null,
    })
    expect(parseRatingForm(fd({ c_a: '4' }), criteria)).toMatchObject({ ok: true, values: { a: 4 } })
  })
  it('keeps a given bonus value', () => {
    expect(parseRatingForm(fd({ c_a: '4', c_x: '3' }), criteria)).toMatchObject({ ok: true, values: { a: 4, x: 3 } })
  })
  it('refuses an invalid bonus value', () => {
    const r = parseRatingForm(fd({ c_a: '4', c_x: '6' }), criteria)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.fieldErrors)).toEqual(['c_x'])
  })
  it('still requires main criteria', () => {
    expect(parseRatingForm(fd({ c_x: '3' }), criteria).ok).toBe(false)
  })
  it('parses beer and schnaps (empty → null, 0..99)', () => {
    expect(parseRatingForm(fd({ c_a: '4', beer: '3', schnaps: '0' }), criteria)).toMatchObject({ beer: 3, schnaps: 0 })
    expect(parseRatingForm(fd({ c_a: '4', beer: '', schnaps: '99' }), criteria)).toMatchObject({ beer: null, schnaps: 99 })
  })
  it('refuses drinks outside 0..99 or not whole numbers', () => {
    for (const bad of ['100', '-1', '1.5', 'viel']) {
      const r = parseRatingForm(fd({ c_a: '4', beer: bad }), criteria)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.fieldErrors.beer).toEqual(['Bitte gib eine Zahl von 0 bis 99 ein.'])
    }
    const r = parseRatingForm(fd({ c_a: '4', schnaps: '100' }), criteria)
    if (!r.ok) expect(r.fieldErrors.schnaps).toEqual(['Bitte gib eine Zahl von 0 bis 99 ein.'])
    else throw new Error('expected failure')
  })
})

describe('criterionAddSchema', () => {
  it('reads the bonus checkbox', () => {
    expect(criterionAddSchema.parse({ name: ' Extra ', bonus: 'on' })).toEqual({ name: 'Extra', bonus: true })
    expect(criterionAddSchema.parse({ name: 'Duft' })).toEqual({ name: 'Duft', bonus: false })
    expect(criterionAddSchema.safeParse({ name: '' }).success).toBe(false)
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

describe('treeInputSchema', () => {
  it('accepts a name with height and species from the form', () => {
    const r = treeInputSchema.safeParse({ name: 'Familie Huber', heightCm: '220', species: 'fichte' })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data).toEqual({ name: 'Familie Huber', species: 'fichte', heightCm: 220, description: null })
  })
  it('treats empty optional fields as null', () => {
    expect(treeInputSchema.parse({ name: 'Omas Baum', heightCm: '', species: '', description: ' ' })).toEqual({
      name: 'Omas Baum', species: null, heightCm: null, description: null,
    })
  })
  it('limits the height to 30–600 cm', () => {
    expect(treeInputSchema.safeParse({ name: 'x', heightCm: '20' }).success).toBe(false)
    expect(treeInputSchema.safeParse({ name: 'x', heightCm: '30' }).success).toBe(true)
    expect(treeInputSchema.safeParse({ name: 'x', heightCm: '600' }).success).toBe(true)
    expect(treeInputSchema.safeParse({ name: 'x', heightCm: '601' }).success).toBe(false)
    expect(treeInputSchema.safeParse({ name: 'x', heightCm: '2,2' }).success).toBe(false)
  })
  it('requires a name of 1–60 characters and a known species', () => {
    expect(treeInputSchema.safeParse({ name: ' ' }).success).toBe(false)
    expect(treeInputSchema.safeParse({ name: 'x'.repeat(60) }).success).toBe(true)
    expect(treeInputSchema.safeParse({ name: 'x'.repeat(61) }).success).toBe(false)
    expect(treeInputSchema.safeParse({ name: 'x', species: 'palme' }).success).toBe(false)
  })
})

describe('ratingPraiseSchema', () => {
  it('allows up to 280 characters', () => {
    expect(ratingPraiseSchema.safeParse('a'.repeat(280)).success).toBe(true)
    expect(ratingPraiseSchema.safeParse('a'.repeat(281)).success).toBe(false)
  })
  it('trims and maps empty to null', () => {
    expect(ratingPraiseSchema.parse('  Schöne Spitze ')).toBe('Schöne Spitze')
    expect(ratingPraiseSchema.parse(' ')).toBeNull()
  })
})

it('counts a line break in the praise as one character, like the field does', () => {
  const fd = new FormData()
  fd.set('praise', `${'a'.repeat(139)}\r\n${'b'.repeat(LIMITS.ratingPraise - 140)}`)
  const parsed = parseRatingForm(fd, [])
  expect(parsed.ok && parsed.praise).toBe(`${'a'.repeat(139)}\n${'b'.repeat(LIMITS.ratingPraise - 140)}`)
})
