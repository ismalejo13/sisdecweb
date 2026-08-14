// Escalas de calificación compartidas entre autoevaluación y el flujo
// del evaluador (jefe/colaborador) — antes vivían duplicadas en varios
// de los HTML viejos.

export const OPCIONES_FRECUENCIA = [
  { v: 1, l: "Otra (bi/trim/sem)" },
  { v: 2, l: "Mensual" },
  { v: 3, l: "Quincenal" },
  { v: 4, l: "Semanal" },
  { v: 5, l: "Diaria" },
]

export const OPCIONES_CONSECUENCIA = [
  { v: 1, l: "Sin trascendencia" },
  { v: 2, l: "Menores (mismo puesto)" },
  { v: 3, l: "Considerables (otros)" },
  { v: 4, l: "Graves (área/proceso)" },
  { v: 5, l: "Muy graves (toda org.)" },
]

export const OPCIONES_COMPLEJIDAD = [
  { v: 1, l: "Mínima" },
  { v: 2, l: "Baja" },
  { v: 3, l: "Moderada" },
  { v: 4, l: "Compleja" },
  { v: 5, l: "Muy compleja" },
]

export const ESCALA_DESEMPENO = [
  { v: 2, l: "No cumple" },
  { v: 4, l: "Regular" },
  { v: 6, l: "Bien" },
  { v: 8, l: "Excelente" },
  { v: 10, l: "Supera" },
]
