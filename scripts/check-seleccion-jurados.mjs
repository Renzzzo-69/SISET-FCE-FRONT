import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { computed, ref } from 'vue'
import ts from 'typescript'
import axios from 'axios'

const { descriptor } = parse(readFileSync(new URL('../src/views/UdiPropuestaJuradosView.vue', import.meta.url), 'utf8'))
const source = ts.transpileModule(descriptor.scriptSetup.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  transformers: { before: [() => file => ts.factory.updateSourceFile(file, file.statements.filter(node => !ts.isImportDeclaration(node)))] },
}).outputText.replace('export {};', '')
const clasificacion = new Function(ts.transpileModule(readFileSync(new URL('../src/utils/clasificacionDocentes.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replaceAll('export ', '') + '; return { coincideClasificacion, avisoCategoriaPresidente };')()
let destino
const ruta = { name: 'udi-jurados-propuesta', params: { id: '11' } }
let fallo = false
let posts = 0
const api = {
  get: async (url, opciones) => {
    assert.equal(url, '/udi/propuesta-jurados/opciones')
    assert.equal(opciones.params.expediente_id, 11)
    if (fallo) throw { isAxiosError: true, response: { data: { message: 'La propuesta ya cuenta con documento.' } } }
    return { data: { expedientes: [{ id: 11 }], contexto: { id: 11, id_escuela: 2 }, docentes: [
      { id: 1, id_escuela: 2, misma_escuela: false },
      { id: 2, id_escuela: 4, misma_escuela: true },
      { id: 3, id_escuela: 4, misma_escuela: true },
    ], filtros: { escuelas: [], areas: [] } } }
  },
  post: async (url, formulario) => {
    posts++
    assert.equal(url, '/expedientes/11/designaciones-jurados/propuestas')
    assert.equal(formulario.get('archivo_propuesta').name, 'propuesta.pdf')
    assert.deepEqual([0, 1, 2].map((i) => formulario.get(`jurados[${i}][cargo]`)), ['Presidente', 'Secretario', 'Vocal'])
  },
}
const view = new Function('computed', 'ref', 'onMounted', 'useRoute', 'useRouter', 'api', 'axios', 'setTimeout', 'coincideClasificacion', 'avisoCategoriaPresidente', `${source}\nreturn { seleccionados, docentes, contexto, error, expedienteSeleccionado, cargarDatos, aviso, cargoOcupado, alternarDocente, validarSeleccion, seleccionBloqueada, cambiarSeleccion, cancelar, cargando, guardando, archivoPropuesta, avisoPresidente };`)(computed, ref, () => {}, () => ruta, () => ({ push: async valor => { destino = valor } }), api, axios, () => {}, clasificacion.coincideClasificacion, clasificacion.avisoCategoriaPresidente)
await view.cargarDatos(11)
assert.equal(view.contexto.value.id, 11)
view.docentes.value[0].categoria_docente = 'auxiliar'
view.seleccionados.value = { 1: 'Presidente', 2: 'Secretario', 3: 'Vocal' }
assert.match(view.avisoPresidente.value, /Auxiliar/)
assert.match(view.avisoPresidente.value, /Puede continuar/)
view.cargando.value = false
const cuarto = { id: 4, no_seleccionable: false }
assert.equal(view.seleccionBloqueada(cuarto), true)
assert.equal(view.seleccionBloqueada(view.docentes.value[0]), false)
const casilla = { checked: true }
view.cambiarSeleccion(cuarto, { target: casilla })
assert.equal(casilla.checked, false)
assert.equal(Object.keys(view.seleccionados.value).length, 3)
view.alternarDocente(view.docentes.value[0], true)
assert.equal(view.seleccionados.value[1], 'Presidente')
assert.equal(view.cargoOcupado('Presidente', 2), true)
assert.equal(view.cargoOcupado('Presidente', 1), false)
await view.validarSeleccion()
assert.match(view.aviso.value, /al menos dos docentes de la misma escuela del tesista/)
view.docentes.value[1].id_escuela = 2
await view.validarSeleccion()
assert.match(view.aviso.value, /Adjunte el documento PDF/)
view.archivoPropuesta.value = new File(['pdf'], 'propuesta.pdf')
await view.validarSeleccion()
assert.match(view.avisoPresidente.value, /Auxiliar/)
assert.equal(posts, 1, 'Dos docentes de la escuela y uno externo permiten registrar la propuesta')
view.docentes.value[2].id_escuela = 2
await view.validarSeleccion()
assert.equal(posts, 2, 'Tres docentes de la misma escuela también son válidos')
view.alternarDocente(view.docentes.value[0], false)
assert.equal(view.seleccionBloqueada(cuarto), false)
assert.equal(view.cargoOcupado('Presidente', 2), false)
view.seleccionados.value[2] = 'Presidente'
assert.equal(view.cargoOcupado('Secretario', 3), false)
const template = descriptor.template.content
assert.match(template, /<thead><tr[^>]*><th[^>]*>Acción<\/th>/)
assert.match(template, /:disabled="cargoOcupado\(rol, docente.id\)"/)
assert.match(template, /v-if="aviso" role="alert"/)
assert.match(template, /:disabled="seleccionBloqueada\(docente\)"/)
assert.match(template, /@click="cancelar"/)
assert.doesNotMatch(template, /PlazosExpediente/)
fallo = true
await view.cargarDatos(11)
assert.equal(view.contexto.value, null)
assert.equal(view.docentes.value.length, 0)
assert.equal(view.expedienteSeleccionado.value, 11, 'Un fallo permite reintentar el expediente de la ruta')
assert.match(view.error.value, /ya cuenta con documento/)
await view.validarSeleccion()
assert.match(view.aviso.value, /No se pudo cargar el expediente/)
assert.equal(posts, 2, 'Sin contexto no se permite registrar ni se culpa a la escuela de los docentes')
assert.equal(view.seleccionBloqueada(cuarto), true)
view.archivoPropuesta.value = new File(['pdf'], 'propuesta.pdf')
await view.cancelar()
assert.deepEqual(destino, { name: 'udi-jurados' })
assert.deepEqual(view.seleccionados.value, {})
assert.equal(view.archivoPropuesta.value, null)
assert.equal(view.aviso.value, '')
console.log('OK: contexto del expediente, dos o tres jurados de la escuela, PDF, errores de carga y cancelación en UDI.');
