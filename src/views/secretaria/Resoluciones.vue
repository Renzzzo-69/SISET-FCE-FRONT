<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import api, { verDocumentoPrivado } from '@/services/api'
import CartaAprobacionProyecto from '@/components/CartaAprobacionProyecto.vue'
import type { CartaAprobacionProyectoDatos } from '@/types/api'

type Resolucion = {
  id: number
  numero: string
  tipo: string
  fecha: string
  archivo: string
  version: number
  estado: string
  expediente: string
  tesista: string
}
type Respuesta = {
  metricas: { total: number; emitidas_mes: number; vigentes: number }
  resoluciones: Resolucion[]
}
type CartaPendiente = { id_expediente: number; codigo: string; titulo: string; tesistas: string; carta: CartaAprobacionProyectoDatos }
const router = useRouter()
const cargando = ref(true)
const error = ref('')
const busqueda = ref('')
const tipoFiltro = ref('')
const paginaActual = ref(1)
const filasPorPagina = 15
const metricas = ref({ total: 0, emitidas_mes: 0, vigentes: 0 })
const resoluciones = ref<Resolucion[]>([])
const cartasPendientes = ref<CartaPendiente[]>([])
const errorCartas = ref('')
const filtradas = computed(() => {
  const texto = busqueda.value.trim().toLocaleLowerCase('es')
  return resoluciones.value.filter(
    (r) =>
      (!tipoFiltro.value || r.tipo === tipoFiltro.value) &&
      (!texto ||
        `${r.numero} ${r.tipo} ${r.expediente} ${r.tesista}`
          .toLocaleLowerCase('es')
          .includes(texto)),
  )
})
const totalPaginas = computed(() => Math.max(1, Math.ceil(filtradas.value.length / filasPorPagina)))
const visibles = computed(() => {
  const inicio = (paginaActual.value - 1) * filasPorPagina
  return filtradas.value.slice(inicio, inicio + filasPorPagina)
})
const rangoInicio = computed(() => filtradas.value.length ? (paginaActual.value - 1) * filasPorPagina + 1 : 0)
const rangoFin = computed(() => Math.min(paginaActual.value * filasPorPagina, filtradas.value.length))
const paginasVisibles = computed(() => {
  const inicio = Math.max(1, Math.min(paginaActual.value - 2, totalPaginas.value - 4))
  const fin = Math.min(totalPaginas.value, inicio + 4)
  return Array.from({ length: fin - inicio + 1 }, (_, indice) => inicio + indice)
})
const tipos = computed(() => [...new Set(resoluciones.value.map((r) => r.tipo))])
function claseTipo(tipo: string) {
  if (tipo.includes('jurado')) return 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
  if (tipo.includes('proyecto')) return 'bg-secondary-container text-on-secondary-container'
  return 'bg-primary-fixed text-on-primary-fixed-variant'
}
function irAPagina(evento: Event) {
  const entrada = evento.target as HTMLInputElement
  if (entrada.value === '') return
  const numero = Number.parseInt(entrada.value, 10)
  const pagina = Number.isFinite(numero) ? Math.min(totalPaginas.value, Math.max(1, numero)) : 1
  paginaActual.value = pagina
  entrada.value = String(pagina)
}
async function visualizar(resolucion: Resolucion) {
  error.value = ''
  try {
    await verDocumentoPrivado(`/api/secretaria/resoluciones/${resolucion.id}/documento`)
  } catch (e: any) {
    error.value = e?.message ?? 'No se pudo visualizar la resolución.'
  }
}
async function cargar() {
  cargando.value = true
  error.value = ''
  errorCartas.value = ''
  try {
    const [resumen, cartas] = await Promise.allSettled([
      api.get<Respuesta>('/secretaria/resoluciones'),
      api.get<{ data: CartaPendiente[] }>('/secretaria/resoluciones/cartas-aprobacion'),
    ])
    if (resumen.status === 'fulfilled') {
      metricas.value = resumen.value.data.metricas
      resoluciones.value = resumen.value.data.resoluciones
    } else {
      error.value = 'No se pudieron cargar las resoluciones.'
    }
    if (cartas.status === 'fulfilled') {
      cartasPendientes.value = cartas.value.data.data
    } else {
      cartasPendientes.value = []
      errorCartas.value = 'No se pudieron consultar las cartas de aprobación pendientes.'
    }
  } catch (e: any) {
    error.value = e.response?.data?.message ?? 'No se pudieron cargar las resoluciones.'
  } finally {
    cargando.value = false
  }
}
watch([busqueda, tipoFiltro], () => { paginaActual.value = 1 })
watch(totalPaginas, (total) => { if (paginaActual.value > total) paginaActual.value = total })
onMounted(cargar)
</script>

