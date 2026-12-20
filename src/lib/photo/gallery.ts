/** One tree photo as a page gets it: no uploader, only whether this viewer may delete it. */
export type GalleryPhoto = { id: string; url: string; canDelete: boolean }

/** A tree's photos, oldest (the title photo) first. `count` includes photos whose URL could not be signed. */
export type TreeGallery = { count: number; photos: GalleryPhoto[] }
