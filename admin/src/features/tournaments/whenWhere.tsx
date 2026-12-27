import { CalendarDays, MapPin } from 'lucide-react'
import { IconLine } from '@/components/ui/display/iconLine'
import { Place } from '@/components/ui/display/place'
import { formatDays } from '@/lib/format'
import { type Tournament } from './tournament'

export function When({ details: { startDate, endDate } }: Pick<Tournament, 'details'>) {
  return <IconLine icon={CalendarDays} className="font-medium">{formatDays(startDate, endDate)}</IconLine>
}

export function Where({ details: { location, locationUrl } }: Pick<Tournament, 'details'>) {
  return <IconLine icon={MapPin} className="font-medium"><Place name={location} url={locationUrl} /></IconLine>
}
