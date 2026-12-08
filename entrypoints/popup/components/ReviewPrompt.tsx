import { useReviewPrompt } from '@extport/sdk/react'
import { Star, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { FEEDBACK_URL, reviewPrompt } from '@/lib/review'

async function openExternalUrl(url: string): Promise<void> {
  if (typeof browser !== 'undefined' && browser.tabs?.create) {
    await browser.tabs.create({ url })
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function ReviewPrompt() {
  const { visible, canSnooze, reviewUrl } = useReviewPrompt(reviewPrompt)

  if (!visible || !reviewUrl) {
    return null
  }

  async function handleRate() {
    await reviewPrompt.markReviewed()
    try {
      await openExternalUrl(reviewUrl!)
    } catch (error) {
      console.error('Failed to open store review URL', error)
    }
  }

  async function handleFeedback() {
    try {
      await openExternalUrl(FEEDBACK_URL)
    } catch (error) {
      console.error('Failed to open feedback URL', error)
    }
  }

  return (
    <div
      role="region"
      aria-label="Review Clean Twitter"
      className="bg-card text-card-foreground relative flex flex-col gap-2.5 rounded-lg border p-3"
    >
      <div className="flex items-start gap-2.5 pr-6">
        <Star className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <div className="space-y-0.5">
          <p className="text-sm font-medium leading-tight">
            Enjoying Clean Twitter?
          </p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Built by an indie dev. If it makes X calmer for you, a quick store
            review really helps!
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pl-6.5">
        <Button size="xs" onClick={() => void handleRate()}>
          Leave a Review
        </Button>
        <Button
          variant="outline"
          size="xs"
          onClick={() => void handleFeedback()}
        >
          Feedback
        </Button>
        {canSnooze && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => void reviewPrompt.snooze()}
          >
            Later
          </Button>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={() => void reviewPrompt.dismiss()}
        aria-label="Dismiss review prompt"
        title="Don't ask again"
        className="absolute top-2 right-2"
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  )
}
