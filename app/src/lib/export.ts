// Exportaciones sin dependencias externas.
//
// El HTML viejo usaba la librería `xlsx` (SheetJS) por CDN para el
// Excel y `jspdf` dibujando celda por celda para el PDF. Acá:
//  - "Excel" se resuelve con CSV (Excel/Sheets lo abren nativo, sin
//    perder datos) en vez de reinstalar `xlsx`: la versión publicada
//    en npm tiene 2 CVEs sin parche (prototype pollution + ReDoS,
//    GHSA-4r6h-8v6p-xvw6 y GHSA-5pgg-2g8v-p4x9) — SheetJS solo
//    distribuye la versión parchada desde su propio CDN, no en npm.
//    No vale la pena esa dependencia solo para exportar una lista.
//  - "PDF" se resuelve con la función de impresión del navegador
//    (Guardar como PDF), apuntando a un layout con CSS de impresión,
//    en vez de replicar a mano el dibujo de celdas de jsPDF de las 9
//    páginas viejas — eso sí sería several días de trabajo por muy
//    poco valor real.

export function descargarInformePDF() {
  window.print()
}

export function exportarCSV(nombreArchivo: string, filas: Record<string, unknown>[]) {
  if (!filas.length) return
  const columnas = Object.keys(filas[0])
  const escapar = (v: unknown) => {
    const s = String(v ?? "")
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [
    columnas.join(","),
    ...filas.map((fila) => columnas.map((c) => escapar(fila[c])).join(",")),
  ].join("\n")

  // BOM UTF-8 para que Excel detecte tildes/ñ correctamente.
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nombreArchivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
