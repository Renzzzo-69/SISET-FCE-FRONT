<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type ExcelJS from 'exceljs'
import api from '@/services/api'
import axios from 'axios'

defineOptions({ name: 'ReportesDecanatura' })

interface Item { nombre: string; total: number }
interface Fila { expediente: string; tesista: string; co_tesista: string | null; proyecto: string | null; escuela: string; etapa: string; estado: string; situacion: string; fecha: string }
interface Reporte {
  metricas: { total: number; activos: number; inactivos: number; finalizados: number; porcentaje_finalizados: number; escuelas: number }
  distribuciones: { escuelas: Item[]; etapas: Item[]; estados: Item[] }
  catalogos: { escuelas: { id: number; nombre: string }[]; etapas: { codigo: string; nombre: string }[] }
  expedientes: Fila[]
}
const vacio: Reporte = { metricas: { total: 0, activos: 0, inactivos: 0, finalizados: 0, porcentaje_finalizados: 0, escuelas: 0 }, distribuciones: { escuelas: [], etapas: [], estados: [] }, catalogos: { escuelas: [], etapas: [] }, expedientes: [] }
const reporte = ref<Reporte>(vacio)
const filtros = ref({ id_escuela: '', situacion: '', etapa: '', desde: '', hasta: '' })
const filtrosAplicados = ref({ ...filtros.value })
const exportando = ref(false)
let ultimaCarga = 0
const cargando = ref(true), error = ref(''), mesesGrafico = ref('6'), pagina = ref(1)
const porPagina = 10
const porcentajeActivos = computed(() => reporte.value.metricas.total ? Math.round(reporte.value.metricas.activos * 100 / reporte.value.metricas.total) : 0)
const dona = computed(() => ({ background: reporte.value.metricas.total ? `conic-gradient(#0f766e 0 ${porcentajeActivos.value}%,#cbd5e1 ${porcentajeActivos.value}% 100%)` : '#e2e8f0' }))
const maxEscuela = computed(() => Math.max(1, ...reporte.value.distribuciones.escuelas.map(i => i.total)))
const etapasVisibles = computed(() => {
  if (reporte.value.distribuciones.etapas.length) return reporte.value.distribuciones.etapas
  const conteo = new Map<string, number>()
  reporte.value.expedientes.forEach(i => conteo.set(i.etapa || 'Sin etapa', (conteo.get(i.etapa || 'Sin etapa') ?? 0) + 1))
  return [...conteo.entries()].map(([nombre, total]) => ({ nombre, total })).sort((a, b) => b.total - a.total)
})
const maxEtapa = computed(() => Math.max(1, ...etapasVisibles.value.map(i => i.total)))
const estados = computed(() => reporte.value.distribuciones.estados.slice(0, 6))
const totalEstados = computed(() => Math.max(1, estados.value.reduce((s, i) => s + i.total, 0)))
const filtrosActivos = computed(() => Object.values(filtros.value).filter(Boolean).length)
const paginas = computed(() => Math.max(1, Math.ceil(reporte.value.expedientes.length / porPagina)))
const filas = computed(() => reporte.value.expedientes.slice((pagina.value - 1) * porPagina, pagina.value * porPagina))
const tendencia = computed(() => {
  const n = Number(mesesGrafico.value), hoy = new Date()
  const meses = Array.from({ length: n }, (_, j) => { const f = new Date(hoy.getFullYear(), hoy.getMonth() - n + 1 + j, 1); return { clave: `${f.getFullYear()}-${String(f.getMonth()+1).padStart(2,'0')}`, nombre: f.toLocaleDateString('es-PE',{month:'short'}).replace('.',''), total: 0 } })
  reporte.value.expedientes.forEach(i => { const f = new Date(i.fecha); const m = meses.find(x => x.clave === `${f.getFullYear()}-${String(f.getMonth()+1).padStart(2,'0')}`); if (m) m.total++ })
  return meses
})
const maxTendencia = computed(() => Math.max(1, ...tendencia.value.map(i => i.total)))
const puntos = computed(() => tendencia.value.map((i,j,a) => ({...i, x: a.length === 1 ? 50 : 6+j*88/(a.length-1), y: 88-i.total*70/maxTendencia.value})))