<template>
  <div class="max-w-container-max-width mx-auto pb-24">
    <div
      v-if="error"
      class="mb-5 rounded-xl border border-error/30 bg-error-container p-4 text-error"
    >
      {{ error }} <button class="underline font-bold" @click="cargar">Reintentar</button>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <div
        class="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 shadow-sm transition-all hover:shadow-md"
      >
        <div class="flex justify-between mb-2">
          <span class="text-primary-container p-2 bg-primary-fixed rounded-lg"
            ><span class="material-symbols-outlined">description</span></span
          ><span class="text-secondary text-xs">Documentos registrados</span>
        </div>
        <p class="text-on-surface-variant">Total Resoluciones</p>
        <h3 class="text-3xl font-bold text-primary mt-1">{{ metricas.total }}</h3>
      </div>
      <div
        class="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/30 shadow-sm transition-all hover:shadow-md"
      >
        <div class="flex justify-between mb-2">
          <span class="text-on-secondary-container p-2 bg-secondary-container rounded-lg"
            ><span class="material-symbols-outlined">published_with_changes</span></span
          ><span class="text-on-secondary-container text-xs">Mes actual</span>
        </div>
        <p class="text-on-surface-variant">Emitidas este mes</p>
        <h3 class="text-3xl font-bold text-primary mt-1">{{ metricas.emitidas_mes }}</h3>
      </div>
    </div>
    <section class="mb-8" aria-labelledby="cartas-pendientes-titulo">
      <header class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h3 id="cartas-pendientes-titulo" class="text-lg font-bold text-primary">Cartas de aprobación recibidas</h3><p class="mt-1 text-sm text-on-surface-variant">Proyectos remitidos por el presidente del jurado, pendientes de resolución.</p></div>
        <span v-if="!cargando && !errorCartas" class="rounded-full bg-primary-fixed px-3 py-1 text-sm font-bold text-primary">{{ cartasPendientes.length }} pendientes</span>
      </header>
      <p v-if="cargando" role="status" class="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-6 text-on-surface-variant">Cargando cartas de aprobación…</p>
      <p v-else-if="errorCartas" role="alert" class="rounded-xl bg-error-container p-4 text-error">{{ errorCartas }} <button type="button" class="font-bold underline" @click="cargar">Reintentar</button></p>
      <p v-else-if="!cartasPendientes.length" class="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-6 text-on-surface-variant">No hay cartas de aprobación pendientes de resolución.</p>
      <div v-else class="grid gap-5 xl:grid-cols-2">
        <article v-for="pendiente in cartasPendientes" :key="pendiente.id_expediente" class="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-4 sm:p-5">
          <p class="text-xs font-bold text-primary">{{ pendiente.codigo }}</p>
          <h4 class="mt-1 break-words font-bold text-primary">{{ pendiente.titulo }}</h4>
          <p class="mb-4 mt-1 text-sm text-on-surface-variant">{{ pendiente.tesistas }}</p>
          <CartaAprobacionProyecto :carta="pendiente.carta" :codigo="pendiente.codigo" />
          <button type="button" class="mt-4 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white" @click="router.push({ name: 'secretaria-subir-resolucion', query: { tipo: 'aprobacion_proyecto', expediente: pendiente.id_expediente } })">Registrar resolución de aprobación</button>
        </article>
      </div>
    </section>
    <div class="flex flex-col md:flex-row gap-4 items-center justify-between mb-8">
      <div class="relative w-full md:w-1/2 group">
        <span class="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-outline">search</span
        ><input
          v-model="busqueda"
          class="w-full pl-12 pr-4 py-3 bg-surface-container-lowest border border-outline-variant/30 rounded-full focus:ring-2 focus:ring-primary/20 outline-none"
          placeholder="Buscar por número o expediente..."
        />
      </div>
        <div class="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
        <select
          v-model="tipoFiltro"
            class="w-full sm:w-auto px-4 py-3 bg-surface-container-lowest border border-outline-variant/30 rounded-xl sm:min-w-[190px]"
        >
          <option value="">Tipo de Resolución</option>
          <option v-for="tipo in tipos" :key="tipo" :value="tipo">{{ tipo }}</option></select
        ><button
          class="flex items-center gap-2 px-6 py-3 bg-primary-container text-white rounded-xl font-bold"
          @click="router.push({ name: 'secretaria-subir-resolucion' })"
        >
          <span class="material-symbols-outlined">upload_file</span>Subir Resolución
        </button>
      </div>
    </div>
    <div
      class="bg-surface-container-lowest rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden"
    >
      <div
        class="px-5 py-4 border-b border-outline-variant/30 bg-surface-container-low/50 flex justify-between"
      >
        <h4 class="font-bold text-primary">Bandeja de Resoluciones</h4>
        <span class="text-xs text-on-surface-variant"
          >Mostrando {{ rangoInicio }}–{{ rangoFin }} de {{ filtradas.length }}</span
        >
      </div>
      <div v-if="cargando" class="p-8 text-center text-on-surface-variant">
        Cargando resoluciones...
      </div>
      <div v-else-if="!filtradas.length" class="p-8 text-center text-on-surface-variant">
        No hay resoluciones para mostrar.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left">
          <thead class="bg-surface-container-low/30">
            <tr>
              <th class="px-6 py-4">Título / Número</th>
              <th class="px-6 py-4">Fecha Emisión</th>
              <th class="px-6 py-4">Tipo</th>
              <th class="px-6 py-4 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-outline-variant/20">
            <tr v-for="r in visibles" :key="r.id" class="hover:bg-surface-container-low">
              <td class="px-6 py-4">
                <p class="font-bold text-primary">{{ r.numero }}</p>
                <p class="text-sm text-on-surface-variant">
                  {{ r.tipo }} — {{ r.expediente }} · {{ r.tesista || 'Sin tesista' }} · v{{
                    r.version
                  }}
                </p>
              </td>
              <td class="px-6 py-4 text-on-surface-variant">
                {{
                  new Date(`${r.fecha}T00:00:00`).toLocaleDateString('es-PE', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                }}
              </td>
              <td class="px-6 py-4">
                <span
                  class="px-3 py-1 rounded-full text-xs font-medium"
                  :class="claseTipo(r.tipo)"
                  >{{ r.tipo }}</span
                >
              </td>
              <td class="px-6 py-4">
                <div class="flex justify-center gap-2">
                  <button
                    type="button"
                    class="p-2 text-primary hover:bg-primary-fixed rounded-lg"
                    title="Visualizar"
                    @click="visualizar(r)"
                    ><span class="material-symbols-outlined text-[20px]">visibility</span></button
                  ><button
                    v-if="r.estado === 'vigente'"
                    class="p-2 text-on-surface-variant hover:bg-surface-container-high rounded-lg"
                    title="Editar"
                    @click="
                      router.push({ name: 'secretaria-corregir-resolucion', query: { id: r.id } })
                    "
                  >
                    <span class="material-symbols-outlined text-[20px]">edit</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="!cargando && filtradas.length"
        class="flex flex-col gap-3 border-t border-outline-variant/30 bg-surface-container-low/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <p class="text-xs text-on-surface-variant">
          Página {{ paginaActual }} de {{ totalPaginas }} · 15 resoluciones por página
        </p>
        <nav class="flex flex-wrap items-center justify-center gap-1" aria-label="Paginación de resoluciones">
          <button type="button" class="boton-pagina px-3" :disabled="paginaActual === 1" @click="paginaActual--">
            <span class="material-symbols-outlined text-[18px]">chevron_left</span><span>Anterior</span>
          </button>
          <button v-for="pagina in paginasVisibles" :key="pagina" type="button" class="boton-pagina w-10" :class="{ 'pagina-activa': pagina === paginaActual }" :aria-current="pagina === paginaActual ? 'page' : undefined" @click="paginaActual = pagina">{{ pagina }}</button>
          <button type="button" class="boton-pagina px-3" :disabled="paginaActual === totalPaginas" @click="paginaActual++">
            <span>Siguiente</span><span class="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
          <label class="ml-2 flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
            Ir a página
            <input
              type="number"
              class="h-[38px] w-16 rounded-lg border border-outline-variant/60 bg-white px-2 text-center text-sm font-bold text-primary focus:border-primary focus:ring-1 focus:ring-primary"
              :value="paginaActual"
              min="1"
              :max="totalPaginas"
              step="1"
              inputmode="numeric"
              :aria-label="`Ir a una página entre 1 y ${totalPaginas}`"
              @input="irAPagina"
              @blur="irAPagina"
            />
            <span>de {{ totalPaginas }}</span>
          </label>
        </nav>
      </div>
    </div>
  </div>
</template>

<style scoped>
.boton-pagina { display:inline-flex; min-height:38px; align-items:center; justify-content:center; gap:4px; border:1px solid rgb(197 198 209 / .55); border-radius:9px; background:white; color:#283a70; font-size:12px; font-weight:700; transition:background-color 150ms,color 150ms,border-color 150ms; }
.boton-pagina:hover:not(:disabled) { border-color:#283a70; background:#eef2ff; }
.boton-pagina:disabled { cursor:not-allowed; opacity:.4; }
.boton-pagina.pagina-activa { border-color:#283a70; background:#283a70; color:white; }
</style>
