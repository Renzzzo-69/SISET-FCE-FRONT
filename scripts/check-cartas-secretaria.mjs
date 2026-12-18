import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { computed, ref, watch, nextTick } from 'vue'
import ts from 'typescript'

function vista(ruta, dependencias, exponer) {
  const { descriptor } = parse(readFileSync(new URL(ruta, import.meta.url), 'utf8'))
  const codigo = ts.transpileModule(descriptor.scriptSetup.content, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    transformers: { before: [() => (file) => ts.factory.updateSourceFile(file, file.statements.filter((n) => !ts.isImportDeclaration(n)))] },
  }).outputText.replace('export {};', '')
  return { instancia: new Function(...Object.keys(dependencias), `${codigo}; return { ${exponer} };`)(...Object.values(dependencias)), template: descriptor.template.content }
}
const carta = { archivo: '/api/expedientes/7/documentos/biblioteca/aprobacion-proyecto-1', fecha: '2026-12-17T10:00:00-05:00', por_vencimiento: true, justificacion: 'Venció el plazo sin respuesta del jurado.' }
const archivos = []
let fallaArchivo = false
const { instancia: componente, template: templateCarta } = vista('../src/components/CartaAprobacionProyecto.vue', {
  ref, defineProps: () => ({ carta, codigo: 'EXP-2026-007' }),
  verDocumentoPrivado: async (ruta) => { if (fallaArchivo) throw new Error('Sin acceso'); archivos.push({ ruta, ver: true }) },
  descargarDocumentoPrivado: async (ruta, nombre) => archivos.push({ ruta, nombre }),
}, 'abrir, error, ocupado')
await componente.abrir()
await componente.abrir(true)
assert.deepEqual(archivos, [{ ruta: carta.archivo, ver: true }, { ruta: carta.archivo, nombre: 'Carta-aprobacion-EXP-2026-007' }])
fallaArchivo = true
await componente.abrir()
assert.match(componente.error.value, /No se pudo abrir/)
assert.equal(componente.ocupado.value, false)
assert.match(templateCarta, /v-if="carta.por_vencimiento"/)
assert.match(templateCarta, /carta.justificacion/)
assert.equal([...templateCarta.matchAll(/<button\b/g)].length, [...templateCarta.matchAll(/<button type="button"/g)].length, 'Abrir la carta no envía el formulario de resolución')

let fallaCartas = false
let fallaResoluciones = false
const pendientes = [{ id_expediente: 7, codigo: 'EXP-2026-007', titulo: 'Proyecto', tesistas: 'Ana / Luis', carta }]
const { instancia: bandeja, template: templateBandeja } = vista('../src/views/secretaria/Resoluciones.vue', {
  computed, ref, watch, onMounted: () => {}, useRouter: () => ({}),
  api: { get: async (ruta) => {
    if (ruta.endsWith('/cartas-aprobacion')) {
      if (fallaCartas) throw new Error('Sin cartas')
      return { data: { data: pendientes } }
    }
    if (fallaResoluciones) throw new Error('Sin resoluciones')
    return { data: { metricas: { total: 1 }, resoluciones: [{ id: 1 }] } }
  } },
}, 'cargar, cartasPendientes, resoluciones, error, errorCartas')
await bandeja.cargar()
assert.equal(bandeja.cartasPendientes.value.length, 1)
assert.equal(bandeja.resoluciones.value.length, 1)
fallaCartas = true
await bandeja.cargar()
assert.ok(bandeja.errorCartas.value)
assert.equal(bandeja.error.value, '')
assert.equal(bandeja.resoluciones.value.length, 1, 'Un fallo de cartas no oculta las resoluciones')
fallaCartas = false
fallaResoluciones = true
await bandeja.cargar()
assert.equal(bandeja.errorCartas.value, '')
assert.ok(bandeja.error.value)
assert.equal(bandeja.cartasPendientes.value.length, 1, 'Las cartas se muestran aunque falle el historial de resoluciones')
assert.match(templateBandeja, /expediente: pendiente.id_expediente/)

const { instancia: formulario, template: templateFormulario } = vista('../src/views/secretaria/SubirResolucion.vue', {
  computed, ref, watch, nextTick, onMounted: () => {}, useRouter: () => ({}), useRoute: () => ({ query: { tipo: 'aprobacion_proyecto', expediente: '7' } }),
  api: { get: async () => ({ data: {
    tipos: [{ codigo: 'aprobacion_proyecto', nombre: 'Aprobación de proyecto', requiere_expediente: true }],
    expedientes: [{ id_expediente: 7, codigo: 'EXP-2026-007', tipos_disponibles: ['aprobacion_proyecto'], carta_aprobacion: carta }],
  } }) },
}, 'cargar, tipo, idExpediente, expediente')
await formulario.cargar()
assert.equal(formulario.tipo.value, 'aprobacion_proyecto')
assert.equal(formulario.idExpediente.value, 7)
assert.deepEqual(formulario.expediente.value.carta_aprobacion, carta)
assert.match(templateFormulario, /<CartaAprobacionProyecto v-if="expediente.carta_aprobacion"/)
assert.match(templateFormulario, /No hay una carta de aprobación adjunta/)
console.log('OK: cartas en Secretaría, consulta privada, justificación, fallos parciales y formulario preseleccionado.')
