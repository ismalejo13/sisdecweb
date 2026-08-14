import { useEffect, useState } from "react"
import { PageShell } from "@/components/shared/page-shell"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAuth } from "@/features/auth/auth-context"
import { useEmpresasConEstadisticas, useKpis } from "@/features/empresas/api"
import { EmpresasTable } from "@/features/empresas/empresas-table"
import {
  NuevaEmpresaDialog,
  useNuevaEmpresaDialog,
} from "@/features/empresas/nueva-empresa-dialog"
import { ComingSoon } from "@/components/shared/coming-soon"
import { useEmpleadosDeEmpresa } from "@/features/empleados/api"
import { RankingTable } from "@/features/empleados/ranking-table"
import { Organigrama } from "@/features/empleados/organigrama"
import { VincularJefePanel } from "@/features/empleados/vincular-jefe-panel"
import { CompetenciasPanel } from "@/features/competencias/competencias-panel"
import { exportarCSV } from "@/lib/export"

export function DashboardPage() {
  const { signOut } = useAuth()
  const nuevaEmpresa = useNuevaEmpresaDialog()
  const kpis = useKpis()
  const empresas = useEmpresasConEstadisticas()

  return (
    <PageShell
      title="SISDEC · Admin"
      subtitle="Panel de administración"
      pill="Administrador"
      actions={
        <Button variant="outline" size="sm" onClick={() => signOut()}>
          Salir
        </Button>
      }
    >
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Empresas" value={kpis.data?.total_empresas} icon="🏢" />
        <Kpi
          label="Evaluaciones"
          value={kpis.data?.total_evaluaciones}
          icon="📋"
        />
        <Kpi
          label="Promedio global"
          value={
            kpis.data?.promedio_global != null
              ? Number(kpis.data.promedio_global).toFixed(1)
              : undefined
          }
          icon="📊"
        />
        <Kpi
          label="Comportamientos"
          value={kpis.data?.total_evaluaciones_comportamientos}
          icon="🧩"
        />
      </div>

      <Tabs defaultValue="empresas" className="mb-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="empresas">🏢 Empresas</TabsTrigger>
            <TabsTrigger value="evaluaciones">📋 Evaluaciones</TabsTrigger>
          </TabsList>
          <Button onClick={() => nuevaEmpresa.setOpen(true)}>
            + Nueva empresa
          </Button>
        </div>

        <TabsContent value="empresas">
          {empresas.isLoading && (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          )}
          {empresas.isError && (
            <p className="text-sm text-destructive">
              Error al cargar empresas: {(empresas.error as Error).message}
            </p>
          )}
          {empresas.data && empresas.data.length === 0 && (
            <ComingSoon
              emoji="🏢"
              title="Todavía no hay empresas"
              description="Crea la primera empresa con el botón de arriba."
              fase="Empieza aquí"
            />
          )}
          {empresas.data && empresas.data.length > 0 && (
            <>
              <div className="mb-3 flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    exportarCSV(
                      "empresas-sisdec.csv",
                      empresas.data.map((e) => ({
                        Empresa: e.nombre,
                        RUC: e.ruc ?? "",
                        Ciudad: e.ciudad ?? "",
                        Responsable: e.responsable ?? "",
                        Evaluados: e.totalEmpleadosEvaluados,
                        Promedio: e.promedioEmpresa?.toFixed(1) ?? "",
                        Aprobados: e.aprobados,
                        Reprobados: e.reprobados,
                      }))
                    )
                  }
                >
                  ⬇ Exportar CSV
                </Button>
              </div>
              <EmpresasTable empresas={empresas.data} />
            </>
          )}
        </TabsContent>

        <TabsContent value="evaluaciones">
          <EvaluacionesTab
            empresas={(empresas.data ?? []).map((e) => ({ id: e.id, nombre: e.nombre }))}
          />
        </TabsContent>
      </Tabs>

      <NuevaEmpresaDialog
        open={nuevaEmpresa.open}
        onOpenChange={nuevaEmpresa.setOpen}
      />
    </PageShell>
  )
}

function EvaluacionesTab({
  empresas,
}: {
  empresas: { id: string; nombre: string }[]
}) {
  const [empresaId, setEmpresaId] = useState<string | null>(null)

  useEffect(() => {
    if (!empresaId && empresas.length) setEmpresaId(empresas[0].id)
  }, [empresas, empresaId])

  const empleados = useEmpleadosDeEmpresa(empresaId)

  if (!empresas.length) {
    return (
      <ComingSoon
        emoji="📋"
        title="Todavía no hay empresas"
        description="Crea una empresa primero desde el tab Empresas."
        fase="Empieza aquí"
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Select value={empresaId ?? undefined} onValueChange={setEmpresaId}>
          <SelectTrigger>
            <SelectValue placeholder="Selecciona una empresa" />
          </SelectTrigger>
          <SelectContent>
            {empresas.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {empleados.isLoading && (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}
      {empleados.isError && (
        <p className="text-sm text-destructive">
          Error al cargar empleados: {(empleados.error as Error).message}
        </p>
      )}
      {empleados.data && (
        <>
          <VincularJefePanel empleados={empleados.data} />

          <div>
            <h3 className="mb-2 font-heading text-lg text-foreground">
              Ranking consolidado
            </h3>
            <RankingTable empleados={empleados.data} />
          </div>

          {empresaId && <CompetenciasPanel empresaId={empresaId} />}

          <div>
            <h3 className="mb-2 font-heading text-lg text-foreground">
              Organigrama
            </h3>
            <div className="rounded-2xl border border-border bg-card p-5">
              <Organigrama empleados={empleados.data} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Kpi({
  label,
  value,
  icon,
}: {
  label: string
  value: number | string | null | undefined
  icon: string
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand-border bg-brand-soft text-lg">
        {icon}
      </div>
      <div>
        <div className="text-xl font-semibold text-foreground">
          {value ?? "—"}
        </div>
        <div className="text-[0.68rem] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
      </div>
    </div>
  )
}
