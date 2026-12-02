import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { ref } from 'vue'
import ts from 'typescript'

const { descriptor } = parse(readFileSync(new URL('../src/components/HistorialCambios.vue', import.meta.url), 'utf8'))
const source = ts.transpileModule(descriptor.scriptSetup.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  transformers: { before: [() => file => ts.factory.updateSourceFile(file, file.statements.filter(node => !ts.isImportDeclaration(node)))] },
}).outputText.replace('export {};', '')
let cargar
let resolver
let rechazar = false
const peticiones = []
const api = {
  get: async (url, opciones) => {
    peticiones.push({ url, opciones })
    if (rechazar) throw new Error('Red no disponible')
    return new Promise((resolve) => { resolver = resolve })
  },
}
const props = { expediente: 7 }
let emisiones = 0
const vista = new Function('ref', 'watch', 'defineProps', 'defineEmits', 'api', 'axios', `${source}\nreturn { cambios, error, presentar, seleccionarArchivo, enviando };`)(ref, (_, callback) => { cargar = callback }, () => props, () => () => { emisiones += 1 }, api, { isAxiosError: error => Boolean(error.response) })
let limpiar
let pendiente = cargar(7, undefined, (callback) => { limpiar = callback })
resolver({ data: { data: [{ id: 1, fecha_ejecucion: null }, { id: 2, fecha_ejecucion: '2026-11-23' }] } })
await pendiente
assert.deepEqual(vista.cambios.value.map((c) => c.id), [2])
assert.equal(peticiones[0].url, '/cambios-integrantes')
assert.equal(peticiones[0].opciones.params.id_expediente, 7)
pendiente = cargar(7, undefined, (callback) => { limpiar = callback })
const resolverAnterior = resolver
limpiar()
const actual = cargar(8, 7, () => {})
resolver({ data: { data: [{ id: 8, fecha_ejecucion: '2026-11-23' }] } })
await actual
resolverAnterior({ data: { data: [{ id: 7, fecha_ejecucion: '2026-11-23' }] } })
await pendiente
assert.deepEqual(vista.cambios.value.map((c) => c.id), [8], 'Una consulta anterior no debe mostrar datos de otro expediente')
rechazar = true
await cargar(8, 8, () => {})
assert.match(vista.error.value, /No se pudo cargar/)
assert.deepEqual(vista.cambios.value, [])
const cargas = []
let fallaPost = false
api.post = async (url, datos) => {
  cargas.push({ url, datos })
  if (fallaPost) throw { response: { data: { message: 'El cambio ya fue atendido.' } } }
}
const cambioAsesor = { id: 3, tipo: 'asesor', pendiente_archivo: true, puede_actualizar_archivo: true }
await vista.presentar(cambioAsesor)
assert.match(vista.error.value, /Seleccione un archivo/)
vista.seleccionarArchivo({ target: { files: [new File(['pdf'], 'informe.pdf')] } })
await vista.presentar({ ...cambioAsesor, tipo: 'jurado' })
await vista.presentar({ ...cambioAsesor, puede_actualizar_archivo: false })
assert.equal(cargas.length, 0, 'Ni jurados ni UDI deben habilitar una carga')
fallaPost = true
await vista.presentar(cambioAsesor)
assert.equal(vista.error.value, 'El cambio ya fue atendido.')
assert.equal(vista.enviando.value, false)
fallaPost = false
await vista.presentar(cambioAsesor)
assert.equal(cargas.at(-1).url, '/cambios-integrantes/3/archivo')
assert.deepEqual([...cargas.at(-1).datos.keys()], ['archivo_informe'])
assert.equal(cambioAsesor.pendiente_archivo, false)
assert.equal(cambioAsesor.puede_actualizar_archivo, false)
assert.equal(emisiones, 1)
const rutas = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
assert.doesNotMatch(rutas, /secretaria-cambios|decanatura-cambios|CambiosIntegrantesView/)
assert.equal(existsSync(new URL('../src/views/CambiosIntegrantesView.vue', import.meta.url)), false)
console.log('OK: consulta de cambios ejecutados, errores y cambio de expediente; sin pantallas de escritura de otros roles.')
