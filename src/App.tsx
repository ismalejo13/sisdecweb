import { Navigate, Route, Routes } from "react-router-dom"
import { LoginPage } from "@/app/admin/login-page"
import { DashboardPage } from "@/app/admin/dashboard-page"
import { FormularioPage } from "@/app/empleado/formulario-page"
import { AutoevaluacionPage } from "@/app/empleado/autoevaluacion-page"
import { EvaluadorPage } from "@/app/evaluador/evaluador-page"
import { IndicadoresPage } from "@/app/indicadores/indicadores-page"
import { CalificacionPage } from "@/app/calificacion/calificacion-page"
import { InformePage } from "@/app/informe/informe-page"
import { NotFoundPage } from "@/app/not-found-page"
import { ProtectedRoute } from "@/features/auth/protected-route"

// Rutas de la app nueva. Los módulos públicos (formulario, autoevaluacion,
// evaluador, informe) siguen recibiendo la empresa por query string
// (?empresa=TOKEN) igual que las páginas HTML actuales, para que los
// links ya compartidos con clientes sigan teniendo la misma forma
// cuando se haga el corte en la Fase 6.
function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin" replace />} />
      <Route path="/admin/login" element={<LoginPage />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route path="/formulario" element={<FormularioPage />} />
      <Route path="/autoevaluacion" element={<AutoevaluacionPage />} />
      <Route path="/calificacion" element={<CalificacionPage />} />
      <Route path="/evaluador" element={<EvaluadorPage />} />
      <Route path="/indicadores" element={<IndicadoresPage />} />
      <Route path="/informe" element={<InformePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default App
