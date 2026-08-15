// Exportaciones — Excel real y PDF vía impresión del navegador.
//
// El HTML viejo usaba `xlsx` (SheetJS) por CDN para el Excel y `jspdf`
// dibujando celda por celda para el PDF. Acá:
//
//  - Excel: se genera con `exceljs` (encabezado con estilo, columnas
//    con ancho, fila fija). Nota de seguridad: `exceljs` arrastra una
//    versión vieja de `uuid` con un aviso "moderate" (GHSA-w5hq-g745-
//    h8pq) — pero ese hueco solo se dispara si el propio código le
//    pasa un buffer propio a uuid, algo que exceljs no hace en su uso
//    interno. Es un riesgo bajo y acotado, muy distinto a los 2 CVEs
//    "high" y sin parche que tenía `xlsx` (por eso ese sí se descartó
//    del todo, ver commits anteriores).
//  - PDF: función de impresión del navegador (Guardar como PDF),
//    apuntando a un layout con CSS de impresión dedicado, en vez de
//    replicar a mano el dibujo de celdas de jsPDF de las 9 páginas
//    viejas — eso sí sería varios días de trabajo por poco valor real.
//
// `exceljs` se importa de forma diferida (dynamic import) dentro de
// exportarExcel: es una librería pesada (~900KB) usada solo por el
// admin, una vez que hace clic en "Exportar Excel" — no tiene sentido
// que la descargue también un empleado llenando el formulario desde
// el celular. Sin esto, el bundle principal casi se duplicaba.

export function descargarInformePDF() {
  window.print()
}

function descargarBlob(blob: Blob, nombreArchivo: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nombreArchivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export type ColumnaExcel = { header: string; key: string; width?: number }

export async function exportarExcel(
  nombreArchivo: string,
  hoja: string,
  columnas: ColumnaExcel[],
  filas: Record<string, unknown>[]
) {
  const { default: ExcelJS } = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "SISDEC"
  workbook.created = new Date()

  const sheet = workbook.addWorksheet(hoja, {
    views: [{ state: "frozen", ySplit: 1 }],
  })
  sheet.columns = columnas.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 22 }))
  sheet.addRows(filas)

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } }
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A1F2A" } }
  headerRow.alignment = { vertical: "middle" }
  headerRow.height = 22

  sheet.eachRow((row, i) => {
    row.eachCell((cell) => {
      cell.border = { bottom: { style: "thin", color: { argb: "FFE2E2E2" } } }
      if (i > 1) cell.alignment = { vertical: "middle" }
    })
  })

  const buffer = await workbook.xlsx.writeBuffer()
  descargarBlob(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    nombreArchivo
  )
}

/** Respaldo simple sin librería, por si algún día hace falta CSV puro. */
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

  descargarBlob(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }), nombreArchivo)
}
