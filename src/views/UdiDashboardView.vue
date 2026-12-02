<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import axios from 'axios'
import api from '@/services/api'
import {
  descargarReporteUdi,
  parametrosDashboard,
  type FilaReporte,
  type FiltrosDashboard,
  type GrupoGrafico,
  type ReporteDashboard,
  type ResumenDashboard,
  type TipoReporte,
} from '@/services/dashboardUdi'

const vacios = (): FiltrosDashboard => ({
  desde: '',
  hasta: '',
  escuela: '',
  linea: '',
  fase: 'todos',
})
const filtros = reactive(vacios())
const aplicados = ref(vacios())
const resumen = ref<ResumenDashboard | null>(null)
type VistaDashboard = 'resumen' | 'seguimiento' | 'estadisticas' | 'reportes'
const vista = ref<VistaDashboard>('resumen')
const navegacion = ref<HTMLElement | null>(null)
const mostrarColumnas = ref(false)
const desglose = ref('escuelas')
const vistas: { clave: VistaDashboard; nombre: string; icono: string }[] = [
  { clave: 'resumen', nombre: 'Resumen', icono: 'home' },
  { clave: 'seguimiento', nombre: 'Seguimiento', icono: 'fact_check' },
  { clave: 'estadisticas', nombre: 'Estadísticas', icono: 'bar_chart' },
  { clave: 'reportes', nombre: 'Reportes', icono: 'description' },
]
const columnasPrincipales: Record<TipoReporte, string[]> = {
  expedientes: ['codigo', 'tesistas', 'estado', 'fecha_registro'],
  revisiones: ['codigo', 'docente', 'situacion', 'dias_atraso'],
  historial: ['fecha', 'codigo', 'accion', 'responsable'],
  atrasos: ['tesistas', 'asesor', 'vencimiento', 'dias_atraso'],
  plazos: ['codigo', 'actuacion', 'responsable', 'vencimiento', 'resultado'],
  jurados: ['docente', 'en_revision', 'cumplimiento', 'dias_atraso'],
  asesores: ['docente', 'expedientes', 'proyectos', 'tesis'],
}
const reporte = ref<ReporteDashboard | null>(null)
const cargando = ref(true),
  cargandoTabla = ref(false),
  exportando = ref(false)
const error = ref(''),
  errorTabla = ref(''),
  aviso = ref('')
const tipo = ref<TipoReporte>('expedientes'),
  pagina = ref(1)
const buscar = ref(''),
  nivel = ref(''),
  situacion = ref(''),
  orden = ref('')
const docente = ref(''),
  nombreDocente = ref(''),
  estado = ref(''),
  soloVencidos = ref(false)
const tabla = ref<HTMLElement | null>(null),
  dialogo = ref<HTMLDialogElement | null>(null)
const seleccionAviso = ref<FilaReporte | null>(null),
  registrandoAviso = ref(false),
  errorAviso = ref('')
let solicitudResumen: AbortController | undefined, solicitudTabla: AbortController | undefined

