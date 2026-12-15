import type { Metadata } from 'next'
import { CreateRoundForm } from '@/components/create-round-form'
import { FormPage } from '@/components/form-page'

export const metadata: Metadata = { title: 'Lob-Runde erstellen' }

export default function NewRoundPage() {
  return (
    <FormPage
      title="Neue Lob-Runde"
      intro={
        <p>
          Gib der Runde einen Namen und such dir ein Bewertungssystem aus. Bäume trägst du danach in der Verwaltung
          ein.
        </p>
      }
    >
      <CreateRoundForm />
    </FormPage>
  )
}
