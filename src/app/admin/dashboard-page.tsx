import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import type { LucideIcon } from "lucide-react"
import { Building2, ClipboardList, BarChart3, Puzzle, Download, Plus, TrendingUp } from "lucide-react"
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
import { ResultadosComportamientosPanel } from "@/features/competencias/resultados-comportamientos-panel"
import { CargosFuncionesPanel } from "@/features/cargos/cargos-funciones-panel"
import { PromocionesPanel } from "@/features/promociones/promociones-panel"
import { AsistentePanel } from "@/features/asistente/asistente-panel"
import { exportarExcel } from "@/lib/export"

export function DashboardPage() {
  const { signOut } = useAuth()
  const nuevaEmpresa = useNuevaEmpresaDialog()
  const kpis = useKpis()
  const empresas = useEmpresasConEstadisticas()
  // Se levanta acá (no adentro de EvaluacionesTab) para que el
  // Asistente tenga el detalle de empleados de la empresa que se está
  // mirando, sin importar en qué tab esté parado el admin, y para que
  // la conversación del asistente no se reinicie al cambiar de tab.
  const [empresaSelId, setEmpresaSelId] = useState<string | null>(null)
  const empleadosSel = useEmpleadosDeEmpresa(empresaSelId)
  const empresaSelNombre = empresas.data?.find((e) => e.id === empresaSelId)?.nombre

  const [activeTab, setActiveTab] = useState("empresas")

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
        <Kpi 
          label="Empresas" 
          value={kpis.data?.total_empresas} 
          icon={Building2} 
          onClick={() => setActiveTab("empresas")} 
        />
        <Kpi
          label="Evaluaciones"
          value={kpis.data?.total_evaluaciones}
          icon={ClipboardList}
          onClick={() => setActiveTab("evaluaciones")}
        />
        <Kpi
          label="Promedio global"
          value={
            kpis.data?.promedio_global != null
              ? Number(kpis.data.promedio_global).toFixed(1)
              : undefined
          }
          icon={BarChart3}
        />
        <Kpi
          label="Comportamientos"
          value={kpis.data?.total_evaluaciones_comportamientos}
          icon={Puzzle}
          onClick={() => setActiveTab("competencias")}
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-4">
        {/* flex-wrap: en mobile, TabsList (227px) + botón (148px, no
            encoge — todos los <Button> traen shrink-0) no entran en una
            sola fila de ~358px de ancho útil. Sin wrap, la fila entera
            se salía del contenedor y arrastraba scroll horizontal a
            toda la página (nada en PageShell tenía overflow para
            contenerlo). Con wrap, el botón simplemente baja a su propia
            línea en pantallas chicas. */}
        <div className="mb-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <TabsList className="w-full justify-start overflow-x-auto sm:w-auto [&::-webkit-scrollbar]:hidden">
            <TabsTrigger value="empresas" className="shrink-0">
              <Building2 className="size-4" /> Gestionar Empresas
            </TabsTrigger>
            <TabsTrigger value="evaluaciones" className="shrink-0">
              <ClipboardList className="size-4" /> Ver Evaluaciones
            </TabsTrigger>
            <TabsTrigger value="competencias" className="shrink-0">
              <Puzzle className="size-4" /> Configurar Competencias
            </TabsTrigger>
            <TabsTrigger value="promociones" className="shrink-0">
              <TrendingUp className="size-4" /> Aprobar Promociones
            </TabsTrigger>
          </TabsList>
          <Button onClick={() => nuevaEmpresa.setOpen(true)} className="w-full shrink-0 sm:w-auto">
            <Plus className="size-4" /> Nueva empresa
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
              icon={Building2}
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
                    exportarExcel(
                      "empresas-sisdec.xlsx",
                      "Empresas",
                      [
                        { header: "Empresa", key: "empresa", width: 30 },
                        { header: "RUC", key: "ruc", width: 16 },
                        { header: "Ciudad", key: "ciudad", width: 16 },
                        { header: "Responsable", key: "responsable", width: 24 },
                        { header: "Evaluados", key: "evaluados", width: 12 },
                        { header: "Promedio", key: "promedio", width: 12 },
                        { header: "Aprobados", key: "aprobados", width: 12 },
                        { header: "Reprobados", key: "reprobados", width: 12 },
                      ],
                      empresas.data.map((e) => ({
                        empresa: e.nombre,
                        ruc: e.ruc ?? "",
                        ciudad: e.ciudad ?? "",
                        responsable: e.responsable ?? "",
                        evaluados: e.totalEmpleadosEvaluados,
                        promedio: e.promedioEmpresa?.toFixed(1) ?? "",
                        aprobados: e.aprobados,
                        reprobados: e.reprobados,
                      }))
                    )
                  }
                >
                  <Download className="size-4" /> Exportar Excel
                </Button>
              </div>
              <EmpresasTable empresas={empresas.data} />
            </>
          )}
        </TabsContent>

        <TabsContent value="evaluaciones">
          <EvaluacionesTab
            empresas={(empresas.data ?? []).map((e) => ({
              id: e.id,
              nombre: e.nombre,
              token_acceso: e.token_acceso,
            }))}
            empresaId={empresaSelId}
            onEmpresaIdChange={setEmpresaSelId}
            empleados={empleadosSel}
          />
        </TabsContent>

        <TabsContent value="competencias">
          <CompetenciasTab
            empresas={(empresas.data ?? []).map((e) => ({
              id: e.id,
              nombre: e.nombre,
            }))}
            empresaId={empresaSelId}
            onEmpresaIdChange={setEmpresaSelId}
          />
        </TabsContent>

        <TabsContent value="promociones">
          <PromocionesTab
            empresas={(empresas.data ?? []).map((e) => ({
              id: e.id,
              nombre: e.nombre,
            }))}
            empresaId={empresaSelId}
            onEmpresaIdChange={setEmpresaSelId}
            empleados={empleadosSel}
          />
        </TabsContent>
      </Tabs>

      <NuevaEmpresaDialog
        open={nuevaEmpresa.open}
        onOpenChange={nuevaEmpresa.setOpen}
      />

      <AsistentePanel
        empresas={empresas.data ?? []}
        empresaSeleccionada={
          empresaSelId && empresaSelNombre && empleadosSel.data
            ? { id: empresaSelId, nombre: empresaSelNombre, empleados: empleadosSel.data }
            : null
        }
      />
    </PageShell>
  )
}