const titulos: Record<TipoReporte, string> = {
  expedientes: 'Expedientes y procesos',
  revisiones: 'Revisiones de jurados',
  historial: 'Registro histórico',
  atrasos: 'Tesistas con subsanaciones vencidas',
  plazos: 'Seguimiento de plazos',
  jurados: 'Ranking de jurados',
  asesores: 'Carga de asesores',
}
const ayudaReportes: Record<TipoReporte, string> = {
  expedientes: 'Consulte la situación de cada expediente y abra su detalle cuando lo necesite.',
  revisiones: 'Revise qué jurados deben evaluar y qué observaciones esperan una corrección.',
  historial: 'Consulte las actuaciones por fecha, expediente y responsable.',
  atrasos: 'Tesistas con un plazo de subsanación vencido y todavía pendiente.',
  plazos: 'Consulte quién tiene una actuación pendiente y cuándo debe atenderla.',
  jurados:
    'Compare la atención dentro del plazo. Cada porcentaje muestra cuántas evaluaciones lo sustentan.',
  asesores: 'Consulte los expedientes vinculados a cada asesor y coasesor.',
}
const columnasVisibles = computed(() =>
  (reporte.value?.columnas ?? []).filter(
    (columna) => mostrarColumnas.value || columnasPrincipales[tipo.value].includes(columna.clave),
  ),
)
const totalVencidos = computed(() =>
  (resumen.value?.alertas ?? []).reduce((total, alerta) => total + alerta.valor, 0),
)
const alcance = computed(() =>
  [
    aplicados.value.desde || aplicados.value.hasta
      ? `Registros del ${aplicados.value.desde || 'inicio'} al ${aplicados.value.hasta || 'último registro'}`
      : 'Todo el periodo',
    resumen.value?.opciones.escuelas.find((opcion) => String(opcion.id) === aplicados.value.escuela)
      ?.nombre || 'Todas las escuelas',
    aplicados.value.linea
      ? resumen.value?.opciones.lineas.find((opcion) => String(opcion.id) === aplicados.value.linea)
          ?.nombre
      : null,
    aplicados.value.fase === 'todos'
      ? null
      : aplicados.value.fase === 'tesis'
        ? 'Informe final'
        : 'Proyecto',
  ]
    .filter(Boolean)
    .join(' · '),
)
const etiquetas: Record<string, string> = {
  urgente: 'Urgente',
  critico: 'Crítico',
  alto: 'Alto',
  medio: 'Medio',
  sin_atraso: 'Sin atraso',
  sin_revision: 'Sin revisión',
  por_responder: 'Jurado debe responder',
  espera_alumno: 'Tesista debe subsanar',
  aprobado: 'Aprobado por el jurado',
  cerrado: 'Cerrado',
  proyecto: 'Proyecto',
  tesis: 'Informe final',
  sin_informe: 'Sin informe',
  cumplido: 'Cumplido',
  cancelado: 'Cancelado',
  observado: 'Observado',
}
const colores = ['#40558f', '#008577', '#d59522', '#9c6bc1', '#bd4b61', '#4285a4']
const maxMes = computed(() =>
  Math.max(
    1,
    ...(resumen.value?.graficos.meses ?? []).flatMap((m) => [m.registros, m.movimientos]),
  ),
)
const totalEstados = computed(() =>
  (resumen.value?.graficos.estados ?? []).reduce((n, e) => n + e.valor, 0),
)
const donut = computed(() => {
  let anterior = 0
  const tramos = (resumen.value?.graficos.estados ?? []).map((e, i) => {
    const fin = anterior + (e.valor / Math.max(1, totalEstados.value)) * 100
    const tramo = `${colores[i % colores.length]} ${anterior}% ${fin}%`
    anterior = fin
    return tramo
  })
  return tramos.length ? `conic-gradient(${tramos.join(',')})` : '#e9ecf4'
})
const paginas = computed(() => Math.max(1, Math.ceil((reporte.value?.total ?? 0) / 15)))
const rangos = computed(() => ({
  inicio: (pagina.value - 1) * 15 + 1,
  fin: Math.min(pagina.value * 15, reporte.value?.total ?? 0),
}))
const bloquesBarras = computed(() => [
  {
    titulo: 'Expedientes por escuela',
    unidad: 'Expedientes únicos',
    filas: resumen.value?.graficos.escuelas ?? [],
    clase: 'escuelas',
  },
  {
    titulo: 'Procesos por línea de investigación',
    unidad: 'Proyecto e informe final se cuentan por separado',
    filas: resumen.value?.graficos.lineas ?? [],
    clase: 'lineas',
  },
  {
    titulo: 'Requisitos con observaciones',
    unidad: 'Evaluaciones observadas o no presentadas · todas las rondas',
    filas: resumen.value?.graficos.observaciones ?? [],
    clase: 'observaciones',
  },
])
function ancho(valor: number, filas: GrupoGrafico[]) {
  return `${(valor / Math.max(1, ...filas.map((f) => Number(f.valor)))) * 100}%`
}
function fecha(valor: string | number | null | undefined, hora = false) {
  if (!valor) return 'Sin registro'
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(hora ? ({ hour: '2-digit', minute: '2-digit' } as const) : {}),
  }).format(new Date(String(valor)))
}
function mes(valor: string) {
  return new Intl.DateTimeFormat('es-PE', {
    month: 'short',
    year: '2-digit',
    timeZone: 'America/Lima',
  }).format(new Date(`${valor}-15T12:00:00-05:00`))
}
function celda(clave: string, valor: string | number | null | undefined) {
  if (clave === 'cumplimiento' && (valor === null || valor === undefined)) return 'Sin muestra'
  if (clave === 'resultado' && !valor) return 'Pendiente'
  if (clave === 'dias_atraso')
    return Number(valor) > 0 ? valor + (Number(valor) === 1 ? ' día' : ' días') : 'Sin atraso'
  if (valor === null || valor === undefined || valor === '') return 'Sin registro'
  if (
    ['fecha', 'fecha_registro', 'inicio', 'vencimiento', 'cierre', 'ultima_revision'].includes(
      clave,
    )
  )
    return fecha(valor, true)
  if (clave === 'cumplimiento') return `${valor}%`
  if (clave === 'accion') {
    const texto = String(valor).replace(/:\d+$/, '').replaceAll('_', ' ')
    return texto.charAt(0).toUpperCase() + texto.slice(1)
  }
  return etiquetas[String(valor)] ?? valor
}
function etiquetaColumna(clave: string, original: string) {
  return (
    (
      {
        dias_atraso: 'Días de atraso',
        cumplimiento: 'Atención en plazo',
        en_revision: 'Por revisar',
        fecha_registro: 'Fecha de registro',
      } as Record<string, string>
    )[clave] ?? original
  )
}
function mensajeError(causa: unknown) {
  if (axios.isAxiosError(causa)) {
    if (causa.response?.status === 401) return 'La sesión expiró. Inicie sesión nuevamente.'
    if (causa.response?.status === 403) return 'No tiene autorización para consultar este módulo.'
    return causa.response?.data?.message ?? 'No se pudo completar la consulta. Intente nuevamente.'
  }
  return 'No se pudo conectar con el sistema. Intente nuevamente.'
}
function parametrosReporte(): Record<string, string | number> {
  return {
    ...parametrosDashboard(aplicados.value),
    reporte: tipo.value,
    pagina: pagina.value,
    por_pagina: 15,
    ...(buscar.value.trim() ? { buscar: buscar.value.trim() } : {}),
    ...(nivel.value ? { nivel: nivel.value } : {}),
    ...(situacion.value ? { situacion: situacion.value } : {}),
    ...(docente.value ? { docente: docente.value } : {}),
    ...(estado.value ? { estado: estado.value } : {}),
    ...(orden.value ? { orden: orden.value } : {}),
    ...(soloVencidos.value ? { solo_vencidos: 1 } : {}),
  }
}
async function cargarResumen() {
  solicitudResumen?.abort()
  const solicitud = new AbortController()
  solicitudResumen = solicitud
  cargando.value = true
  error.value = ''
  try {
    const { data } = await api.get<ResumenDashboard>('/udi/dashboard', {
      params: parametrosDashboard(aplicados.value),
      signal: solicitud.signal,
    })
    resumen.value = data
  } catch (causa) {
    if (!solicitud.signal.aborted) {
      resumen.value = null
      error.value = mensajeError(causa)
    }
  } finally {
    if (!solicitud.signal.aborted) cargando.value = false
  }
}
async function cargarTabla() {
  solicitudTabla?.abort()
  const solicitud = new AbortController()
  solicitudTabla = solicitud
  cargandoTabla.value = true
  errorTabla.value = ''
  try {
    const { data } = await api.get<ReporteDashboard>('/udi/dashboard/reporte', {
      params: parametrosReporte(),
      signal: solicitud.signal,
    })
    reporte.value = data
  } catch (causa) {
    if (!solicitud.signal.aborted) {
      reporte.value = null
      errorTabla.value = mensajeError(causa)
    }
  } finally {
    if (!solicitud.signal.aborted) cargandoTabla.value = false
  }
}
function limpiarDetalle() {
  buscar.value = ''
  nivel.value = ''
  situacion.value = ''
  docente.value = ''
  nombreDocente.value = ''
  estado.value = ''
  orden.value = ''
  soloVencidos.value = false
  pagina.value = 1
}
async function quitarFiltroDetalle() {
  limpiarDetalle()
  await cargarTabla()
}
async function aplicar() {
  aplicados.value = { ...filtros }
  limpiarDetalle()
  solicitudTabla?.abort()
  reporte.value = null
  cargandoTabla.value = false
  await Promise.all([
    cargarResumen(),
    ...(vista.value === 'seguimiento' || vista.value === 'reportes' ? [cargarTabla()] : []),
  ])
}
async function limpiar() {
  Object.assign(filtros, vacios())
  await aplicar()
}
async function abrirReporte(
  nuevo: TipoReporte,
  filtro: {
    docente?: number
    nombre?: string
    situacion?: string
    nivel?: string
    estado?: string
    vencidos?: boolean
  } = {},
  destino: 'seguimiento' | 'reportes' = nuevo === 'historial' || nuevo === 'expedientes'
    ? 'reportes'
    : 'seguimiento',
) {
  vista.value = destino
  tipo.value = nuevo
  reporte.value = null
  mostrarColumnas.value = false
  limpiarDetalle()
  docente.value = filtro.docente ? String(filtro.docente) : ''
  nombreDocente.value = filtro.nombre ?? ''
  situacion.value = filtro.situacion ?? ''
  nivel.value = filtro.nivel ?? ''
  estado.value = filtro.estado ?? ''
  soloVencidos.value = filtro.vencidos ?? false
  if (nuevo === 'atrasos' || filtro.vencidos) orden.value = 'atraso'
  await nextTick()
  navegacion.value?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'nearest',
  })
  await cargarTabla()
}
async function cambiarVista(nueva: VistaDashboard) {
  if (vista.value === nueva) return
  if (nueva === 'seguimiento' || nueva === 'reportes') {
    await abrirReporte(nueva === 'seguimiento' ? 'atrasos' : 'expedientes', {}, nueva)
  } else {
    vista.value = nueva
  }
}
async function cambiarTipo() {
  await abrirReporte(tipo.value, {}, vista.value === 'seguimiento' ? 'seguimiento' : 'reportes')
}
async function cambiarPagina(nueva: number) {
  pagina.value = nueva
  await cargarTabla()
}
async function filtrarTabla() {
  pagina.value = 1
  await cargarTabla()
}
async function exportar() {
  exportando.value = true
  errorTabla.value = ''
  try {
    await descargarReporteUdi(parametrosReporte())
  } catch (causa) {
    errorTabla.value = mensajeError(causa)
  } finally {
    exportando.value = false
  }
}
function imprimir() {
  window.print()
}
function prepararAviso(fila: FilaReporte) {
  seleccionAviso.value = fila
  errorAviso.value = ''
  dialogo.value?.showModal()
}
async function registrarAviso() {
  if (!seleccionAviso.value || registrandoAviso.value) return
  registrandoAviso.value = true
  try {
    const { data } = await api.post<{ message: string }>(
      `/udi/dashboard/plazos/${seleccionAviso.value.id_plazo}/aviso`,
      { confirmar: true },
    )
    aviso.value = data.message
    dialogo.value?.close()
  } catch (causa) {
    errorAviso.value = mensajeError(causa)
  } finally {
    registrandoAviso.value = false
  }
}
onMounted(() => {
  void cargarResumen()
})
onBeforeUnmount(() => {
  solicitudResumen?.abort()
  solicitudTabla?.abort()
})
</script>

