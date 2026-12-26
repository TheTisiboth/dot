/** Where something is, opening the map when there is a link to it. */
export function Place({ name, url }: { name: string; url?: string | null }) {
  return url ? <a href={url} target="_blank" rel="noreferrer" title="Open the map" className="link">{name}</a> : name
}