async function cargar() {
  const carga = ++ultimaCarga
  const seleccion = { ...filtros.value }
  cargando.value = true; error.value = ''; pagina.value = 1
  try {
    const params = Object.fromEntries(Object.entries(seleccion).filter(([,v]) => v !== ''))
    const { data } = await api.get<Reporte>('/decanatura/reportes', { params })
    if (carga !== ultimaCarga) return
    reporte.value = data; filtrosAplicados.value = seleccion
  }
  catch (e: unknown) {
    if (carga === ultimaCarga) error.value = (axios.isAxiosError(e) && e.response?.data?.message) || 'No se pudo cargar el reporte analítico.'
  }
  finally { if (carga === ultimaCarga) cargando.value = false }
}
function limpiar() { filtros.value = {id_escuela:'',situacion:'',etapa:'',desde:'',hasta:''}; cargar() }
function situacion(v:string) { filtros.value.situacion = filtros.value.situacion === v ? '' : v; cargar() }
function escuela(nombre:string) { const i=reporte.value.catalogos.escuelas.find(x=>x.nombre===nombre); if(i){ filtros.value.id_escuela=String(i.id); cargar() } }
function etapa(nombre:string) { const i=reporte.value.catalogos.etapas.find(x=>x.nombre===nombre); if(i){ filtros.value.etapa=i.codigo; cargar() } }
async function exportar() {
  if (cargando.value || exportando.value || error.value || !reporte.value.expedientes.length) return
  exportando.value = true
  try {
  // Se exporta una sola instantánea aunque el usuario actualice los filtros mientras se genera el archivo.
  const datosReporte = reporte.value
  const seleccion = { ...filtrosAplicados.value }
  const datosEtapas = etapasVisibles.value
  const { default: ExcelJS } = await import('exceljs')
  const libro = new ExcelJS.Workbook()
  libro.creator = 'SISET-FCE · Decanatura'; libro.created = new Date()
  const azul = '17336F', turquesa = '16A58D', celeste = 'EAF3FF', gris = 'F3F5F9', blanco = 'FFFFFF', naranja = 'D97706'
  const borde = { top:{style:'thin' as const,color:{argb:'D9E0EB'}}, left:{style:'thin' as const,color:{argb:'D9E0EB'}}, bottom:{style:'thin' as const,color:{argb:'D9E0EB'}}, right:{style:'thin' as const,color:{argb:'D9E0EB'}} }
  const cabecera = (fila: ExcelJS.Row, color=azul) => { fila.height=26; fila.eachCell(c=>{ c.fill={type:'pattern',pattern:'solid',fgColor:{argb:color}}; c.font={bold:true,color:{argb:blanco}}; c.alignment={vertical:'middle',horizontal:'center'}; c.border=borde }) }
  const titulo = (hoja: ExcelJS.Worksheet, texto:string, subtitulo:string, columnas:number) => {
    hoja.mergeCells(1,1,1,columnas); const c=hoja.getCell(1,1); c.value=texto; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:azul}}; c.font={bold:true,size:20,color:{argb:blanco}}; c.alignment={vertical:'middle',horizontal:'left'}; hoja.getRow(1).height=38
    hoja.mergeCells(2,1,2,columnas); const s=hoja.getCell(2,1); s.value=subtitulo; s.fill={type:'pattern',pattern:'solid',fgColor:{argb:'284A91'}}; s.font={italic:true,color:{argb:'DDE8FF'}}; s.alignment={vertical:'middle'}; hoja.getRow(2).height=24
  }
  const rayar = (hoja:ExcelJS.Worksheet,inicio:number,fin:number,columnas:number) => { for(let n=inicio;n<=fin;n++){ const f=hoja.getRow(n); f.height=23; f.eachCell({includeEmpty:true},(c,col)=>{ if(n%2===0)c.fill={type:'pattern',pattern:'solid',fgColor:{argb:gris}}; c.border=borde; c.alignment={vertical:'middle',wrapText:true}; if(col===columnas)c.alignment={vertical:'middle',horizontal:'center'} }) } }

  const resumen = libro.addWorksheet('Resumen ejecutivo',{views:[{state:'frozen',ySplit:2}],properties:{tabColor:{argb:azul}}})
  resumen.columns=[{width:26},{width:18},{width:5},{width:26},{width:18},{width:5}]
  titulo(resumen,'SISET-FCE  |  REPORTE EJECUTIVO DE DECANATURA',`Generado el ${new Date().toLocaleString('es-PE')} · Información según filtros del dashboard`,6)
  resumen.mergeCells('A4:F4'); resumen.getCell('A4').value='INDICADORES PRINCIPALES'; resumen.getCell('A4').font={bold:true,color:{argb:azul},size:13}; resumen.getCell('A4').alignment={horizontal:'left'}
  const indicadores=[['TOTAL DE EXPEDIENTES',datosReporte.metricas.total,azul],['EXPEDIENTES ACTIVOS',datosReporte.metricas.activos,turquesa],['EXPEDIENTES INACTIVOS',datosReporte.metricas.inactivos,'64748B'],['FINALIZADOS',datosReporte.metricas.finalizados,'0284C7'],['AVANCE GENERAL',`${datosReporte.metricas.porcentaje_finalizados}%`,naranja],['ESCUELAS REPRESENTADAS',datosReporte.metricas.escuelas,'7C3AED']]
  indicadores.forEach((i,index)=>{ const col=(index%2)*3+1,row=6+Math.floor(index/2)*3; resumen.mergeCells(row,col,row,col+1); const c=resumen.getCell(row,col); c.value=i[0]; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:String(i[2])}}; c.font={bold:true,color:{argb:blanco}}; c.alignment={horizontal:'center',vertical:'middle'}; resumen.getRow(row).height=24; resumen.mergeCells(row+1,col,row+1,col+1); const v=resumen.getCell(row+1,col); v.value=i[1] as string|number; v.fill={type:'pattern',pattern:'solid',fgColor:{argb:'F8FAFC'}}; v.font={bold:true,size:22,color:{argb:String(i[2])}}; v.alignment={horizontal:'center',vertical:'middle'}; v.border=borde; resumen.getRow(row+1).height=35 })
  resumen.mergeCells('A16:F16'); resumen.getCell('A16').value='FILTROS APLICADOS'; resumen.getCell('A16').fill={type:'pattern',pattern:'solid',fgColor:{argb:celeste}}; resumen.getCell('A16').font={bold:true,color:{argb:azul}}
  const nombreEscuela=datosReporte.catalogos.escuelas.find(i=>String(i.id)===String(seleccion.id_escuela))?.nombre??'Todas'; const nombreEtapa=datosReporte.catalogos.etapas.find(i=>i.codigo===seleccion.etapa)?.nombre??'Todas'
  resumen.addRows([['Escuela',nombreEscuela,'','Situación',seleccion.situacion||'Todas'],['Etapa',nombreEtapa,'','Periodo',`${seleccion.desde||'Inicio'} al ${seleccion.hasta||'Actualidad'}`]])
  resumen.getRows(17,2)?.forEach(f=>f.eachCell(c=>{c.border=borde;c.alignment={vertical:'middle'};if(typeof c.value==='string'&&['Escuela','Situación','Etapa','Periodo'].includes(c.value))c.font={bold:true,color:{argb:azul}}}))

  const detalle=libro.addWorksheet('Tesistas y proyectos',{views:[{state:'frozen',ySplit:4}],properties:{tabColor:{argb:turquesa}}}); detalle.columns=[{width:22},{width:38},{width:38},{width:70},{width:28},{width:34},{width:30},{width:14},{width:20}]
  titulo(detalle,'TESISTAS Y PROYECTOS DE INVESTIGACIÓN','Relación completa de expedientes incluidos en el análisis',9); detalle.addRow([]); detalle.addRow(['Expediente','Tesista 1','Tesista 2','Título del proyecto','Escuela','Etapa','Estado','Situación','Fecha de registro']); cabecera(detalle.getRow(4))
  datosReporte.expedientes.forEach(f=>{ const row=detalle.addRow([f.expediente,f.tesista,f.co_tesista??'Sin segundo tesista',f.proyecto??'Sin proyecto registrado',f.escuela,f.etapa,f.estado,f.situacion,f.fecha?new Date(f.fecha):'']); if(f.fecha)row.getCell(9).numFmt='dd/mm/yyyy'; const sit=row.getCell(8); sit.font={bold:true,color:{argb:f.situacion==='Activo'?'047857':'475569'}}; sit.fill={type:'pattern',pattern:'solid',fgColor:{argb:f.situacion==='Activo'?'D1FAE5':'E2E8F0'}} })
  rayar(detalle,5,detalle.rowCount,9); detalle.autoFilter={from:'A4',to:'I4'}
  datosReporte.expedientes.forEach((f,i)=>{ detalle.getRow(i+5).height=Math.min(409,Math.max(46,Math.ceil((f.proyecto?.length??0)/65)*16,Math.ceil(f.tesista.length/34)*16,Math.ceil((f.co_tesista?.length??0)/34)*16)) })

  const distribucion=(nombre:string,tituloHoja:string,datos:Item[],color:string)=>{ const h=libro.addWorksheet(nombre,{views:[{state:'frozen',ySplit:4}],properties:{tabColor:{argb:color}}}); h.columns=[{width:8},{width:48},{width:18},{width:22}]; titulo(h,tituloHoja,'Distribución calculada con los filtros seleccionados',4); h.addRow([]); h.addRow(['N.°','Categoría','Expedientes','Participación']); cabecera(h.getRow(4),color); const total=Math.max(1,datos.reduce((s,i)=>s+i.total,0)); datos.forEach((i,n)=>{const r=h.addRow([n+1,i.nombre,i.total,i.total/total]);r.getCell(4).numFmt='0.0%'}); rayar(h,5,h.rowCount,4); h.autoFilter={from:'A4',to:'D4'}; return h }
  distribucion('Por escuela','EXPEDIENTES POR ESCUELA',datosReporte.distribuciones.escuelas,turquesa)
  distribucion('Por etapa','EXPEDIENTES POR ETAPA',datosEtapas,'284A91')
  distribucion('Por estado','ESTADOS DE LOS EXPEDIENTES',datosReporte.distribuciones.estados,naranja)

  const buffer=await libro.xlsx.writeBuffer(); const blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}); const url=URL.createObjectURL(blob); const enlace=document.createElement('a'); enlace.href=url; enlace.download=`reporte-ejecutivo-decanatura-${new Date().toISOString().slice(0,10)}.xlsx`; enlace.click(); URL.revokeObjectURL(url)
  } catch { error.value = 'No se pudo generar el Excel. Actualice el reporte e intente nuevamente.' }
  finally { exportando.value = false }
}
onMounted(cargar)
</script>

