import api from '@/services/api'

export type FiltrosDashboard = {
  desde: string
  hasta: string
  escuela: string
  linea: string
  fase: string
}
export type TipoReporte =
  | 'expedientes'
  | 'revisiones'
  | 'historial'
  | 'atrasos'
  | 'plazos'
  | 'jurados'
  | 'asesores'
export type FilaReporte = Record<string, string | number | null>
export type GrupoGrafico = { nombre: string; valor: number }
export type JuradoDashboard = {
  id_docente: number
  docente: string
  asignaciones: number
  en_revision: number
  total_aprobados: number
  sin_revision: number
  por_responder: number
  espera_alumno: number
  aprobados: number
  revisiones_cerradas: number
  en_plazo: number
  cumplimiento: number | null
  dias_atraso: number
  alerta: string
}
export type AsesorDashboard = {
  id_docente: number
  docente: string
  procesos: number
  expedientes: number
  proyectos: number
  tesis: number
}
export type ResumenDashboard = {
  corte: string
  metricas: Record<
    | 'expedientes'
    | 'procesos'
    | 'movimientos'
    | 'plazos_abiertos'
    | 'sin_revision'
    | 'por_responder'
    | 'espera_alumno'
    | 'aprobados',
    number
  >
  alertas: { nivel: string; valor: number }[]
  cobertura: { desde: string | null; hasta: string | null }
  graficos: {
    meses: { mes: string; registros: number; movimientos: number }[]
    estados: GrupoGrafico[]
    escuelas: GrupoGrafico[]
    lineas: GrupoGrafico[]
    observaciones: GrupoGrafico[]
  }
  jurados: JuradoDashboard[]
  asesores: AsesorDashboard[]
  opciones: { escuelas: { id: number; nombre: string }[]; lineas: { id: number; nombre: string }[] }
}
export type ReporteDashboard = {
  columnas: { clave: string; etiqueta: string }[]
  filas: FilaReporte[]
  total: number
  pagina: number
  por_pagina: number
  corte: string
}

export function parametrosDashboard(filtros: FiltrosDashboard) {
  return Object.fromEntries(Object.entries(filtros).filter(([, valor]) => valor !== ''))
}

export async function descargarReporteUdi(params: Record<string, string | number>) {
  const { data } = await api.get<Blob>('/udi/dashboard/reporte', {
    params: { ...params, formato: 'csv' },
    responseType: 'blob',
  })
  const url = URL.createObjectURL(data)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `udi-${params.reporte}-${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())}.csv`
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
