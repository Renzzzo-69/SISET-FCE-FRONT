import type { ExpedienteDetalle, ObservacionDocumentaria } from '@/types/api'

export const devolucionDecanatura = 'expediente_devuelto_al_tesista_por_decanatura'

export function obtenerObservacionesDecanatura(detalle: ExpedienteDetalle | null) {
  const historial = detalle?.historial ?? []
  const devoluciones = historial
    .filter((evento) => evento.accion_realizada === devolucionDecanatura)
    .sort((a, b) => a.id_historial - b.id_historial)
  return devoluciones.map((evento, indice) => {
    const subsanacion = historial.find(
      (item) =>
        item.accion_realizada === `subsanacion_decanatura_presentada:${evento.id_historial}`,
    )
    const vigente =
      indice === devoluciones.length - 1 &&
      detalle?.etapa_actual?.codigo === 'registro_expediente_digital'
    const estado: ObservacionDocumentaria['estado'] =
      vigente && subsanacion && detalle?.estado_actual?.codigo === 'pendiente_derivacion'
        ? 'en_subsanacion'
        : vigente && !subsanacion && detalle?.estado_actual?.codigo === 'observado'
          ? 'pendiente'
          : 'cerrada'
    return { evento, subsanacion, estado, numeroRonda: indice + 1 }
  })
}
