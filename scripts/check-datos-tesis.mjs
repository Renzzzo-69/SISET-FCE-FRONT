// Ejecutar: node scripts/check-datos-tesis.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { computed, ref, watch, nextTick } from 'vue'
import ts from 'typescript'
import axios from 'axios'

const { descriptor } = parse(readFileSync(new URL('../src/views/ExpedienteDetalleView.vue', import.meta.url), 'utf8'))
const source = ts.transpileModule(descriptor.scriptSetup.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  transformers: { before: [() => (file) => ts.factory.updateSourceFile(file, file.statements.filter((node) => !ts.isImportDeclaration(node)))] },
}).outputText.replace('export {};', '')
const proyecto = {
  es_tesis: 0, version: 2, titulo: 'Proyecto aprobado',
  id_area_investigacion: 4, id_sublinea_investigacion: 8,
  area_nombre: 'Área aprobada', linea_nombre: 'Línea aprobada', sublinea_nombre: 'Sublínea aprobada',
  id_asesor: 3, id_coasesor: 5,
}
const expediente = {
  id_expediente: 7, tesista_1: { id_alumno: 10 },
  etapa_actual: { codigo: 'fase_tesis_informe_final' },
  estado_actual: { codigo: 'fase_tesis_habilitada' },
  espera_tesis: { cumplida: true },
  informes: [proyecto, { ...proyecto, version: 1, titulo: 'Proyecto anterior' }],
}
const peticiones = []
const api = {
  // Los datos aprobados siguen visibles aunque sus catálogos hayan sido desactivados.
  get: async (url) => ({ data: url.endsWith('/catalogos') ? { areas: [], sublineas: [], docentes: [] }
    : { data: url.endsWith('/revision-documentaria') ? { revision: null } : expediente } }),
  post: async (url, datos) => { peticiones.push({ url, datos }); return { data: {} } },
}
const vista = new Function('computed', 'ref', 'watch', 'nextTick', 'onMounted', 'useRoute', 'useRouter', 'useAuthStore', 'api', 'axios', `${source}; return { detalle, tipoInforme, formularioInforme, datosInvestigacion, abrirFormularioInforme, cerrarFormularioInforme, registrarInforme };`)(
  computed, ref, watch, nextTick, () => {}, () => ({ params: { id: '7' }, query: {} }), () => ({}),
  () => ({ usuario: { alumno: { id_alumno: 10 } }, tieneRol: () => true }), api, axios,
)
vista.detalle.value = expediente
await vista.abrirFormularioInforme()
assert.equal(vista.tipoInforme.value, 1)
assert.equal(vista.formularioInforme.value.titulo, proyecto.titulo)
assert.equal(vista.formularioInforme.value.id_area_investigacion, 4)
assert.equal(vista.formularioInforme.value.id_sublinea_investigacion, 8)
assert.equal(vista.formularioInforme.value.id_asesor, 3)
assert.equal(vista.formularioInforme.value.id_coasesor, 5)
assert.equal(vista.datosInvestigacion.value.linea_nombre, 'Línea aprobada')
vista.cerrarFormularioInforme()
await vista.abrirFormularioInforme()
assert.equal(vista.formularioInforme.value.id_area_investigacion, 4, 'Reabrir conserva la precarga')
vista.formularioInforme.value.resumen = 'Contenido del informe final'
vista.formularioInforme.value.archivo = new File(['%PDF'], 'tesis.pdf', { type: 'application/pdf' })
await vista.registrarInforme()
assert.equal(peticiones.length, 1)
assert.equal(peticiones[0].datos.get('titulo'), 'Proyecto aprobado')
assert.equal(peticiones[0].datos.get('id_area_investigacion'), '4')
assert.equal(peticiones[0].datos.get('id_sublinea_investigacion'), '8')
assert.equal(peticiones[0].datos.get('resumen'), 'Contenido del informe final')

// Una versión histórica de tesis no redefine los datos del proyecto aprobado.
vista.detalle.value.informes.push({ ...proyecto, es_tesis: 1, version: 9, titulo: 'Dato histórico distinto', id_area_investigacion: 99, id_asesor: 6 })
await vista.abrirFormularioInforme()
assert.equal(vista.formularioInforme.value.titulo, 'Proyecto aprobado')
assert.equal(vista.formularioInforme.value.id_area_investigacion, 4)
assert.equal(vista.formularioInforme.value.id_asesor, 6, 'Conserva cambios de asesor autorizados en tesis')
for (const campo of ['area_nombre', 'linea_nombre', 'sublinea_nombre']) {
  assert.match(descriptor.template.content, new RegExp(`<input[^>]*datosInvestigacion\\?\\.${campo}[^>]*disabled`))
}
assert.match(descriptor.template.content, /:readonly="Boolean\(tituloRegistrado\)"/)
console.log('OK: datos aprobados precargados y bloqueados, reapertura, catálogos inactivos y envío de contenido de tesis.')
