import type { ReactNode } from "react"

/** Etiqueta pequeña en mayúsculas sobre un control — usado en los pasos
 * de calificación (frecuencia/consecuencia/complejidad) de la
 * autoevaluación y del evaluador 360, antes duplicado en ambos
 * archivos. */
export function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      {children}
    </div>
  )
}
