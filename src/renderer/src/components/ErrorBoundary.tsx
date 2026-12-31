import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

interface Props {
  /** What failed, for the message. */
  what: string
  children: ReactNode
}

/** A rendering bug or a hostile response must not blank the window and lose unsaved work. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-4">
        <p className="text-sm">{this.props.what} could not be displayed.</p>
        <Button size="sm" variant="outline" onClick={() => this.setState({ failed: false })}>
          Try again
        </Button>
      </div>
    )
  }
}