<template>
<section class="mx-auto max-w-[1600px] space-y-5 pb-8">
  <header class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
    <div><p class="text-sm font-bold uppercase tracking-wider text-secondary">Inteligencia institucional</p><h1 class="mt-1 text-3xl font-bold text-primary">Reportes de Decanatura</h1><p class="mt-1 text-on-surface-variant">Indicadores y relación de tesistas y proyectos para la acreditación.</p></div>
    <div class="flex gap-2"><button class="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-3 font-bold text-primary shadow-sm hover:bg-surface-container-low" @click="cargar"><span class="material-symbols-outlined" :class="{'animate-spin':cargando}">refresh</span>Actualizar</button><button :disabled="cargando || exportando || !!error || !reporte.expedientes.length" class="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-white shadow-md disabled:opacity-50" @click="exportar"><span class="material-symbols-outlined">download</span>{{ exportando ? 'Generando Excel...' : 'Exportar Excel' }}</button></div>
  </header>

  <form class="rounded-2xl border bg-white p-4 shadow-sm" @submit.prevent="cargar">
    <div class="mb-3 flex justify-between"><h2 class="flex items-center gap-2 font-bold text-primary"><span class="material-symbols-outlined">tune</span>Filtros del análisis</h2><span v-if="filtrosActivos" class="rounded-full bg-secondary/10 px-3 py-1 text-xs font-bold text-secondary">{{ filtrosActivos }} activos</span></div>
    <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
      <label class="campo xl:col-span-2">Escuela<select v-model="filtros.id_escuela"><option value="">Todas las escuelas</option><option v-for="i in reporte.catalogos.escuelas" :key="i.id" :value="i.id">{{i.nombre}}</option></select></label>
      <label class="campo">Situación<select v-model="filtros.situacion"><option value="">Todos</option><option value="activo">Activos</option><option value="inactivo">Inactivos</option></select></label>
      <label class="campo">Etapa<select v-model="filtros.etapa"><option value="">Todas</option><option v-for="i in reporte.catalogos.etapas" :key="i.codigo" :value="i.codigo">{{i.nombre}}</option></select></label>
      <label class="campo">Desde<input v-model="filtros.desde" type="date"></label><label class="campo">Hasta<input v-model="filtros.hasta" type="date"></label>
    </div><div class="mt-3 flex justify-end gap-2"><button type="button" class="rounded-xl border px-4 py-2 text-sm font-bold" @click="limpiar">Restablecer</button><button class="rounded-xl bg-secondary px-5 py-2 text-sm font-bold text-white">Aplicar filtros</button></div>
  </form>
  <div v-if="error" class="rounded-xl bg-error-container p-4 text-on-error-container">{{error}}</div>

  <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" :class="{'animate-pulse opacity-60':cargando}">
    <article class="tarjeta tarjeta-total text-white"><span class="material-symbols-outlined icono-fondo">folder_open</span><p class="etiqueta text-blue-100">Total expedientes</p><p class="numero">{{reporte.metricas.total}}</p><p class="text-sm text-blue-100">Resultado del periodo</p></article>
    <button class="tarjeta border-emerald-200 bg-emerald-50 text-left hover:-translate-y-1 hover:shadow-md" @click="situacion('activo')"><div class="flex justify-between"><p class="etiqueta text-emerald-700">Activos</p><span class="material-symbols-outlined text-emerald-600">trending_up</span></div><p class="numero text-emerald-800">{{reporte.metricas.activos}}</p><p class="text-sm text-emerald-700">{{porcentajeActivos}}% · ver detalle</p></button>
    <button class="tarjeta border-slate-200 bg-slate-50 text-left hover:-translate-y-1 hover:shadow-md" @click="situacion('inactivo')"><div class="flex justify-between"><p class="etiqueta text-slate-600">Inactivos</p><span class="material-symbols-outlined text-slate-500">inventory_2</span></div><p class="numero text-slate-700">{{reporte.metricas.inactivos}}</p><p class="text-sm text-slate-600">{{100-porcentajeActivos}}% · ver detalle</p></button>
    <article class="tarjeta border-sky-200 bg-sky-50"><div class="flex justify-between"><p class="etiqueta text-sky-700">Finalizados</p><span class="material-symbols-outlined text-sky-600">task_alt</span></div><p class="numero text-sky-800">{{reporte.metricas.finalizados}}</p><div class="h-1.5 rounded-full bg-sky-100"><div class="h-full rounded-full bg-sky-600" :style="{width:`${reporte.metricas.porcentaje_finalizados}%`}"></div></div><p class="mt-1 text-sm text-sky-700">{{reporte.metricas.porcentaje_finalizados}}% completado</p></article>
    <article class="tarjeta border-amber-200 bg-amber-50"><div class="flex justify-between"><p class="etiqueta text-amber-700">Cobertura</p><span class="material-symbols-outlined text-amber-600">school</span></div><p class="numero text-amber-800">{{reporte.metricas.escuelas}}</p><p class="text-sm text-amber-700">Escuelas representadas</p></article>
  </div>

  <div class="grid gap-5 xl:grid-cols-3">
    <article class="panel h-full xl:col-span-2">
      <header class="mb-3 flex items-start justify-between"><div><h2>Tendencia de registros</h2><p>Nuevos expedientes registrados por mes.</p></div><select v-model="mesesGrafico" class="h-fit rounded-lg py-1.5 text-xs font-bold"><option value="6">6 meses</option><option value="12">12 meses</option></select></header>
      <div class="grafico-compacto">
        <div v-for="p in puntos" :key="p.clave" class="grupo-columna" :title="`${p.nombre}: ${p.total} expedientes`">
          <strong>{{p.total}}</strong>
          <div class="columna-wrap"><div class="columna" :style="{height:`${Math.max(5,p.total*100/maxTendencia)}%`}"></div></div>
          <span>{{p.nombre}}</span>
        </div>
      </div>
    </article>
    <article class="panel flex h-full flex-col"><h2>Situación general</h2><p>Proporción de expedientes vigentes.</p><div class="flex flex-1 items-center justify-center gap-6 py-3"><div class="dona-fija" :style="dona"><div><strong>{{porcentajeActivos}}%</strong><span>activos</span></div></div><div class="space-y-2 text-sm"><button class="leyenda" @click="situacion('activo')"><i class="bg-teal-700"></i><strong>{{reporte.metricas.activos}}</strong><span>Activos</span></button><button class="leyenda" @click="situacion('inactivo')"><i class="bg-slate-300"></i><strong>{{reporte.metricas.inactivos}}</strong><span>Inactivos</span></button></div></div></article>
  </div>

  <div class="grid gap-5 lg:grid-cols-3">
    <article class="panel"><h2>Expedientes por escuela</h2><p class="mb-5">Seleccione una barra para filtrar.</p><div class="space-y-3"><button v-for="(i,j) in reporte.distribuciones.escuelas.slice(0,7)" :key="i.nombre" class="group block w-full text-left" @click="escuela(i.nombre)"><div class="mb-1 flex justify-between text-sm"><span class="truncate font-semibold group-hover:text-secondary">{{i.nombre}}</span><strong>{{i.total}}</strong></div><div class="h-2.5 rounded-full bg-surface-container"><div class="h-full rounded-full transition-all duration-700" :class="j%2?'bg-secondary':'bg-primary'" :style="{width:`${i.total*100/maxEscuela}%`}"></div></div></button><p v-if="!reporte.distribuciones.escuelas.length" class="vacio">Sin datos.</p></div></article>
    <article class="panel"><h2>Distribución por etapa</h2><p class="mb-5">Indica en qué fase se concentran los expedientes.</p><div class="space-y-4"><button v-for="(i,j) in etapasVisibles.slice(0,7)" :key="i.nombre" class="group block w-full text-left" @click="etapa(i.nombre)"><div class="mb-1 flex items-center justify-between gap-3 text-sm"><span class="truncate font-semibold group-hover:text-secondary"><b class="mr-2 text-outline">{{j+1}}.</b>{{i.nombre}}</span><strong class="rounded-full bg-teal-50 px-2.5 py-0.5 text-teal-800">{{i.total}}</strong></div><div class="h-2.5 overflow-hidden rounded-full bg-surface-container"><div class="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-500" :style="{width:`${i.total*100/maxEtapa}%`}"></div></div></button><p v-if="!etapasVisibles.length" class="vacio">No existen expedientes para los filtros seleccionados.</p></div></article>
    <article class="panel"><h2>Estados predominantes</h2><p class="mb-5">Principales estados del proceso.</p><div class="space-y-4"><div v-for="(i,j) in estados" :key="i.nombre" class="grid grid-cols-[32px_1fr_auto] items-center gap-3"><span class="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black" :class="j<3?'bg-primary text-white':'bg-surface-container text-primary'">{{j+1}}</span><div class="min-w-0"><p class="line-clamp-2 text-sm font-semibold leading-tight">{{i.nombre}}</p><div class="mt-1.5 h-1.5 rounded-full bg-surface-container"><div class="h-full rounded-full bg-tertiary" :style="{width:`${i.total*100/totalEstados}%`}"></div></div></div><strong>{{i.total}}</strong></div><p v-if="!estados.length" class="vacio">Sin datos.</p></div></article>
  </div>

  <article class="overflow-hidden rounded-2xl border bg-white shadow-sm"><header class="flex justify-between border-b p-5"><div><h2 class="text-lg font-bold text-primary">Tesistas y proyectos de investigación</h2><p class="text-sm text-on-surface-variant">{{reporte.expedientes.length}} registros coinciden.</p></div><span class="text-xs font-semibold text-outline">Página {{pagina}} de {{paginas}}</span></header><div class="overflow-x-auto"><table class="w-full min-w-[1300px] text-left text-sm"><thead class="bg-surface-container-low text-xs uppercase text-outline"><tr><th>Expediente</th><th>Tesista 1</th><th>Tesista 2</th><th>Título del proyecto</th><th>Escuela</th><th>Etapa</th><th>Estado</th><th>Situación</th></tr></thead><tbody class="divide-y"><tr v-for="f in filas" :key="f.expediente" class="hover:bg-surface-container-low/60"><td class="font-bold text-primary">{{f.expediente}}</td><td>{{f.tesista}}</td><td>{{f.co_tesista ?? 'Sin segundo tesista'}}</td><td class="min-w-72 max-w-lg whitespace-normal break-words">{{f.proyecto ?? 'Sin proyecto registrado'}}</td><td>{{f.escuela}}</td><td>{{f.etapa}}</td><td>{{f.estado}}</td><td><span class="rounded-full px-2.5 py-1 text-xs font-bold" :class="f.situacion==='Activo'?'bg-emerald-100 text-emerald-800':'bg-slate-200 text-slate-700'">{{f.situacion}}</span></td></tr><tr v-if="!filas.length"><td colspan="8" class="p-12 text-center text-outline">No hay resultados.</td></tr></tbody></table></div><footer v-if="paginas>1" class="flex justify-end gap-2 border-t p-4"><button class="paginador" :disabled="pagina===1" @click="pagina--">Anterior</button><button class="paginador" :disabled="pagina===paginas" @click="pagina++">Siguiente</button></footer></article>
