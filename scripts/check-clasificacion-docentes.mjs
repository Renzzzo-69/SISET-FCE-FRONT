import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { ref, computed, reactive, watch } from 'vue'
import ts from 'typescript'

const options = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
const util = ts.transpileModule(readFileSync(new URL('../src/utils/clasificacionDocentes.ts', import.meta.url), 'utf8'), { compilerOptions: options }).outputText.replaceAll('export ', '')
const { coincideClasificacion, avisoCategoriaPresidente, etiquetaClasificacion } = new Function(`${util}; return { coincideClasificacion, avisoCategoriaPresidente, etiquetaClasificacion };`)()
assert.equal(etiquetaClasificacion(null), 'Sin registrar')
assert.equal(etiquetaClasificacion('principal'), 'Principal')
assert.equal(avisoCategoriaPresidente('principal'), '')
assert.match(avisoCategoriaPresidente(null), /no tiene categoría registrada/)

function vista(nombre, propiedades, api = {}) {
  const { descriptor } = parse(readFileSync(new URL(`../src/views/${nombre}.vue`, import.meta.url), 'utf8'))
  const source = ts.transpileModule(descriptor.scriptSetup.content, {
    compilerOptions: options,
    transformers: { before: [() => file => ts.factory.updateSourceFile(file, file.statements.filter(node => !ts.isImportDeclaration(node)))] },
  }).outputText.replace('export {};', '')
  return new Function('ref', 'computed', 'reactive', 'watch', 'onMounted', 'useRoute', 'useRouter', 'api', 'axios', 'coincideClasificacion', 'avisoCategoriaPresidente', `${source}; return { ${propiedades} };`)(ref, computed, reactive, watch, () => {}, () => ({ name: 'udi-jurados-propuesta', params: { id: '11' } }), () => ({ push() {} }), api, { isAxiosError: () => false }, coincideClasificacion, avisoCategoriaPresidente)
}

for (const nombre of ['UdiPropuestaJuradosView', 'decanatura/AsignacionIndividualJurados']) {
  const v = vista(nombre, 'docentes, docentesFiltrados, seleccionados, condicionSeleccionada, categoriaSeleccionada, escuelaSeleccionada, avisoPresidente')
  v.docentes.value = [
    { id: 1, nombre: 'Ana', id_escuela: 1, id_area: 1, condicion_laboral: 'nombrado', categoria_docente: 'principal' },
    { id: 2, nombre: 'Luis', id_escuela: 1, id_area: 1, condicion_laboral: 'contratado', categoria_docente: 'auxiliar' },
    { id: 3, nombre: 'Marta', id_escuela: 2, id_area: 1, condicion_laboral: null, categoria_docente: null },
  ]
  v.seleccionados.value = { 2: 'Presidente' }
  assert.match(v.avisoPresidente.value, /Auxiliar/)
  v.condicionSeleccionada.value = 'nombrado'
  assert.deepEqual(v.docentesFiltrados.value.map(d => d.id), [1])
  assert.match(v.avisoPresidente.value, /Auxiliar/, 'El aviso considera al presidente aunque un filtro lo oculte')
  assert.equal(v.seleccionados.value[2], 'Presidente', 'Filtrar conserva la selección')
  v.categoriaSeleccionada.value = 'auxiliar'
  assert.equal(v.docentesFiltrados.value.length, 0)
  v.condicionSeleccionada.value = ''
  assert.deepEqual(v.docentesFiltrados.value.map(d => d.id), [2])
  v.categoriaSeleccionada.value = 'sin_registrar'
  assert.deepEqual(v.docentesFiltrados.value.map(d => d.id), [3])
  v.escuelaSeleccionada.value = 1
  assert.equal(v.docentesFiltrados.value.length, 0)
  v.seleccionados.value = { 1: 'Presidente' }
  assert.equal(v.avisoPresidente.value, '')
  v.seleccionados.value = { 3: 'Presidente' }
  assert.match(v.avisoPresidente.value, /no tiene categoría registrada/)
}

let enviado
const api = { put: async (_url, data) => { enviado = data; return { data: { data: { ...data, id_docente: 1, grado: [], lineas: [] } } } } }
const mantenimiento = vista('UdiDocentesView', 'docentes, filtrados, condicion, categoria, abrir, formulario, guardar, dialogo', api)
mantenimiento.dialogo.value = { showModal() {}, close() {} }
const docente = { id_docente: 1, nombres: 'Ana', apellido_paterno: 'Rojas', apellido_materno: 'Díaz', grado: [], lineas: [], condicion_laboral: 'nombrado', categoria_docente: 'principal' }
mantenimiento.docentes.value = [docente]
mantenimiento.abrir(docente)
assert.equal(mantenimiento.formulario.condicion_laboral, 'nombrado')
assert.equal(mantenimiento.formulario.categoria_docente, 'principal')
mantenimiento.formulario.condicion_laboral = 'contratado'
mantenimiento.formulario.categoria_docente = 'auxiliar'
await mantenimiento.guardar()
assert.equal(enviado.condicion_laboral, 'contratado')
assert.equal(enviado.categoria_docente, 'auxiliar')
mantenimiento.condicion.value = 'nombrado'
assert.equal(mantenimiento.filtrados.value.length, 0)
mantenimiento.condicion.value = 'contratado'
mantenimiento.categoria.value = 'auxiliar'
assert.equal(mantenimiento.filtrados.value.length, 1)
mantenimiento.abrir()
assert.equal(mantenimiento.formulario.condicion_laboral, null)
assert.equal(mantenimiento.formulario.categoria_docente, null)
console.log('OK: mantenimiento de docentes, filtros combinados en UDI/Decanatura y aviso de presidencia sin bloquear.')
