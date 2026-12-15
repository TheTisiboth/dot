import { createFileRoute, redirect } from '@tanstack/react-router'

/** The page's address before it became a tab of the stats: links to it are out there. */
export const Route = createFileRoute('/attendance')({
  beforeLoad: ({ search }) => redirect({ to: '/stats', search, replace: true, throw: true })
})
