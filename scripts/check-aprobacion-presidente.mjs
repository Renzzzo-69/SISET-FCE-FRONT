import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { computed, ref } from 'vue'
import axios from 'axios'
import ts from 'typescript'

const { descriptor } = parse(readFileSync(new URL('../src/views/docente/jurado/DetalleExpediente.vue', import.meta.url), 'utf8'))
const codigo = ts.transpileModule(descriptor.scriptSetup.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  transformers: { before: [() => (file) => ts.factory.updateSourceFile(file, file.statements.filter((n) => !ts.isImportDeclaration(n)))] },
}).outputText.replace('export {};', '')
const peticiones = []
let rechazar = false
const recibido = { expediente: { etapa_codigo: 'aprobacion_proyecto', estado_codigo: 'pendiente_resolucion_aprobacion_proyecto' }, aprobacion_proyecto: { es_presidente: true, puede_subir: false, documento: { archivo: '/aprobacion.pdf' } } }
const api = {
  get: async () => ({ data: recibido }),
  post: async (url, datos) => {
    peticiones.push({ url, datos })
    if (rechazar) throw new axios.AxiosError('Error', '422', undefined, undefined, { data: { errors: { justificacion: ['La justificación es obligatoria.'] } } })
    return { data: { message: 'Aprobación registrada' } }
  },
}
const vista = new Function('computed', 'ref', 'watch', 'defineProps', 'useRouter', 'api', 'axios', `${codigo}; return { detalle, archivoAprobacion, justificacionAprobacion, errorDocumentoAprobacion, subiendoAprobacion, registrarDocumentoAprobacion, seleccionarDocumentoAprobacion, evaluacionBloqueada, registrarEvaluacion };`)(
  computed, ref, () => {}, () => ({ id: 7, kind: 'proyecto', status: 'revision', responsibility: 'jurado' }), () => ({}), api, axios,
)
vista.detalle.value = { aprobacion_proyecto: { es_presidente: true, puede_subir: false, requiere_justificacion: false, documento: null } }
await vista.registrarDocumentoAprobacion()
assert.equal(peticiones.length, 0, 'No se permite enviar antes de cumplir las condiciones')
vista.detalle.value.aprobacion_proyecto.puede_subir = true
await vista.registrarDocumentoAprobacion()
assert.match(vista.errorDocumentoAprobacion.value, /PDF/)
const input = { files: [new File(['texto'], 'invalido.txt', { type: 'text/plain' })], value: 'invalido.txt' }
vista.seleccionarDocumentoAprobacion({ target: input })
assert.equal(vista.archivoAprobacion.value, null)
assert.equal(input.value, '')
vista.archivoAprobacion.value = new File(['%PDF'], 'aprobacion.pdf', { type: 'application/pdf' })
vista.detalle.value.aprobacion_proyecto.requiere_justificacion = true
vista.justificacionAprobacion.value = ' '.repeat(40)
await vista.registrarDocumentoAprobacion()
assert.equal(peticiones.length, 0)
assert.match(vista.errorDocumentoAprobacion.value, /20 caracteres/)
vista.justificacionAprobacion.value = 'Venció el plazo sin respuesta de los jurados.'
rechazar = true
await vista.registrarDocumentoAprobacion()
assert.match(vista.errorDocumentoAprobacion.value, /justificación es obligatoria/)
assert.equal(vista.subiendoAprobacion.value, false)
rechazar = false
await vista.registrarDocumentoAprobacion()
assert.equal(peticiones[1].url, '/docente/expedientes/7/aprobacion-proyecto')
assert.equal(peticiones[1].datos.get('archivo').name, 'aprobacion.pdf')
assert.equal(peticiones[1].datos.get('justificacion'), 'Venció el plazo sin respuesta de los jurados.')
assert.equal(vista.archivoAprobacion.value, null)
assert.ok(vista.detalle.value.aprobacion_proyecto.documento)
assert.equal(vista.evaluacionBloqueada.value, true, 'El envío a Secretaría bloquea evaluaciones posteriores')
await vista.registrarEvaluacion('Aprobado')
assert.equal(peticiones.length, 2, 'No se registra una evaluación después del envío a Secretaría')
assert.match(descriptor.template.content, /<fieldset[^>]*:disabled="[^"]*!detalle.aprobacion_proyecto.puede_subir"/)
console.log('OK: aprobación del presidente, bloqueo previo, PDF obligatorio, justificación y errores del servidor.')
