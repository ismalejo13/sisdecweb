/**
 * parsearFunciones
 * ----------------
 * Convierte texto en bruto (pegado desde Word, Excel, PDF, etc.) en un
 * array de strings limpios, uno por funcion. Detecta automaticamente el
 * separador mas apropiado para el texto dado.
 *
 * Orden de deteccion:
 *  1. Numeracion explicita al inicio de linea (ej: "1.", "2)", "- ", "* ")
 *  2. Lineas nuevas (\n) si hay 2 o mas lineas con contenido
 *  3. Punto y coma (;) si hay 2 o mas partes
 *  4. Si ninguno aplica -> devuelve el texto completo como una sola funcion
 *
 * La funcion es pura: sin efectos secundarios, facil de testear.
 */
export function parsearFunciones(texto: string): string[] {
  const raw = texto.trim()
  if (!raw) return []

  // Patron de numeracion al inicio de cada "item"
  // Cubre: "1.", "2)", "- ", "* ", "· ", bullet unicode
  const patronNumerado = /(?:^|\n)\s*(?:\d+[.)]\s*|[-•*·]\s+)/g
  const matchesNumerados = [...raw.matchAll(patronNumerado)]

  if (matchesNumerados.length >= 2) {
    const partes: string[] = []
    const indices = matchesNumerados.map((m) => m.index!)
    for (let i = 0; i < indices.length; i++) {
      const inicio = indices[i]
      const fin = i + 1 < indices.length ? indices[i + 1] : raw.length
      const fragmento = raw
        .slice(inicio, fin)
        .replace(/^\s*(?:\d+[.)]\s*|[-•*·]\s+)/, "")
        .trim()
      if (fragmento) partes.push(fragmento)
    }
    return partes
  }

  // Sin numeracion — intentar separar por lineas
  const lineas = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (lineas.length >= 2) return lineas

  // Intentar punto y coma
  const porPuntoYComa = raw
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)

  if (porPuntoYComa.length >= 2) return porPuntoYComa

  // Texto plano sin separadores detectables → una sola funcion
  return [raw]
}
