import { Send } from 'lucide-react'

export function TitleBar() {
  return (
    // Right padding leaves room for the native window controls.
    <header className="app-drag flex h-11 shrink-0 items-center gap-2 border-b bg-card pr-36 pl-3">
      <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Send className="size-3.5" aria-hidden />
      </span>
      <span className="font-semibold tracking-tight">API Pilot</span>
    </header>
  )
}
