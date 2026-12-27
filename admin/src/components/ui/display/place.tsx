import { ExternalLink } from '@/components/ui/actions/externalLink'

/** Where something is, opening the map when there is a link to it. */
export function Place({ name, url }: { name: string; url?: string | null }) {
  return url ? <ExternalLink href={url} title="Open the map">{name}</ExternalLink> : name
}
