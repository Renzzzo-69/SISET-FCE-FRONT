// Ejecutar: node scripts/check-reporte-decanatura.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { computed, ref } from 'vue'
import ts from 'typescript'
import axios from 'axios'
import ExcelJS from 'exceljs'

const { descriptor } = parse(readFileSync(new URL('../src/views/decanatura/Reportes.vue', import.meta.url), 'utf8'))
const source = ts.transpileModule(descriptor.scriptSetup.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  transformers: { before: [() => (file) => ts.factory.updateSourceFile(file, file.statements.filter((node) => !ts.isImportDeclaration(node)))] },
}).outputText.replace('export {};', '')
const pendientes = []
const api = { get: (url, config) => new Promise((resolve, reject) => pendientes.push({ url, config, resolve, reject })) }
const archivos = []
let descargas = 0
const vista = new Function('computed', 'ref', 'onMounted', 'defineOptions', 'api', 'axios', 'document', 'URL', `${source}; return { reporte, filtros, filtrosAplicados, cargando, error, cargar, exportar, exportando, filas };`)(
  computed, ref, () => {}, () => {}, api, axios,
  { createElement: () => ({ click: () => descargas++ }) },
  { createObjectURL: (blob) => { archivos.push(blob); return 'blob:reporte' }, revokeObjectURL: () => {} },
)
const datos = {
  metricas: { total: 12, activos: 12, inactivos: 0, finalizados: 0, porcentaje_finalizados: 0, escuelas: 1 },
  distribuciones: { escuelas: [{ nombre: 'Contabilidad', total: 12 }], etapas: [], estados: [] },
  catalogos: { escuelas: [{ id: 1, nombre: 'Contabilidad' }, { id: 2, nombre: 'Economía' }], etapas: [] },
  expedientes: Array.from({ length: 12 }, (_, i) => ({
    expediente: `EXP-2026-${i+1}`, tesista: 'López Ríos, Ana', co_tesista: i ? null : 'Díaz Pérez, Luis',
    proyecto: i ? 'Título vigente del proyecto' : '=Texto literal del proyecto',
    escuela: 'Contabilidad', etapa: 'Registro', estado: 'Pendiente', situacion: 'Activo', fecha: '2026-12-17T12:00:00-05:00',
  })),
}
await vista.exportar()
assert.equal(descargas, 0, 'No exporta durante la carga inicial')
vista.filtros.value.id_escuela = '1'
const carga = vista.cargar()
assert.equal(pendientes[0].url, '/decanatura/reportes')
assert.deepEqual(pendientes[0].config.params, { id_escuela: '1' })
pendientes[0].resolve({ data: datos })
await carga
assert.equal(vista.filas.value.length, 10, 'La tabla pagina el resultado')
vista.filtros.value.id_escuela = '2'
await vista.exportar()
assert.equal(descargas, 1)
assert.equal(vista.exportando.value, false)
const libro = new ExcelJS.Workbook()
await libro.xlsx.load(await archivos[0].arrayBuffer())
const detalle = libro.getWorksheet('Tesistas y proyectos')
assert.equal(detalle.rowCount, 16, 'Excel incluye todos los resultados, además de los encabezados')
assert.equal(detalle.getCell('B5').value, 'López Ríos, Ana')
assert.equal(detalle.getCell('C5').value, 'Díaz Pérez, Luis')
assert.equal(detalle.getCell('D5').value, '=Texto literal del proyecto', 'Los títulos se exportan como texto')
assert.equal(detalle.getCell('C6').value, 'Sin segundo tesista')
assert.equal(detalle.getCell('D16').value, 'Título vigente del proyecto')
assert.equal(detalle.getCell('I5').numFmt, 'dd/mm/yyyy')
assert.ok(detalle.getRow(5).height >= 46)
assert.equal(libro.getWorksheet('Resumen ejecutivo').getCell('B17').value, 'Contabilidad', 'El Excel describe los filtros aplicados y no los cambios pendientes')

const anterior = vista.cargar()
const actual = vista.cargar()
pendientes[2].resolve({ data: { ...datos, expedientes: [] } })
await actual
pendientes[1].resolve({ data: datos })
await anterior
assert.equal(vista.reporte.value.expedientes.length, 0, 'Una respuesta anterior no reemplaza el último resultado')
await vista.exportar()
assert.equal(descargas, 1, 'No exporta resultados vacíos')

const fallida = vista.cargar()
pendientes[3].reject(new Error('Sin conexión'))
await fallida
assert.match(vista.error.value, /No se pudo cargar/)
await vista.exportar()
assert.equal(descargas, 1, 'No exporta después de una carga fallida')
assert.match(descriptor.template.content, /f\.co_tesista/)
assert.match(descriptor.template.content, /f\.proyecto/)
assert.match(readFileSync(new URL('../src/components/AppNavigation.vue', import.meta.url), 'utf8'), /ruta: 'decanatura-reportes'/)
console.log('OK: ambos tesistas, proyecto, paginación, Excel completo, filtros aplicados, respuestas fuera de orden y errores.')
