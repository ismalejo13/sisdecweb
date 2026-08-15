import type { LucideIcon } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

export function ComingSoon({
  icon: Icon,
  title,
  description,
  fase,
}: {
  icon: LucideIcon
  title: string
  description: string
  fase: string
}) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <Icon className="size-9 text-muted-foreground" strokeWidth={1.5} />
        <h2 className="font-heading text-xl text-foreground">{title}</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {description}
        </p>
        <span className="mt-2 rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-foreground">
          {fase}
        </span>
      </CardContent>
    </Card>
  )
}
