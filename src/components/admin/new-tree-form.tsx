'use client'

import { useRouter } from 'next/navigation'
import { addTreeAction } from '@/app/runde/[code]/admin/actions'
import { TreeForm } from '@/components/admin/tree-form'

/**
 * The tree form of /runde/[code]/baum/neu: after saving (and the photo upload) it goes on to the new tree's
 * rating page when the host rates along, otherwise back to the list.
 */
export function NewTreeForm({ code, rateAlong }: { code: string; rateAlong: boolean }) {
  const router = useRouter()
  return (
    <TreeForm
      code={code}
      action={addTreeAction.bind(null, code)}
      submitLabel="Baum hinzufügen"
      onDone={(result) => {
        const position = result?.position
        router.push(rateAlong && position ? `/runde/${code}/baum/${position}` : `/runde/${code}`)
      }}
    />
  )
}
