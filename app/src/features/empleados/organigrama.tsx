import { useMemo } from "react"
import { Badge } from "@/components/ui/badge"
import { nivelDesempeno } from "@/lib/scoring"
import type { EmpleadoConRanking } from "./api"

type Nodo = EmpleadoConRanking & { hijos: Nodo[] }

/**
 * Organigrama construido desde empleados.reporta_a_empleado_id — el
 * dato que ya se capturó explícitamente en el formulario (jefe
 * inmediato) y se resolvió en la migración 01, no una inferencia
 * indirecta a partir de quién evaluó a quién como hacía index.html
 * (ese método no distinguía jefe de colaborador y podía tomar
 * cualquier evaluación al azar).
 */
export function Organigrama({ empleados }: { empleados: EmpleadoConRanking[] }) {
  const { raices, sinJerarquia } = useMemo(() => {
    const porId = new Map<string, Nodo>()
    empleados.forEach((e) => porId.set(e.id, { ...e, hijos: [] }))

    const raices: Nodo[] = []
    porId.forEach((nodo) => {
      if (nodo.reporta_a_empleado_id && porId.has(nodo.reporta_a_empleado_id)) {
        porId.get(nodo.reporta_a_empleado_id)!.hijos.push(nodo)
      } else {
        raices.push(nodo)
      }
    })

    return {
      raices: raices.filter((n) => n.hijos.length > 0),
      sinJerarquia: raices.filter((n) => n.hijos.length === 0),
    }
  }, [empleados])

  if (!empleados.length) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Sin empleados registrados todavía.
      </p>
    )
  }

  return (
    <div className="space-y-8">
      {raices.length > 0 && (
        <div className="flex flex-wrap justify-center gap-8 overflow-x-auto py-4">
          {raices.map((n) => (
            <Rama key={n.id} nodo={n} depth={0} />
          ))}
        </div>
      )}
      {sinJerarquia.length > 0 && (
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            👤 Sin jerarquía detectada ({sinJerarquia.length})
          </div>
          <div className="flex flex-wrap gap-3">
            {sinJerarquia.map((n) => (
              <Tarjeta key={n.id} nodo={n} raiz={false} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Rama({ nodo, depth }: { nodo: Nodo; depth: number }) {
  return (
    <div className="flex flex-col items-center">
      <Tarjeta nodo={nodo} raiz={depth === 0} />
      {nodo.hijos.length > 0 && (
        <>
          <div className="h-5 w-px bg-border" />
          <div className="flex gap-6 border-t border-border pt-5">
            {nodo.hijos.map((h) => (
              <Rama key={h.id} nodo={h} depth={depth + 1} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Tarjeta({ nodo, raiz }: { nodo: Nodo; raiz: boolean }) {
  const nivel =
    nodo.promedioConsolidado !== null ? nivelDesempeno(nodo.promedioConsolidado) : null
  return (
    <div
      className={`min-w-[180px] max-w-[220px] rounded-2xl border bg-card p-4 text-center shadow-sm ${
        raiz ? "border-foreground/30 shadow-md" : "border-border"
      }`}
    >
      <div className="mb-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted-foreground">
        {nodo.cargoNombre || "—"}
      </div>
      <div className="mb-2 text-sm font-semibold text-foreground">{nodo.nombre}</div>
      {nivel ? (
        <Badge
          className={
            nivel.letra === "A"
              ? "bg-success/15 text-success"
              : "bg-destructive/10 text-destructive"
          }
        >
          {nodo.promedioConsolidado!.toFixed(1)} {nivel.letra}
        </Badge>
      ) : (
        <span className="text-xs text-muted-foreground">Sin evaluación</span>
      )}
    </div>
  )
}
