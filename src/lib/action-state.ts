/** Return value of server actions used with useActionState. */
export type ActionState =
  | {
      ok?: boolean
      message?: string
      fieldErrors?: Record<string, string[] | undefined>
      values?: Record<string, string>
      /** The page is stale (e.g. trees were reordered) – offer a reload instead of retrying */
      reload?: boolean
      /** A just-added tree: the form uploads its photo next */
      treeId?: string
    }
  | undefined

/** Server action as useActionState expects it. */
export type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>
