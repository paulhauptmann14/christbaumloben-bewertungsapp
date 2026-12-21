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
      /** Its number ("Baum #n") */
      position?: number
    }
  | undefined

/** Server action as useActionState expects it. */
export type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>

/**
 * Step 1 of a photo or logo upload: where the browser PUTs the file, or why not.
 * `thumbUrl` (tree photos): the same for the small version the lists show.
 */
export type PhotoUpload = { ok: true; path: string; token: string; signedUrl: string; thumbUrl?: string } | { ok: false; message: string }

/**
 * Answer to a rating that was kept on the phone and is sent later: stored, refused for good
 * (`message` says why, without the tree), or try again later (paused round, database hiccup).
 */
export type ResendResult = { status: 'sent' } | { status: 'rejected'; message: string } | { status: 'retry' }
