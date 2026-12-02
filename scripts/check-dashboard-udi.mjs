import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileTemplate, parse } from '@vue/compiler-sfc'
import { computed, nextTick, reactive, ref } from 'vue'
import ts from 'typescript'
import axios from 'axios'

const archivo = readFileSync(new URL('../src/views/UdiDashboardView.vue', import.meta.url), 'utf8')
const { descriptor } = parse(archivo)
assert.deepEqual(
  compileTemplate({
    source: descriptor.template.content,
    filename: 'UdiDashboardView.vue',
    id: 'dashboard-udi',
    compilerOptions: { expressionPlugins: ['typescript'] },
  }).errors,
  [],
)
const source = ts
  .transpileModule(descriptor.scriptSetup.content, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    transformers: {
      before: [
        () => (file) =>
          ts.factory.updateSourceFile(
            file,
            file.statements.filter((node) => !ts.isImportDeclaration(node)),
          ),
      ],
    },
  })
  .outputText.replace('export {};', '')
let solicitudes = []
const alMontar = []
const resumen = {
  corte: '2026-12-01T12:00:00-05:00',
  metricas: {
    expedientes: 1,
    plazos_abiertos: 1,
    sin_revision: 0,
    por_responder: 0,
    espera_alumno: 0,
  },
  alertas: [],
  opciones: { escuelas: [{ id: 1, nombre: 'Administración' }], lineas: [] },
  graficos: { meses: [], estados: [], escuelas: [], lineas: [], observaciones: [] },
}
const tabla = { columnas: [], filas: [], total: 0, pagina: 1, por_pagina: 15, corte: resumen.corte }
const contexto = {
  computed,
  reactive,
  ref,
  nextTick,
  axios,
  onMounted: (tarea) => alMontar.push(tarea),
  onBeforeUnmount: () => {},
  parametrosDashboard: (filtros) =>
    Object.fromEntries(Object.entries(filtros).filter(([, v]) => v !== '')),
  descargarReporteUdi: async (params) => {
    solicitudes.push({ exportacion: params })
  },
  window: { matchMedia: () => ({ matches: true }), print: () => {} },
  api: {
    get: async (url, opciones) => {
      solicitudes.push({ url, ...opciones })
      return { data: url.endsWith('/reporte') ? tabla : resumen }
    },
    post: async (url, data) => {
      solicitudes.push({ url, data })
      return { data: { message: 'Registrado' } }
    },
  },
}
const vista = new Function(
  ...Object.keys(contexto),
  `${source}; return { vista, cambiarVista, mostrarColumnas, columnasVisibles, alcance, aplicar, resumen, reporte, cargando, error, errorTabla, filtros, aplicados, tipo, pagina, buscar, docente, estado, soloVencidos, nivel, donut, cargarResumen, cargarTabla, abrirReporte, filtrarTabla, exportar, registrarAviso, seleccionAviso, aviso, celda };`,
)(...Object.values(contexto))