<template>
  <div class="dashboard-udi">
    <header class="module-title no-print">
      <div>
        <span class="eyebrow">DASHBOARD Y REPORTES · UDI</span>
        <h1>Seguimiento de tesis</h1>
        <p>Revise los pendientes y encuentre la información que necesita.</p>
      </div>
      <button class="button secondary" type="button" :disabled="cargando" @click="aplicar">
        <span class="material-symbols-outlined" aria-hidden="true">refresh</span
        >{{ cargando ? 'Actualizando…' : 'Actualizar' }}
      </button>
    </header>

    <nav ref="navegacion" class="section-navigation no-print" aria-label="Secciones del dashboard">
      <button
        v-for="opcion in vistas"
        :key="opcion.clave"
        type="button"
        :aria-pressed="vista === opcion.clave"
        :class="{ active: vista === opcion.clave }"
        @click="cambiarVista(opcion.clave)"
      >
        <span class="material-symbols-outlined" aria-hidden="true">{{ opcion.icono }}</span
        >{{ opcion.nombre }}
      </button>
    </nav>

    <details class="filter-panel no-print">
      <summary>
        <span class="filter-label"
          ><span class="material-symbols-outlined" aria-hidden="true">tune</span>Filtrar
          información</span
        ><span class="filter-description">{{ alcance }}</span>
      </summary>
      <form class="filters" @submit.prevent="aplicar">
        <p class="filter-note">Las fechas seleccionan cuándo se registró el expediente.</p>
        <label
          >Registrados desde<input
            v-model="filtros.desde"
            type="date"
            :max="filtros.hasta || undefined"
        /></label>
        <label
          >Registrados hasta<input
            v-model="filtros.hasta"
            type="date"
            :min="filtros.desde || undefined"
        /></label>
        <label
          >Escuela<select v-model="filtros.escuela">
            <option value="">Todas las escuelas</option>
            <option
              v-for="opcion in resumen?.opciones.escuelas"
              :key="opcion.id"
              :value="String(opcion.id)"
            >
              {{ opcion.nombre }}
            </option>
          </select></label
        >
        <label
          >Línea de investigación<select v-model="filtros.linea">
            <option value="">Todas las líneas</option>
            <option
              v-for="opcion in resumen?.opciones.lineas"
              :key="opcion.id"
              :value="String(opcion.id)"
            >
              {{ opcion.nombre }}
            </option>
          </select></label
        >
        <label
          >Fase<select v-model="filtros.fase">
            <option value="todos">Proyecto e informe final</option>
            <option value="proyecto">Proyecto</option>
            <option value="tesis">Informe final</option>
          </select></label
        >
        <div class="filter-actions">
          <button class="button primary" type="submit">Aplicar filtros</button
          ><button class="button quiet" type="button" @click="limpiar">Restablecer</button>
        </div>
      </form>
    </details>

    <p v-if="cargando" class="notice no-print" role="status">Consultando la información…</p>
    <div v-else-if="error" class="notice error no-print" role="alert">
      {{ error }} <button class="text-link" type="button" @click="aplicar">Reintentar</button>
    </div>

    <section
      v-if="vista === 'resumen' && resumen && !cargando"
      class="summary-view no-print"
      aria-labelledby="summary-title"
    >
      <div class="welcome-panel" :class="{ 'has-pending': totalVencidos > 0 }">
        <span class="welcome-icon material-symbols-outlined" aria-hidden="true">{{
          totalVencidos ? 'pending_actions' : 'task_alt'
        }}</span>
        <div>
          <span class="eyebrow">VISTA GENERAL</span>
          <h2 id="summary-title">
            {{
              totalVencidos
                ? 'Hay ' +
                  totalVencidos +
                  (totalVencidos === 1
                    ? ' actuación vencida por revisar'
                    : ' actuaciones vencidas por revisar')
                : 'No hay actuaciones vencidas registradas'
            }}
          </h2>
          <p>
            Seguimiento de
            <strong
              >{{ resumen.metricas.expedientes }}
              {{ resumen.metricas.expedientes === 1 ? 'expediente' : 'expedientes' }}</strong
            >
            · {{ resumen.metricas.plazos_abiertos }}
            {{ resumen.metricas.plazos_abiertos === 1 ? 'plazo abierto' : 'plazos abiertos' }}.
          </p>
        </div>
        <button
          v-if="totalVencidos"
          type="button"
          class="button primary"
          @click="abrirReporte('plazos', { vencidos: true })"
        >
          Revisar vencimientos
        </button>
      </div>

      <div class="summary-columns">
        <section class="surface" aria-labelledby="pending-title">
          <div class="section-heading">
            <h2 id="pending-title">Qué necesita atención</h2>
            <p>Elija un pendiente para ver a quién corresponde.</p>
          </div>
          <div class="task-list">
            <button
              type="button"
              class="task-row"
              @click="abrirReporte('revisiones', { situacion: 'sin_revision' })"
            >
              <span class="task-icon material-symbols-outlined" aria-hidden="true">rate_review</span
              ><span class="task-copy"
                ><strong>Revisiones por iniciar</strong
                ><small>{{
                  resumen.metricas.sin_revision
                    ? 'Asignaciones de jurado sin una revisión registrada.'
                    : 'No hay revisiones por iniciar registradas.'
                }}</small></span
              ><span v-if="resumen.metricas.sin_revision" class="task-count">{{
                resumen.metricas.sin_revision
              }}</span
              ><span class="material-symbols-outlined row-arrow" aria-hidden="true"
                >chevron_right</span
              >
            </button>
            <button
              type="button"
              class="task-row"
              @click="abrirReporte('revisiones', { situacion: 'por_responder' })"
            >
              <span class="task-icon material-symbols-outlined" aria-hidden="true"
                >quick_reference_all</span
              ><span class="task-copy"
                ><strong>Respuestas de jurados</strong
                ><small>{{
                  resumen.metricas.por_responder
                    ? 'Hay correcciones que necesitan respuesta del jurado.'
                    : 'No hay respuestas de jurado pendientes registradas.'
                }}</small></span
              ><span v-if="resumen.metricas.por_responder" class="task-count">{{
                resumen.metricas.por_responder
              }}</span
              ><span class="material-symbols-outlined row-arrow" aria-hidden="true"
                >chevron_right</span
              >
            </button>
            <button
              type="button"
              class="task-row"
              @click="abrirReporte('revisiones', { situacion: 'espera_alumno' })"
            >
              <span class="task-icon material-symbols-outlined" aria-hidden="true">edit_note</span
              ><span class="task-copy"
                ><strong>Subsanaciones de tesistas</strong
                ><small>{{
                  resumen.metricas.espera_alumno
                    ? 'Observaciones de jurado que esperan una corrección.'
                    : 'No hay correcciones de jurado pendientes del tesista.'
                }}</small></span
              ><span v-if="resumen.metricas.espera_alumno" class="task-count">{{
                resumen.metricas.espera_alumno
              }}</span
              ><span class="material-symbols-outlined row-arrow" aria-hidden="true"
                >chevron_right</span
              >
            </button>
          </div>
        </section>
        <section class="surface quick-links" aria-labelledby="consult-title">
          <div class="section-heading">
            <h2 id="consult-title">Consultas frecuentes</h2>
            <p>Acceda directamente a lo que necesita.</p>
          </div>
          <button type="button" class="quick-link" @click="abrirReporte('expedientes')">
            <span class="material-symbols-outlined" aria-hidden="true">folder_open</span
            ><span>Buscar un expediente</span><span aria-hidden="true">↗</span>
          </button>
          <button type="button" class="quick-link" @click="abrirReporte('jurados')">
            <span class="material-symbols-outlined" aria-hidden="true">groups</span
            ><span>Consultar jurados y su atención</span><span aria-hidden="true">↗</span>
          </button>
          <button type="button" class="quick-link" @click="abrirReporte('asesores')">
            <span class="material-symbols-outlined" aria-hidden="true">school</span
            ><span>Ver asesores y asesorados</span><span aria-hidden="true">↗</span>
          </button>
          <button type="button" class="quick-link" @click="abrirReporte('historial')">
            <span class="material-symbols-outlined" aria-hidden="true">history</span
            ><span>Consultar el historial</span><span aria-hidden="true">↗</span>
          </button>
        </section>
      </div>
      <p class="updated-at">Actualizado {{ fecha(resumen.corte, true) }} · hora de Lima.</p>
    </section>

    <section
      v-if="vista === 'estadisticas' && resumen && !cargando"
      class="statistics-view no-print"
      aria-labelledby="statistics-title"
    >
      <div class="section-heading">
        <h2 id="statistics-title">Estadísticas del trámite</h2>
        <p>
          Historial disponible del {{ fecha(resumen.cobertura.desde) }} al
          {{ fecha(resumen.cobertura.hasta) }}.
        </p>
      </div>
      <div v-if="!resumen.metricas.expedientes" class="empty-state">
        <span class="material-symbols-outlined" aria-hidden="true">query_stats</span>
        <h3>No hay expedientes con estos filtros</h3>
        <p>Pruebe otro periodo o escuela para consultar las estadísticas.</p>
        <button class="button secondary" type="button" @click="limpiar">Restablecer filtros</button>
      </div>
      <div v-else class="statistics-grid">
        <article class="surface monthly-chart">
          <div class="section-title">
            <div>
              <h3>Actividad por mes</h3>
              <p>Expedientes registrados y actuaciones realizadas.</p>
            </div>
            <button class="text-link" type="button" @click="abrirReporte('historial')">
              Consultar movimientos
            </button>
          </div>
          <div class="chart-legend">
            <span><i class="legend-square" />Expedientes registrados</span
            ><span><i class="legend-square green" />Movimientos del trámite</span>
          </div>
          <div class="monthly-scroll">
            <div
              class="monthly-bars"
              :style="{ minWidth: Math.max(280, resumen.graficos.meses.length * 76) + 'px' }"
            >
              <div v-for="item in resumen.graficos.meses" :key="item.mes" class="month-group">
                <div class="bar-pair">
                  <span
                    class="vertical-bar"
                    :style="{ height: (item.registros / maxMes) * 170 + 'px' }"
                    :aria-label="mes(item.mes) + ': ' + item.registros + ' registros'"
                    ><b>{{ item.registros }}</b></span
                  ><span
                    class="vertical-bar green"
                    :style="{ height: (item.movimientos / maxMes) * 170 + 'px' }"
                    :aria-label="mes(item.mes) + ': ' + item.movimientos + ' movimientos'"
                    ><b>{{ item.movimientos }}</b></span
                  >
                </div>
                <span>{{ mes(item.mes) }}</span>
              </div>
            </div>
          </div>
          <p class="chart-note">
            Se muestran hasta 24 meses. El historial completo está disponible en Reportes.
          </p>
        </article>
        <article class="surface">
          <div class="section-title">
            <div>
              <h3>Situación de los expedientes</h3>
              <p>Estado actual de los expedientes seleccionados.</p>
            </div>
          </div>
          <div class="donut-layout">
            <div
              class="donut"
              :style="{ background: donut }"
              role="img"
              :aria-label="
                totalEstados +
                ' expedientes. ' +
                resumen.graficos.estados.map((e) => e.nombre + ': ' + e.valor).join('. ')
              "
            >
              <div>
                <strong>{{ totalEstados }}</strong
                ><span>expedientes</span>
              </div>
            </div>
            <ul class="state-legend">
              <li v-for="(item, indice) in resumen.graficos.estados" :key="item.nombre">
                <button type="button" @click="abrirReporte('expedientes', { estado: item.nombre })">
                  <i :style="{ background: colores[indice % colores.length] }" /><span
                    >{{ item.nombre
                    }}<small
                      >{{ item.valor }} {{ item.valor === 1 ? 'expediente' : 'expedientes' }} ·
                      {{ Math.round((item.valor / Math.max(1, totalEstados)) * 100) }}%</small
                    ></span
                  >
                </button>
              </li>
            </ul>
          </div>
        </article>
        <article
          v-for="bloque in bloquesBarras.filter((b) => b.clase === desglose)"
          :key="bloque.clase"
          class="surface bar-chart"
        >
          <div class="section-title"><h3>Distribución de la información</h3></div>
          <label class="breakdown-selector"
            >Consultar por<select v-model="desglose">
              <option value="escuelas">Escuela</option>
              <option value="lineas">Línea de investigación</option>
              <option value="observaciones">Requisitos con observaciones</option>
            </select></label
          >
          <p class="chart-note">{{ bloque.unidad }}</p>
          <ul v-if="bloque.filas.length" class="horizontal-bars">
            <li v-for="item in bloque.filas" :key="item.nombre">
              <div>
                <span>{{ item.nombre }}</span
                ><strong>{{ item.valor }}</strong>
              </div>
              <div class="bar-track">
                <span :style="{ width: ancho(Number(item.valor), bloque.filas) }" />
              </div>
            </li>
          </ul>
          <p v-else class="chart-empty">
            No hay {{ desglose === 'observaciones' ? 'observaciones' : 'registros' }} en el grupo
            seleccionado.
          </p>
        </article>
      </div>
    </section>

    <section
      v-if="vista === 'seguimiento' || vista === 'reportes'"
      ref="tabla"
      class="report-section"
      aria-labelledby="report-title"
      :aria-busy="cargandoTabla"
    >
      <div class="section-heading no-print">
        <h2>{{ vista === 'seguimiento' ? 'Pendientes y docentes' : 'Prepare su reporte' }}</h2>
        <p>
          {{
            vista === 'seguimiento'
              ? 'Seleccione qué desea revisar. Puede abrir el expediente desde cada resultado.'
              : 'Elija la información, revise los resultados y descargue su reporte.'
          }}
        </p>
      </div>
      <div class="surface report-surface">
        <div class="report-toolbar no-print">
          <label class="report-selector"
            >{{ vista === 'seguimiento' ? 'Quiero revisar' : 'Tipo de reporte'
            }}<select v-model="tipo" @change="cambiarTipo">
              <option v-for="(titulo, clave) in titulos" :key="clave" :value="clave">
                {{ titulo }}
              </option>
            </select></label
          >
          <div v-if="vista === 'reportes'" class="header-actions">
            <button
              class="button secondary"
              type="button"
              :disabled="!reporte?.total || cargandoTabla"
              @click="imprimir"
            >
              <span class="material-symbols-outlined" aria-hidden="true">print</span>Imprimir página</button
            ><button
              class="button primary"
              type="button"
              :disabled="!reporte?.total || cargandoTabla || exportando"
              @click="exportar"
            >
              <span class="material-symbols-outlined" aria-hidden="true">download</span
              >{{ exportando ? 'Descargando…' : 'Descargar CSV' }}
            </button>
          </div>
          <button v-else class="text-link" type="button" @click="vista = 'reportes'">
            Preparar reporte de esta consulta
          </button>
        </div>
        <div class="report-heading">
          <h3 id="report-title">{{ titulos[tipo] }}</h3>
          <p>{{ ayudaReportes[tipo] }}</p>
          <p class="report-scope">
            {{ alcance
            }}<template v-if="reporte">
              · {{ reporte.total }} {{ reporte.total === 1 ? 'registro' : 'registros' }}</template
            >
          </p>
        </div>
        <div v-if="docente || estado" class="detail-filter no-print">
          <span>{{ nombreDocente || estado }}</span
          ><button type="button" class="text-link" @click="quitarFiltroDetalle">
            Quitar filtro
          </button>
        </div>
        <form class="table-filters no-print" @submit.prevent="filtrarTabla">
          <label class="search-label"
            >Buscar<input
              v-model="buscar"
              type="search"
              maxlength="150"
              :placeholder="
                tipo === 'historial'
                  ? 'Expediente, actuación o responsable'
                  : 'Nombre, DNI o expediente'
              "
          /></label>
          <label v-if="['plazos', 'atrasos', 'revisiones', 'jurados'].includes(tipo)"
            >Prioridad<select v-model="nivel" @change="filtrarTabla">
              <option value="">Todas las prioridades</option>
              <option
                v-for="opcion in ['urgente', 'critico', 'alto', 'medio', 'sin_atraso']"
                :key="opcion"
                :value="opcion"
              >
                {{ etiquetas[opcion] }}
              </option>
            </select></label
          >
          <label v-if="tipo === 'revisiones'"
            >Situación<select v-model="situacion" @change="filtrarTabla">
              <option value="">Todas las situaciones</option>
              <option
                v-for="opcion in [
                  'sin_revision',
                  'por_responder',
                  'espera_alumno',
                  'aprobado',
                  'cerrado',
                ]"
                :key="opcion"
                :value="opcion"
              >
                {{ etiquetas[opcion] }}
              </option>
            </select></label
          >
          <button class="button secondary" type="submit">Buscar</button>
        </form>
        <div class="table-options no-print">
          <label class="checkbox-label"
            ><input v-model="mostrarColumnas" type="checkbox" />Ver todas las columnas</label
          ><label v-if="tipo === 'plazos'" class="checkbox-label"
            ><input v-model="soloVencidos" type="checkbox" @change="filtrarTabla" />Solo vencidos
            pendientes</label
          ><label
            v-if="['plazos', 'atrasos', 'revisiones', 'jurados'].includes(tipo)"
            class="sort-label"
            >Orden<select v-model="orden" @change="filtrarTabla">
              <option value="">Predeterminado</option>
              <option value="atraso">Mayor atraso primero</option>
            </select></label
          >
        </div>
        <p v-if="aviso" class="notice success no-print" role="status">{{ aviso }}</p>
        <p v-if="cargandoTabla" class="notice no-print" role="status">Buscando registros…</p>
        <div v-else-if="errorTabla" class="notice error" role="alert">
          {{ errorTabla }}
          <button class="text-link" type="button" @click="cargarTabla">Reintentar</button>
        </div>
        <template v-else-if="reporte">
          <div
            v-if="reporte.filas.length"
            class="table-scroll"
            tabindex="0"
            :aria-label="titulos[tipo]"
          >
            <table>
              <caption class="sr-only">
                {{
                  titulos[tipo]
                }}. Página
                {{
                  pagina
                }}
                de
                {{
                  paginas
                }}.
              </caption>
              <thead>
                <tr>
                  <th v-if="tipo === 'jurados'" scope="col">#</th>
                  <th v-for="columna in columnasVisibles" :key="columna.clave" scope="col">
                    {{ etiquetaColumna(columna.clave, columna.etiqueta) }}
                  </th>
                  <th class="no-print" scope="col">Consultar</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(fila, indice) in reporte.filas"
                  :key="tipo + '-' + pagina + '-' + indice"
                >
                  <td v-if="tipo === 'jurados'" class="rank-cell">
                    {{ (pagina - 1) * 15 + indice + 1 }}
                  </td>
                  <td
                    v-for="columna in columnasVisibles"
                    :key="columna.clave"
                    :class="{
                      'title-cell': ['titulo', 'detalle', 'accion'].includes(columna.clave),
                      'person-cell': ['tesistas', 'docente'].includes(columna.clave),
                    }"
                  >
                    <span
                      v-if="columna.clave === 'alerta'"
                      :class="['badge', String(fila.alerta)]"
                      >{{ celda(columna.clave, fila[columna.clave]) }}</span
                    ><RouterLink
                      v-else-if="columna.clave === 'codigo' && fila.id_expediente"
                      class="text-link"
                      :to="{ name: 'udi-expediente', params: { id: fila.id_expediente } }"
                      >{{ fila.codigo }}</RouterLink
                    ><template v-else-if="columna.clave === 'cumplimiento'"
                      ><strong>{{ celda(columna.clave, fila[columna.clave]) }}</strong
                      ><small class="cell-note"
                        >{{ fila.en_plazo }} de {{ fila.revisiones_cerradas }} evaluaciones</small
                      ></template
                    ><span v-else>{{ celda(columna.clave, fila[columna.clave]) }}</span>
                  </td>
                  <td class="row-actions no-print">
                    <button
                      v-if="tipo === 'atrasos'"
                      type="button"
                      class="button secondary compact"
                      @click="prepararAviso(fila)"
                    >
                      Notificar tesistas</button
                    ><button
                      v-else-if="tipo === 'jurados' || tipo === 'asesores'"
                      type="button"
                      class="text-link"
                      @click="
                        abrirReporte(tipo === 'jurados' ? 'revisiones' : 'expedientes', {
                          docente: Number(fila.id_docente),
                          nombre: String(fila.docente),
                        })
                      "
                    >
                      {{ tipo === 'jurados' ? 'Ver asignaciones' : 'Ver asesorados' }}</button
                    ><RouterLink
                      v-else-if="fila.id_expediente"
                      class="text-link"
                      :to="{ name: 'udi-expediente', params: { id: fila.id_expediente } }"
                      >Ver expediente</RouterLink
                    >
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="table-empty">
            <span class="material-symbols-outlined" aria-hidden="true">{{
              tipo === 'atrasos' ? 'task_alt' : 'search'
            }}</span>
            <h4>
              {{
                tipo === 'atrasos'
                  ? 'No hay subsanaciones vencidas con estos filtros'
                  : 'No se encontraron registros'
              }}
            </h4>
            <p>
              {{
                tipo === 'atrasos'
                  ? 'Puede revisar los plazos abiertos o consultar otra sección.'
                  : 'Pruebe otro nombre, periodo o tipo de consulta.'
              }}
            </p>
            <button
              v-if="tipo === 'atrasos'"
              type="button"
              class="text-link"
              @click="abrirReporte('plazos')"
            >
              Consultar plazos
            </button>
          </div>
          <footer class="pagination">
            <span>{{
              reporte.total
                ? rangos.inicio + '–' + rangos.fin + ' de ' + reporte.total
                : '0 registros'
            }}</span
            ><span>Página {{ pagina }} de {{ paginas }}</span>
            <div class="no-print">
              <button
                type="button"
                class="button secondary compact"
                :disabled="pagina <= 1"
                @click="cambiarPagina(pagina - 1)"
              >
                Anterior</button
              ><button
                type="button"
                class="button secondary compact"
                :disabled="pagina >= paginas"
                @click="cambiarPagina(pagina + 1)"
              >
                Siguiente
              </button>
            </div>
          </footer>
          <p v-if="vista === 'reportes'" class="export-note">
            El CSV incluye todas las filas y columnas de esta consulta, aunque aquí se muestre solo
            una página. Puede abrirlo en Excel o usarlo para BI.
          </p>
        </template>
      </div>
    </section>

    <details v-if="vista !== 'resumen'" class="definitions no-print">
      <summary>Ayuda para interpretar esta información</summary>
      <p>
        Los filtros de fechas seleccionan el registro del expediente. Los estados y pendientes
        corresponden al momento de la consulta; el historial conserva sus actuaciones.
      </p>
      <p>
        El atraso se cuenta en días calendario desde el vencimiento registrado. Las prioridades son:
        medio, 1 a 29 días; alto, 30 a 89; crítico, 90 a 365; urgente, más de 365. Estas franjas no
        cambian los plazos institucionales. La revisión documentaria UDI no tiene un plazo máximo
        numérico definido.
      </p>
      <p>
        Atención en plazo = evaluaciones cerradas dentro del plazo ÷ evaluaciones cerradas no
        canceladas. Se muestra la cantidad de evaluaciones que sustenta cada porcentaje. Una
        aprobación individual del jurado no equivale a la resolución de aprobación.
      </p>
    </details>
    <dialog
      ref="dialogo"
      class="notice-dialog"
      @cancel="registrandoAviso && $event.preventDefault()"
    >
      <div v-if="seleccionAviso">
        <h2>Recordar una subsanación pendiente</h2>
        <p>
          <strong>{{ seleccionAviso.codigo }}</strong> · {{ seleccionAviso.tesistas }}
        </p>
        <p>
          {{ seleccionAviso.actuacion }}. Vencimiento:
          {{ fecha(seleccionAviso.vencimiento, true) }}.
        </p>
        <p>
          Se preparará un correo para las cuentas activas de estos tesistas. Se admite un
          recordatorio por actuación y destinatario al día.
        </p>
        <p v-if="errorAviso" class="notice error" role="alert">{{ errorAviso }}</p>
        <div class="header-actions">
          <button
            class="button secondary"
            type="button"
            :disabled="registrandoAviso"
            @click="dialogo?.close()"
          >
            Cancelar</button
          ><button
            class="button primary"
            type="button"
            :disabled="registrandoAviso"
            @click="registrarAviso"
          >
            {{ registrandoAviso ? 'Preparando…' : 'Confirmar recordatorio' }}
          </button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.dashboard-udi {
  width: 100%;
  min-width: 0;
  max-width: 1280px;
  margin: 0 auto;
  display: grid;
  gap: 26px;
  font-size: 15px;
  color: #263752;
}
h1,
h2,
h3,
h4,
p {
  margin: 0;
}
h1 {
  margin: 7px 0 10px;
  font-size: clamp(28px, 2.8vw, 36px);
  line-height: 1.2;
  color: #283a70;
}
h2 {
  font-size: 22px;
  line-height: 1.4;
  color: #283a70;
}
h3 {
  font-size: 18px;
  line-height: 1.5;
  color: #283a70;
}
h4 {
  font-size: 17px;
}
.module-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 22px;
}
.module-title p,
.section-heading p,
.section-title p,
.report-heading > p {
  color: #66738a;
  font-size: 14px;
  line-height: 1.7;
}
.eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1.3px;
  color: #687997;
}
.section-heading {
  margin-bottom: 22px;
}
.section-heading p {
  margin-top: 7px;
}
.section-title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 24px;
}
.button {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 18px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 14px;
  font-weight: 650;
  white-space: nowrap;
}
.button .material-symbols-outlined {
  font-size: 20px;
}
.primary {
  background: #283a70;
  color: #fff;
}
.secondary {
  color: #304778;
  background: #fff;
  border-color: #ccd6e6;
}
.quiet {
  color: #4c607b;
  background: #f0f3f8;
}
.compact {
  min-height: 38px;
  padding: 8px 13px;
  font-size: 13px;
}
.button:disabled {
  opacity: 0.5;
}
.button:hover:not(:disabled) {
  filter: brightness(0.96);
}
.text-link {
  padding: 3px 0;
  border: 0;
  background: transparent;
  color: #304b80;
  font-size: 14px;
  font-weight: 650;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.header-actions,
.filter-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.section-navigation {
  display: flex;
  gap: 8px;
  padding: 6px;
  border: 1px solid #dce3ee;
  background: #fff;
  border-radius: 12px;
  scroll-margin-top: 16px;
}
.section-navigation button {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  gap: 10px;
  min-height: 48px;
  padding: 10px 18px;
  border: 0;
  background: transparent;
  color: #63718a;
  font-size: 15px;
  font-weight: 650;
  border-radius: 8px;
}
.section-navigation button.active {
  color: #283a70;
  background: #edf2fc;
  box-shadow: inset 0 -2px #40558f;
}
.section-navigation button:hover {
  background: #f3f6fb;
}
.section-navigation .material-symbols-outlined {
  font-size: 21px;
}
.filter-panel {
  border-bottom: 1px solid #dce3ee;
  padding: 0 0 18px;
}
.filter-panel summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  cursor: pointer;
  list-style: none;
}
.filter-panel summary::-webkit-details-marker {
  display: none;
}
.filter-label {
  display: flex;
  gap: 8px;
  align-items: center;
  color: #425779;
  font-size: 14px;
  font-weight: 650;
}
.filter-label::after {
  content: '+';
  margin-left: 5px;
  color: #70819b;
  font-size: 18px;
}
.filter-panel[open] .filter-label::after {
  content: '−';
}
.filter-description {
  font-size: 13px;
  color: #778297;
}
.filter-label .material-symbols-outlined {
  font-size: 20px;
}
.filters {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  padding: 24px;
  margin-top: 20px;
  background: #fff;
  border: 1px solid #e1e6ef;
  border-radius: 12px;
}
.filter-note {
  grid-column: 1 / -1;
  font-size: 14px;
  color: #6b778c;
}
label {
  display: grid;
  gap: 9px;
  font-size: 13px;
  font-weight: 650;
  color: #536681;
}
input,
select {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  border: 1px solid #ccd6e4;
  border-radius: 8px;
  padding: 10px 12px;
  background-color: #fff;
  color: #2d405e;
  font-size: 14px;
}
select {
  padding-right: 36px;
}
.filter-actions {
  align-self: end;
}
.summary-view,
.statistics-view {
  min-width: 0;
  display: grid;
  gap: 28px;
}
.welcome-panel {
  display: flex;
  align-items: center;
  gap: 22px;
  padding: 28px 30px;
  border: 1px solid #c9e4dc;
  border-radius: 14px;
  background: #f1faf6;
}
.welcome-panel > div {
  flex: 1;
  min-width: 0;
}
.welcome-panel h2 {
  color: #225a50;
  font-size: 24px;
  margin: 5px 0 10px;
}
.welcome-panel p {
  font-size: 15px;
  color: #5b776f;
  line-height: 1.7;
}
.welcome-icon {
  color: #418c77;
  font-size: 38px;
  flex-shrink: 0;
}
.welcome-panel.has-pending {
  background: #fff9ed;
  border-color: #edddbb;
}
.welcome-panel.has-pending h2 {
  color: #785816;
}
.welcome-panel.has-pending p {
  color: #8a7954;
}
.welcome-panel.has-pending .welcome-icon {
  color: #aa812d;
}
.summary-columns {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  align-items: start;
  gap: 26px;
}
.surface {
  min-width: 0;
  padding: 28px;
  border: 1px solid #dfe5ee;
  border-radius: 14px;
  background: #fff;
}
.task-list {
  display: grid;
}
.task-row {
  display: flex;
  align-items: center;
  gap: 17px;
  padding: 22px 0;
  text-align: left;
  background: transparent;
  border: 0;
  border-top: 1px solid #edf0f5;
}
.task-row:hover .task-copy strong {
  color: #006b5c;
}
.task-icon {
  display: grid;
  place-items: center;
  flex: 0 0 44px;
  height: 44px;
  border-radius: 10px;
  background: #f0f4fa;
  color: #5c7297;
  font-size: 23px;
}
.task-copy {
  display: grid;
  gap: 8px;
  flex: 1;
  min-width: 0;
}
.task-copy strong {
  font-size: 16px;
  font-weight: 650;
  color: #30476b;
}
.task-copy small {
  font-size: 13px;
  line-height: 1.6;
  color: #798499;
}
.row-arrow {
  color: #94a1b7;
  font-size: 22px;
}
.task-count {
  padding: 5px 10px;
  border-radius: 15px;
  background: #eef2f8;
  color: #3e567e;
  font-size: 14px;
}
.quick-link {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 19px 0;
  border: 0;
  border-top: 1px solid #edf0f5;
  background: transparent;
  color: #435c80;
  text-align: left;
  font-size: 15px;
}
.quick-link .material-symbols-outlined {
  color: #8596af;
  font-size: 22px;
}
.quick-link > span:last-child {
  margin-left: auto;
  color: #97a5b9;
}
.quick-link:hover {
  color: #006b5c;
}
.updated-at {
  font-size: 12px;
  color: #8a95a7;
  text-align: right;
}
.statistics-grid {
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 26px;
  align-items: start;
}
.monthly-chart {
  grid-column: 1 / -1;
}
.chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  font-size: 13px;
  color: #61728b;
}
.chart-legend > span {
  display: flex;
  align-items: center;
  gap: 8px;
}
.legend-square {
  width: 11px;
  height: 11px;
  border-radius: 3px;
  background: #40558f;
}
.green {
  background: #008577 !important;
}
.monthly-scroll {
  overflow-x: auto;
  padding: 22px 0 0;
}
.monthly-bars {
  display: flex;
  align-items: end;
  justify-content: space-around;
  gap: 24px;
}
.month-group {
  flex: 1;
  min-width: 44px;
  text-align: center;
  color: #72819a;
  font-size: 13px;
}
.bar-pair {
  height: 200px;
  margin-bottom: 12px;
  border-bottom: 1px solid #e3e9f1;
  display: flex;
  justify-content: center;
  align-items: end;
  gap: 8px;
  padding-bottom: 1px;
}
.vertical-bar {
  position: relative;
  display: block;
  width: 25px;
  min-height: 2px;
  border-radius: 5px 5px 0 0;
  background: #40558f;
}
.vertical-bar b {
  position: absolute;
  left: 50%;
  top: -25px;
  transform: translateX(-50%);
  font-size: 13px;
  font-weight: 650;
  color: #526c91;
}
.chart-note {
  margin: 16px 0 0;
  color: #8490a3;
  font-size: 12px;
  line-height: 1.7;
}
.donut-layout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 26px;
}
.donut {
  display: grid;
  place-items: center;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  flex-shrink: 0;
}
.donut > div {
  width: 122px;
  height: 122px;
  border-radius: 50%;
  background: #fff;
  display: grid;
  align-content: center;
  justify-items: center;
}
.donut strong {
  color: #283a70;
  font-size: 32px;
}
.donut span {
  font-size: 12px;
  color: #7a879c;
}
ul {
  padding: 0;
  margin: 0;
  list-style: none;
}
.state-legend {
  flex: 1;
  min-width: 180px;
  display: grid;
  gap: 18px;
}
.state-legend button {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  font-size: 14px;
  line-height: 1.6;
  color: #4e6284;
}
.state-legend i {
  width: 10px;
  height: 10px;
  margin-top: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.state-legend small {
  display: block;
  font-size: 12px;
  color: #8996aa;
  margin-top: 5px;
}
.breakdown-selector {
  max-width: 350px;
}
.horizontal-bars {
  display: grid;
  gap: 24px;
  margin-top: 25px;
}
.horizontal-bars li > div:first-child {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  font-size: 14px;
  color: #526b8c;
  margin-bottom: 12px;
}
.bar-track {
  height: 9px;
  background: #edf1f7;
  border-radius: 6px;
}
.bar-track span {
  display: block;
  height: 9px;
  border-radius: 6px;
  background: #607eae;
}
.chart-empty {
  margin-top: 22px;
  color: #8391a5;
  font-size: 14px;
  line-height: 1.8;
}
.report-section {
  min-width: 0;
}
.report-toolbar {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  margin-bottom: 28px;
}
.report-selector {
  min-width: 220px;
  width: min(100%, 390px);
}
.report-heading {
  padding-top: 24px;
  border-top: 1px solid #e5eaf1;
}
.report-heading p {
  margin-top: 8px;
}
.report-heading .report-scope {
  font-size: 12px;
  color: #8994a6;
}
.table-filters {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 16px;
  margin: 26px 0 18px;
}
.search-label {
  flex: 1;
  min-width: 220px;
}
.table-options {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 20px;
  padding: 0 0 22px;
}
.checkbox-label {
  display: flex;
  align-items: center;
  gap: 9px;
  color: #728097;
  font-size: 13px;
  font-weight: 400;
}
.checkbox-label input {
  width: 16px;
  height: 16px;
  min-height: 16px;
  accent-color: #40558f;
}
.sort-label {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  font-size: 12px;
  font-weight: 400;
}
.sort-label select {
  min-height: 36px;
  font-size: 12px;
  padding: 7px 11px;
}
.table-scroll {
  position: relative;
  max-width: 100%;
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 14px;
  line-height: 1.7;
}
th {
  padding: 15px 14px;
  background: #f3f6fb;
  color: #5a6f90;
  font-size: 12px;
  font-weight: 650;
  text-align: left;
}
td {
  padding: 21px 14px;
  border-bottom: 1px solid #e9eef4;
  color: #5f718d;
  min-width: 105px;
  max-width: 290px;
  overflow-wrap: anywhere;
  vertical-align: middle;
}
tbody tr:hover {
  background: #fbfcff;
}
.person-cell {
  min-width: 180px;
}
.title-cell {
  min-width: 210px;
}
.rank-cell {
  min-width: 36px;
  color: #9ca9ba;
}
.row-actions {
  white-space: nowrap;
}
.cell-note {
  display: block;
  margin-top: 5px;
  color: #93a0b1;
  font-size: 11px;
}
.badge {
  display: inline-flex;
  padding: 5px 10px;
  border-radius: 15px;
  background: #eef3f9;
  font-size: 12px;
  color: #597093;
  white-space: nowrap;
}
.badge.urgente {
  color: #a13232;
  background: #fcebea;
}
.badge.critico {
  color: #934868;
  background: #fbeff4;
}
.badge.alto {
  color: #8b661f;
  background: #fff5dc;
}
.badge.medio,
.badge.sin_atraso {
  color: #26715c;
  background: #edf7f2;
}
.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 15px;
  padding-top: 24px;
  color: #8190a6;
  font-size: 12px;
}
.pagination > div {
  display: flex;
  gap: 8px;
}
.export-note {
  color: #8995a7;
  font-size: 12px;
  line-height: 1.8;
  margin-top: 22px;
}
.detail-filter {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin: 16px 0;
  padding: 12px 15px;
  border-radius: 8px;
  background: #f0f4fb;
  font-size: 14px;
  color: #4d658c;
}
.empty-state,
.table-empty {
  padding: 44px 20px;
  text-align: center;
  color: #6a7c96;
}
.empty-state > span,
.table-empty > span {
  color: #9badc4;
  font-size: 36px;
  margin-bottom: 12px;
}
.empty-state p,
.table-empty p {
  font-size: 14px;
  line-height: 1.8;
  margin: 10px 0 20px;
}
.definitions {
  color: #78879c;
  font-size: 13px;
  line-height: 1.8;
}
.definitions summary {
  cursor: pointer;
  color: #607799;
}
.definitions p {
  margin-top: 15px;
  max-width: 105ch;
}
.notice {
  padding: 18px 20px;
  color: #536c92;
  background: #edf3fc;
  border-radius: 9px;
  font-size: 14px;
  line-height: 1.7;
}
.notice.error {
  color: #a03d37;
  background: #fff1ef;
}
.notice.success {
  color: #256d57;
  background: #edf8f1;
}
.notice-dialog {
  max-width: 560px;
  width: calc(100% - 32px);
  padding: 30px;
  border: 1px solid #dbe3ef;
  border-radius: 16px;
  box-shadow: 0 20px 60px #15254a40;
}
.notice-dialog::backdrop {
  background: #15213c80;
}
.notice-dialog p {
  margin-top: 18px;
  color: #687c97;
  font-size: 15px;
  line-height: 1.8;
}
.notice-dialog .header-actions {
  margin-top: 28px;
  justify-content: flex-end;
}
@media (max-width: 1200px) {
  .summary-columns {
    grid-template-columns: 1fr;
  }
  .quick-links {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 26px;
  }
  .quick-links .section-heading {
    grid-column: 1 / -1;
  }
  .statistics-grid {
    grid-template-columns: 1fr;
  }
  .monthly-chart {
    grid-column: auto;
  }
}
@media (max-width: 760px) {
  .dashboard-udi {
    gap: 22px;
  }
  .surface {
    padding: 22px;
  }
  .welcome-panel {
    padding: 24px;
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .welcome-panel h2 {
    font-size: 22px;
  }
  .welcome-panel .button {
    margin-left: 60px;
  }
  .welcome-panel > div {
    flex-basis: calc(100% - 70px);
  }
  .welcome-icon {
    font-size: 32px;
  }
  .module-title {
    align-items: flex-start;
  }
  .module-title > .button {
    padding: 10px 12px;
  }
  .section-navigation {
    gap: 3px;
  }
  .section-navigation button {
    padding: 10px 8px;
    font-size: 14px;
    gap: 7px;
  }
  .section-navigation button > span {
    display: none;
  }
  .filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 20px;
  }
  .quick-links {
    display: block;
  }
  .filter-description {
    font-size: 12px;
  }
  .report-toolbar {
    align-items: stretch;
  }
  .report-selector {
    width: 100%;
  }
  .table-filters label {
    flex: 1;
  }
  .sort-label {
    margin-left: 0;
  }
}
@media (max-width: 440px) {
  .module-title {
    flex-wrap: wrap;
  }
  .module-title > .button {
    min-height: 36px;
  }
  .filters {
    grid-template-columns: 1fr;
  }
  .welcome-panel {
    gap: 14px;
  }
  .welcome-panel .button {
    margin-left: 0;
  }
  .welcome-panel p {
    font-size: 14px;
  }
  .section-navigation button {
    font-size: 12px;
    min-height: 43px;
  }
  .surface {
    padding: 19px;
  }
  .task-row {
    gap: 11px;
  }
  .task-icon {
    flex-basis: 35px;
    height: 35px;
    font-size: 20px;
  }
  .task-copy strong {
    font-size: 15px;
  }
  .row-arrow {
    font-size: 18px;
  }
  .donut-layout {
    justify-content: center;
  }
  .state-legend {
    flex-basis: 100%;
  }
  .report-toolbar .header-actions {
    width: 100%;
  }
  .report-toolbar .header-actions .button {
    flex: 1;
    padding: 9px 12px;
    font-size: 13px;
  }
}
@media print {
  :global(body:has(.dashboard-udi) .siset-sidebar),
  :global(body:has(.dashboard-udi) .siset-header),
  :global(body:has(.dashboard-udi) .siset-footer),
  :global(body:has(.dashboard-udi) .skip-link) {
    display: none !important;
  }
  :global(body:has(.dashboard-udi) .siset-shell),
  :global(body:has(.dashboard-udi) .siset-workspace) {
    height: auto;
    overflow: visible;
  }
  :global(body:has(.dashboard-udi) .siset-content) {
    padding: 0;
    overflow: visible;
  }
  .no-print,
  dialog {
    display: none !important;
  }
  .dashboard-udi {
    display: block;
    max-width: none;
  }
  .report-surface {
    padding: 0;
    border: 0;
  }
  .report-heading {
    border: 0;
    padding: 0;
  }
  .table-scroll {
    overflow: visible;
  }
  table {
    font-size: 9px;
  }
  td,
  th {
    padding: 7px;
    min-width: auto;
    max-width: none;
    font-size: 9px;
  }
  .person-cell,
  .title-cell {
    min-width: auto;
  }
  tr {
    break-inside: avoid;
  }
  .report-heading > p,
  .pagination,
  .export-note {
    font-size: 9px;
  }
}
</style>
