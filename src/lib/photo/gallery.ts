/** What showing a photo needs. */
export type StripPhoto = { id: string; url: string }

/** One tree photo as a page gets it: no uploader, only whether this viewer may delete it. */
export type GalleryPhoto = StripPhoto & { canDelete: boolean }

/** A tree's photos, oldest (the title photo) first. `count` includes photos whose URL could not be signed. */
export type TreeGallery = { count: number; photos: GalleryPhoto[] }

/** "Nordmann am Brunnen" for the title photo, "Nordmann am Brunnen, Foto 2" for the others. */
export const photoAlt = (treeName: string, index: number) => (index === 0 ? treeName : `${treeName}, Foto ${index + 1}`)