assert.equal(vista.vista.value, 'resumen')
alMontar.forEach((tarea) => tarea())
await nextTick()
assert.equal(vista.cargando.value, false)
assert.deepEqual(
  solicitudes.map((s) => s.url),
  ['/udi/dashboard'],
  'El inicio solo consulta el resumen',
)
await vista.cambiarVista('estadisticas')
assert.equal(solicitudes.length, 1, 'Los gráficos reutilizan el resumen cargado')
await vista.cambiarVista('seguimiento')
assert.equal(vista.tipo.value, 'atrasos')
await vista.cambiarVista('reportes')
assert.equal(vista.tipo.value, 'expedientes')
vista.reporte.value = {
  ...tabla,
  columnas: ['codigo', 'tesistas', 'dni', 'estado', 'titulo', 'fecha_registro'].map((clave) => ({
    clave,
    etiqueta: clave,
  })),
}
assert.deepEqual(
  vista.columnasVisibles.value.map((c) => c.clave),
  ['codigo', 'tesistas', 'estado', 'fecha_registro'],
)
vista.mostrarColumnas.value = true
assert.equal(vista.columnasVisibles.value.length, 6, 'El detalle completo sigue disponible')
vista.filtros.escuela = '1'
await vista.aplicar()
assert.match(vista.alcance.value, /Administración/)
assert.equal(solicitudes.at(-1).params.escuela, '1')
await vista.cambiarVista('resumen')
solicitudes = []
await vista.aplicar()
assert.deepEqual(
  solicitudes.map((s) => s.url),
  ['/udi/dashboard'],
  'El resumen no carga reportes ocultos',
)
assert.equal(vista.donut.value, '#e9ecf4')
vista.resumen.value.graficos.estados = [
  { nombre: 'En revisión', valor: 1 },
  { nombre: 'Observado', valor: 3 },
]
assert.match(vista.donut.value, /0% 25%/)
assert.match(vista.donut.value, /25% 100%/)
await vista.abrirReporte('revisiones', {
  docente: 7,
  nombre: 'Docente de prueba',
  situacion: 'aprobado',
})
assert.equal(vista.vista.value, 'seguimiento')
assert.equal(vista.mostrarColumnas.value, false)
assert.equal(solicitudes.at(-1).params.docente, '7')
assert.equal(solicitudes.at(-1).params.situacion, 'aprobado')
await vista.abrirReporte('plazos', { nivel: 'urgente', vencidos: true })
assert.equal(vista.docente.value, '')
assert.equal(solicitudes.at(-1).params.solo_vencidos, 1)
assert.equal(solicitudes.at(-1).params.nivel, 'urgente')
vista.buscar.value = '  Pérez  '
vista.pagina.value = 3
await vista.filtrarTabla()
assert.equal(solicitudes.at(-1).params.pagina, 1)
assert.equal(solicitudes.at(-1).params.buscar, 'Pérez')
await vista.exportar()
assert.equal(solicitudes.at(-1).exportacion.reporte, 'plazos')
assert.equal(solicitudes.at(-1).exportacion.nivel, 'urgente')
assert.equal(vista.celda('cumplimiento', 0), '0%')
assert.equal(vista.celda('titulo', '=dato'), '=dato')
assert.equal(vista.celda('cumplimiento', null), 'Sin muestra')
assert.equal(vista.celda('dias_atraso', 0), 'Sin atraso')
assert.equal(vista.celda('dias_atraso', 1), '1 día')
assert.equal(vista.celda('dias_atraso', 12), '12 días')
assert.equal(vista.celda('resultado', null), 'Pendiente')
assert.equal(vista.celda('accion', 'documento_validado:12'), 'Documento validado')
assert.equal(vista.celda('accion', 'Revisión UDI: conforme'), 'Revisión UDI: conforme')
assert.match(vista.celda('fecha', '2026-12-02T03:00:00Z'), /01/)
assert.equal(solicitudes.filter((s) => s.data).length, 0, 'Consultar y exportar no registra avisos')
vista.seleccionAviso.value = { id_plazo: 12 }
await vista.registrarAviso()
assert.deepEqual(solicitudes.at(-1), {
  url: '/udi/dashboard/plazos/12/aviso',
  data: { confirmar: true },
})
assert.equal(vista.aviso.value, 'Registrado')

contexto.api.get = async () => {
  throw new Error('Sin conexión')
}
await vista.cargarTabla()
assert.equal(vista.reporte.value, null)
assert.match(vista.errorTabla.value, /conectar/)
// Una respuesta cancelada no reemplaza una consulta más reciente.
contexto.api.get = (url, opciones) =>
  new Promise((resolve, reject) => {
    solicitudes.push({ url, ...opciones, resolve, reject })
    opciones.signal.addEventListener('abort', () => reject(new axios.CanceledError()))
  })
const anterior = vista.cargarTabla()
const reciente = vista.cargarTabla()
solicitudes.at(-1).resolve({ data: { ...tabla, total: 20 } })
await Promise.all([anterior, reciente])
assert.equal(vista.reporte.value.total, 20)

console.log(
  'Dashboard UDI: filtros, detalle, exportación, avisos, fechas y concurrencia verificados.',
)
