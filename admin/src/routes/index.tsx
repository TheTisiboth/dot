import { createFileRoute } from '@tanstack/react-router'
import { Page } from '@/components/ui/layout/page'
import { HealthCard } from '@/features/health/healthCard'
import { LatestQuizCard } from '@/features/quiz/latestQuizCard'
import { ReviewCard } from '@/features/quiz/reviewCard'
import { TournamentsCard } from '@/features/tournaments/tournamentsCard'
import { AnnouncementCard } from '@/features/trainings/announcementCard'
import { NextTraining } from '@/features/trainings/nextTraining'

export const Route = createFileRoute('/')({
  loader: ({ context: { orpc, queryClient } }) => Promise.all([
    queryClient.ensureQueryData(orpc.overview.queryOptions()),
    queryClient.ensureQueryData(orpc.quizRequests.queryOptions()),
    queryClient.ensureQueryData(orpc.quizQuestions.queryOptions()),
    queryClient.ensureQueryData(orpc.tournaments.queryOptions())
  ]),
  component: Overview
})

function Overview() {
  return (
    <Page title="Overview">
      <div className="grid items-center gap-4 lg:grid-cols-2">
        <NextTraining />
        <div className="flex flex-col gap-4">
          <TournamentsCard />
          <AnnouncementCard />
        </div>
      </div>
      <div className="flex flex-wrap gap-4 *:grow *:basis-80">
        <LatestQuizCard />
        <ReviewCard />
        <HealthCard />
      </div>
    </Page>
  )
}
