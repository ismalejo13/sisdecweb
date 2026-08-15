import { useMemo } from "react"
import { UserRound } from "lucide-react"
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
export function Organigrama({
  empleados,
  resaltadoId,
}: {
  empleados: EmpleadoConRanking[]
  /** Empleado a resaltar momentáneamente (llega desde "Ver en
   * organigrama" en el ranking) — ver dashboard-page.tsx. */
  resaltadoId?: string | null
}) {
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
        // overflow-x-auto + justify-center en el MISMO div rompe el
        // scroll: con un solo árbol más ancho que la pantalla, el
        // navegador centra ese único hijo y el scroll arranca (scrollLeft
        // 0) mostrando el MEDIO del árbol, no el borde — se ve "cortado
        // por los dos lados" y desalineado (justo lo reportado). El
        // truco de mx-auto en un wrapper w-fit centra igual cuando SÍ
        // entra en pantalla, pero cuando no entra los márgenes se
        // resuelven a 0 y el contenido arranca alineado a la izquierda,
        // con scroll normal y predecible desde el borde real.
        <div className="overflow-x-auto py-4">
          <div className="mx-auto flex w-fit flex-wrap justify-center gap-8">
            {raices.map((n) => (
              <Rama key={n.id} nodo={n} depth={0} resaltadoId={resaltadoId} />
            ))}
          </div>
        </div>
      )}
      {sinJerarquia.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <UserRound className="size-3.5" /> Sin jerarquía detectada ({sinJerarquia.length})
          </div>
          <div className="flex flex-wrap gap-3">
            {sinJerarquia.map((n) => (
              <Tarjeta key={n.id} nodo={n} raiz={false} resaltado={n.id === resaltadoId} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Rama({
  nodo,
  depth,
  resaltadoId,
}: {
  nodo: Nodo
  depth: number
  resaltadoId?: string | null
}) {
  return (
    <div className="flex flex-col items-center">
      <Tarjeta nodo={nodo} raiz={depth === 0} resaltado={nodo.id === resaltadoId} />
      {nodo.hijos.length > 0 && (
        <>
          <div className="h-5 w-px bg-border" />
          <div className="flex gap-6 border-t border-border pt-5">
            {nodo.hijos.map((h) => (
              <Rama key={h.id} nodo={h} depth={depth + 1} resaltadoId={resaltadoId} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Tarjeta({ nodo, raiz, resaltado }: { nodo: Nodo; raiz: boolean; resaltado?: boolean }) {
  const nivel =
    nodo.promedioConsolidado !== null ? nivelDesempeno(nodo.promedioConsolidado) : null
  return (
    <div
      className={`min-w-[180px] max-w-[220px] rounded-2xl border bg-card p-4 text-center shadow-sm transition-shadow duration-300 ${
        resaltado
          ? "border-brand ring-4 ring-brand/40"
          : raiz
            ? "border-foreground/30 shadow-md"
            : "border-border"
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
