import { type Decorator } from '@storybook/react-vite'
import { Card } from '@/components/ui/layout/card'

/** For the pieces that the panel only shows in a card, never on the green. */
export const onPaper: Decorator = Story => <Card className="flex max-w-lg flex-col items-start gap-3 text-sm"><Story /></Card>
