import type { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
}

export function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 p-6 text-center">
      <Icon className="mb-1 size-7 text-muted-foreground/60" aria-hidden />
      <p className="font-medium">{title}</p>
      <p className="max-w-56 text-xs text-muted-foreground">{description}</p>
    </div>
  )
}
