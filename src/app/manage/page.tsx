import type { Metadata } from 'next'
import { FormPage } from '@/components/form-page'
import { ManageLoginForm } from '@/components/manage-login-form'
import { OneTimeNote } from '@/components/one-time-note'

export const metadata: Metadata = { title: 'Runde verwalten' }

export default async function ManagePage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams
  return (
    <FormPage title="Runde verwalten" intro={<p>Mit dem Code und der PIN, die du beim Erstellen vergeben hast.</p>}>
      <OneTimeNote param="signedout" className="mb-6">
        Du bist auf diesem Gerät abgemeldet.
      </OneTimeNote>
      <ManageLoginForm defaultCode={code} />
    </FormPage>
  )
}
