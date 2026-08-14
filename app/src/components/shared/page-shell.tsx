import type { ReactNode } from "react"
import { Logo } from "@/components/shared/logo"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export function PageShell({
  title,
  subtitle,
  pill,
  actions,
  children,
  className,
}: {
  title: string
  subtitle?: string
  pill?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className="min-h-svh bg-background">
      <div
        className={cn(
          "mx-auto w-[min(1100px,calc(100%-2rem))] py-6",
          className
        )}
      >
        <header className="mb-5 flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <Logo />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-xl leading-tight text-foreground sm:text-2xl">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-sm text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
          {pill && (
            <Badge
              variant="outline"
              className="hidden shrink-0 border-brand-border bg-brand-soft text-brand-foreground sm:inline-flex"
            >
              {pill}
            </Badge>
          )}
          {actions}
        </header>
        {children}
      </div>
    </div>
  )
}
