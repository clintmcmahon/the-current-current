export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function songPath(song: { title: string; artist: string }): string {
  return `/songs/${slugify(song.artist)}/${slugify(song.title)}`
}

export function artistPath(artist: { artistId?: string | null; artist: string }): string {
  return artist.artistId ? `/artists/${slugify(artist.artist)}` : "#"
}
