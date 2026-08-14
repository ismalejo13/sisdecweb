import { cn } from "@/lib/utils"

export function Logo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white",
        className
      )}
    >
      <img
        src="/logo/sisdec.jpg"
        alt="Logo SISDEC"
        className="size-full object-contain"
      />
    </div>
  )
}