function EvaluacionesTab({
  empresas,
  empresaId,
  onEmpresaIdChange,
  empleados,
}: {
  empresas: { id: string; nombre: string; token_acceso: string }[]
  empresaId: string | null
  onEmpresaIdChange: (id: string) => void
  empleados: ReturnType<typeof useEmpleadosDeEmpresa>
}) {
  // Id del empleado a resaltar en el Organigrama cuando se usa "Ver en
  // organigrama" desde el ranking (están en secciones separadas de la
  // misma pantalla). Se limpia con un timeout, no manualmente.
  const [resaltadoId, setResaltadoId] = useState<string | null>(null)
  const organigramaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!empresaId && empresas.length) onEmpresaIdChange(empresas[0].id)
  }, [empresas, empresaId, onEmpresaIdChange])

  function verEnOrganigrama(empleadoId: string) {
    setResaltadoId(empleadoId)
    organigramaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    window.setTimeout(() => setResaltadoId(null), 2500)
  }

  const empresaActual = empresas.find((e) => e.id === empresaId)

  if (!empresas.length) {
    return (
      <ComingSoon
        icon={ClipboardList}
        title="Todavía no hay empresas"
        description="Crea una empresa primero desde el tab Empresas."
        fase="Empieza aquí"
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Select
          value={empresaId ?? undefined}
          onValueChange={(v) => v && onEmpresaIdChange(v)}
          items={Object.fromEntries(empresas.map((e) => [e.id, e.nombre]))}
        >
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
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading text-lg text-foreground">
                Ranking consolidado
              </h3>
              {empresaActual && (
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <Link
                      to={`/informe?empresa=${encodeURIComponent(empresaActual.token_acceso)}&general=1`}
                      target="_blank"
                    />
                  }
                  nativeButton={false}
                >
                  <BarChart3 className="size-3.5" /> Informe general
                </Button>
              )}
            </div>
            <RankingTable
              empleados={empleados.data}
              empresaToken={empresaActual?.token_acceso ?? ""}
              onVerJerarquia={verEnOrganigrama}
            />
          </div>

          <div ref={organigramaRef}>
            <h3 className="mb-2 font-heading text-lg text-foreground">
              Organigrama
            </h3>
            <div className="rounded-2xl border border-border bg-card p-5">
              <Organigrama empleados={empleados.data} resaltadoId={resaltadoId} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function CompetenciasTab({
  empresas,
  empresaId,
  onEmpresaIdChange,
}: {
  empresas: { id: string; nombre: string }[]
  empresaId: string | null
  onEmpresaIdChange: (id: string) => void
}) {
  useEffect(() => {
    if (!empresaId && empresas.length) onEmpresaIdChange(empresas[0].id)
  }, [empresas, empresaId, onEmpresaIdChange])

  if (!empresas.length) {
    return (
      <ComingSoon
        icon={Puzzle}
        title="Todavía no hay empresas"
        description="Crea una empresa primero desde el tab Empresas."
        fase="Empieza aquí"
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Select
          value={empresaId ?? undefined}
          onValueChange={(v) => v && onEmpresaIdChange(v)}
          items={Object.fromEntries(empresas.map((e) => [e.id, e.nombre]))}
        >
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
      {empresaId && <CompetenciasPanel empresaId={empresaId} />}
      {empresaId && <CargosFuncionesPanel empresaId={empresaId} />}
      {empresaId && <ResultadosComportamientosPanel empresaId={empresaId} />}
    </div>
  )
}

function PromocionesTab({
  empresas,
  empresaId,
  onEmpresaIdChange,
  empleados,
}: {
  empresas: { id: string; nombre: string }[]
  empresaId: string | null
  onEmpresaIdChange: (id: string) => void
  empleados: ReturnType<typeof useEmpleadosDeEmpresa>
}) {
  useEffect(() => {
    if (!empresaId && empresas.length) onEmpresaIdChange(empresas[0].id)
  }, [empresas, empresaId, onEmpresaIdChange])

  if (!empresas.length) {
    return (
      <ComingSoon
        icon={TrendingUp}
        title="Todavía no hay empresas"
        description="Crea una empresa primero desde el tab Empresas."
        fase="Empieza aquí"
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Select
          value={empresaId ?? undefined}
          onValueChange={(v) => v && onEmpresaIdChange(v)}
          items={Object.fromEntries(empresas.map((e) => [e.id, e.nombre]))}
        >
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
      {empresaId && (
        <PromocionesPanel
          empresaId={empresaId}
          empleados={(empleados.data ?? []).map((e) => ({
            id: e.id,
            nombre: e.nombre,
            cargo_id: e.cargo_id,
          }))}
        />
      )}
    </div>
  )
}

function Kpi({
  label,
  value,
  icon: Icon,
  onClick,
}: {
  label: string
  value: number | string | null | undefined
  icon: LucideIcon
  onClick?: () => void
}) {
  return (
    <div 
      className={`flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm ${onClick ? "cursor-pointer transition-colors hover:bg-muted/50 active:bg-muted" : ""}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand-border bg-brand-soft">
        <Icon className="size-5 text-brand-foreground" strokeWidth={1.75} />
      </div>
      {/* min-w-0: sin esto, "COMPORTAMIENTOS" (una sola palabra larga,
          sin espacio donde cortar) fuerza el ancho de todo el flex item
          en vez de achicarse — empuja la tarjeta entera y desborda.
          break-words como red de contención si aun achicándose no
          entra: que pase a una segunda línea en vez de salirse. */}
      <div className="min-w-0">
        <div className="text-xl font-semibold text-foreground">
          {value ?? "—"}
        </div>
        <div className="hyphens-auto break-words text-[0.68rem] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
      </div>
    </div>
  )
}
