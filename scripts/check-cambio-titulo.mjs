import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { ref } from 'vue'
import ts from 'typescript'

const { descriptor } = parse(readFileSync(new URL('../src/components/CambiosTituloProyecto.vue', import.meta.url), 'utf8'))
const source = ts.transpileModule(descriptor.scriptSetup.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  transformers: { before: [() => file => ts.factory.updateSourceFile(file, file.statements.filter(node => !ts.isImportDeclaration(node)))] },
}).outputText.replace('export {};', '')
const props = { expediente: 7 }
const peticiones = []
let resolver
let fallaPost = false
let fallaGet = false
let respuestaInmediata = false
let emisiones = 0
const api = {
  get: async (url) => {
    peticiones.push(url)
    if (fallaGet) throw new Error('Sin red')
    if (respuestaInmediata) return { data: { data: [] } }
    return new Promise(resolve => { resolver = resolve })
  },
  post: async (url, datos) => {
    peticiones.push({ url, datos })
    if (fallaPost) throw { response: { data: { message: 'El expediente ya pasó a tesis.' } } }
  },
}
const vista = new Function('ref', 'watch', 'onBeforeUnmount', 'defineProps', 'defineEmits', 'api', 'axios', `${source}\nreturn { cargar, presentar, seleccionarArchivo, cambios, error, exito, archivo, enviando };`)(
  ref, () => {}, () => {}, () => props, () => () => { emisiones += 1 }, api, { isAxiosError: error => Boolean(error.response) },
)
const cambio = { id: 2, puede_actualizar_archivo: true }
const primera = vista.cargar(7)
const resolverPrimera = resolver
props.expediente = 8
const segunda = vista.cargar(8)
resolver({ data: { data: [{ ...cambio, titulo_nuevo: 'Actual' }] } })
await segunda
resolverPrimera({ data: { data: [{ titulo_nuevo: 'Respuesta obsoleta' }] } })
await primera
assert.equal(vista.cambios.value[0].titulo_nuevo, 'Actual')
assert.deepEqual(peticiones.slice(0, 2), ['/expedientes/7/cambios-titulo', '/expedientes/8/cambios-titulo'])
await vista.presentar(cambio)
assert.match(vista.error.value, /Seleccione un archivo/)
vista.seleccionarArchivo({ target: { files: [new File(['archivo'], 'proyecto.exe')] } })
await vista.presentar(cambio)
assert.match(vista.error.value, /PDF o DOCX/)
vista.seleccionarArchivo({ target: { files: [new File(['%PDF-1.4'], 'proyecto.pdf')] } })
await vista.presentar({ ...cambio, puede_actualizar_archivo: false })
assert.equal(peticiones.length, 2, 'UDI no debe presentar archivos')
fallaPost = true
await vista.presentar(cambio)
assert.equal(vista.error.value, 'El expediente ya pasó a tesis.')
assert.equal(vista.enviando.value, false)
fallaPost = false
respuestaInmediata = true
await vista.presentar(cambio)
assert.match(vista.exito.value, /desde cero/)
assert.equal(emisiones, 1)
const ultimaCarga = peticiones.filter(item => typeof item === 'object').at(-1)
assert.equal(ultimaCarga.url, '/expedientes/8/cambios-titulo/2/archivo')
assert.deepEqual([...ultimaCarga.datos.keys()], ['archivo_proyecto'], 'El título no lo decide el cliente')
fallaGet = true
await vista.cargar(8)
assert.match(vista.error.value, /No se pudo cargar/)
assert.deepEqual(vista.cambios.value, [])
assert.match(descriptor.template.content, /v-if="cambio.puede_actualizar_archivo"/)
assert.doesNotMatch(descriptor.template.content, /v-model.*titulo/)
console.log('OK: historial por expediente, respuestas obsoletas, permisos de carga, archivo requerido, título no editable y errores.')