</section>
</template>

<style scoped>
.campo{@apply space-y-1 text-xs font-bold uppercase text-outline}.campo select,.campo input{@apply w-full rounded-xl border-outline-variant text-sm font-normal normal-case}.tarjeta{@apply relative overflow-hidden rounded-2xl border p-5 shadow-sm transition}.tarjeta-total{background:#17336f;border-color:#17336f}.etiqueta{@apply text-xs font-bold uppercase tracking-wider}.numero{@apply my-2 text-4xl font-black}.icono-fondo{@apply absolute -bottom-3 -right-2 text-8xl opacity-10}.panel{@apply rounded-2xl border bg-white p-5 shadow-sm}.panel h2{@apply text-lg font-bold text-primary}.panel>p,.panel header p{@apply text-sm text-on-surface-variant}.vacio{@apply py-10 text-center text-outline}th,td{@apply p-4}.paginador{@apply rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-40}
.grafico-compacto{height:170px;display:flex;align-items:flex-end;gap:12px;padding:8px 16px 0;border-radius:12px;background:linear-gradient(to bottom,#f8fafc,#fff)}
.grupo-columna{height:100%;min-width:0;flex:1;display:grid;grid-template-rows:20px 1fr 22px;align-items:end;text-align:center}.grupo-columna strong{font-size:12px;color:#17336f}.grupo-columna span{overflow:hidden;text-overflow:ellipsis;font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b}.columna-wrap{height:100%;display:flex;align-items:flex-end;border-bottom:1px solid #cbd5e1}.columna{width:65%;max-width:42px;margin:0 auto;border-radius:7px 7px 0 0;background:linear-gradient(#31549b,#17336f);transition:height .5s ease}
.dona-fija{position:relative;width:125px;height:125px;flex:0 0 125px;border-radius:9999px}.dona-fija>div{position:absolute;inset:17px;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:9999px;background:white;box-shadow:inset 0 1px 5px #dbe3ee}.dona-fija strong{font-size:24px;color:#17336f}.dona-fija span{font-size:11px;color:#64748b}.leyenda{display:grid;grid-template-columns:12px 24px auto;align-items:center;gap:6px;border-radius:8px;padding:7px;text-align:left}.leyenda:hover{background:#f8fafc}.leyenda i{width:12px;height:12px;border-radius:9999px}.leyenda span{color:#64748b}
</style>
