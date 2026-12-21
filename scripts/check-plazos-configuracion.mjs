import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { computed, ref, watch, nextTick } from 'vue'
import ts from 'typescript'

// Comprueba el menú que realmente monta la ruta de Decanatura.
const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
const layout = readFileSync(new URL('../src/layouts/DecanaturaLayout.vue', import.meta.url), 'utf8')
const sidebar = readFileSync(new URL('../src/components/DecanaturaSidebar.vue', import.meta.url), 'utf8')
assert.match(router, /path: '\/decanatura',[\s\S]*?component: DecanaturaLayout/)
assert.match(layout, /import DecanaturaSidebar from '@\/components\/DecanaturaSidebar.vue'/)
assert.match(layout, /SecretariaSidebar : DecanaturaSidebar/)
assert.match(sidebar, /:to="\{ name: 'decanatura-plazos' \}"/)
assert.match(router, /name: 'decanatura-plazos', component: \(\) => import\('@\/views\/decanatura\/PlazosView.vue'\)/)

function cargarVista(ruta, dependencias, exponer) {
  const { descriptor } = parse(readFileSync(new URL(ruta, import.meta.url), 'utf8'))
  const codigo = ts.transpileModule(descriptor.scriptSetup.content, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    transformers: { before: [() => (file) => ts.factory.updateSourceFile(file, file.statements.filter((n) => !ts.isImportDeclaration(n)))] },
  }).outputText.replace('export {};', '')
  return { vista: new Function(...Object.keys(dependencias), `${codigo}; return { ${exponer} };`)(...Object.values(dependencias)), template: descriptor.template.content }
}
let enviado
const registro = [{ codigo: 'TES-ESPERA', duracion: 150, unidad: 'habiles' }]
const { vista: configuracion } = cargarVista('../src/views/decanatura/PlazosView.vue', {
  ref, onMounted: () => {}, axios: { isAxiosError: () => false },
  api: { get: async () => ({ data: { data: structuredClone(registro) } }), put: async (url, datos) => { enviado = { url, datos }; return { data: { data: datos.plazos, message: 'Guardados' } } } },
}, 'plazos, cargar, guardar, error, mensaje')
await configuracion.cargar()
configuracion.plazos.value[0].duracion = 0
await configuracion.guardar()
assert.equal(enviado, undefined)
assert.ok(configuracion.error.value)
configuracion.plazos.value[0].duracion = 120
await configuracion.guardar()
assert.deepEqual(enviado, { url: '/decanatura/plazos', datos: { plazos: [{ codigo: 'TES-ESPERA', duracion: 120 }] } })
assert.equal(configuracion.mensaje.value, 'Guardados')

let peticiones = 0
const { vista, template } = cargarVista('../src/views/ExpedienteDetalleView.vue', {
  computed, ref, watch, nextTick, onMounted: () => {},
  useRoute: () => ({ params: { id: 7 }, query: {}, hash: '' }), useRouter: () => ({}),
  useAuthStore: () => ({ usuario: { alumno: { id_alumno: 5 } }, tieneRol: () => true }),
  api: { get: async () => ({ data: { areas: [], sublineas: [], docentes: [] } }), post: async () => { peticiones++ } },
  axios: { isAxiosError: () => false },
}, 'detalle, tipoInforme, bloqueadoPorEspera, puedeEnviarTesisFinal, abrirFormularioInforme, registrarInforme, errorInforme, formularioInforme')
vista.detalle.value = {
  id_expediente: 7, etapa_actual: { codigo: 'fase_tesis_informe_final' }, estado_actual: { codigo: 'fase_tesis_habilitada' },
  tesista_1: { id_alumno: 5 }, informes: [{ es_tesis: 0, version: 1, titulo: 'Proyecto', id_asesor: 2 }],
  espera_tesis: { cumplida: false, mensaje: 'Falta completar el periodo mínimo de 150 días hábiles.' },
}
await vista.abrirFormularioInforme()
assert.equal(vista.tipoInforme.value, 1)
assert.equal(vista.bloqueadoPorEspera.value, true)
await vista.registrarInforme()
assert.equal(peticiones, 0, 'No se envía un informe durante la espera')
assert.match(vista.errorInforme.value, /150/)
assert.equal(vista.puedeEnviarTesisFinal.value, false)
assert.match(template, /<fieldset[^>]*:disabled="[^"]*bloqueadoPorEspera"/)
assert.match(template, /<button type="submit"[^>]*:disabled="[^"]*bloqueadoPorEspera"/)
vista.detalle.value.espera_tesis.cumplida = true
assert.equal(vista.bloqueadoPorEspera.value, false)
delete vista.detalle.value.espera_tesis
assert.equal(vista.bloqueadoPorEspera.value, true, 'No se habilita sin confirmación del servidor')
console.log('OK: configuración de plazos, formulario visible y bloqueado, y registro impedido durante la espera.')
