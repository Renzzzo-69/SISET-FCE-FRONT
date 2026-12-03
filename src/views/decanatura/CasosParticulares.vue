<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import api, { verDocumentoPrivado } from '@/services/api'

interface OpcionDocente { id_docente: number; nombre: string; cargo?: string }
interface CasoParticular {
  id: number
  expediente: string
  tipo: 'jurado' | 'asesor'
  origen: string
  numero_resolucion: string
  fecha_emision: string
  salientes: OpcionDocente[]
  entrantes: OpcionDocente[]
  documento: string
  id_saliente?: number
  id_entrante?: number
}

const router = useRouter()
const casos = ref<CasoParticular[]>([])
const cargando = ref(true)
const ejecutando = ref(false)
const error = ref('')
const exito = ref('')
const casoConfirmacion = ref<CasoParticular | null>(null)

async function cargar() {
  cargando.value = true
  error.value = ''
  try {
    const { data } = await api.get('/decanatura/casos-particulares')
    casos.value = data.data
  } catch (e: any) {
    error.value = e.response?.data?.message ?? 'No se pudieron cargar los casos particulares.'
  } finally {
    cargando.value = false
  }
}

function nombreSeleccionado(opciones: OpcionDocente[], id?: number) {
  return opciones.find((item) => item.id_docente === id)?.nombre ?? 'el integrante seleccionado'
}

async function ejecutarCambio() {
  const caso = casoConfirmacion.value
  if (!caso?.id_saliente || !caso.id_entrante) return
  ejecutando.value = true
  error.value = ''
  try {
    const { data } = await api.post(`/decanatura/casos-particulares/${caso.id}/ejecutar`, {
      id_saliente: caso.id_saliente,
      id_entrante: caso.id_entrante,
    })
    casos.value = casos.value.filter((item) => item.id !== caso.id)
    casoConfirmacion.value = null
    exito.value = data.message ?? 'El cambio fue ejecutado correctamente.'
  } catch (e: any) {
    error.value = e.response?.data?.message ?? Object.values(e.response?.data?.errors ?? {}).flat().join(' ') ?? 'No se pudo ejecutar el cambio.'
    casoConfirmacion.value = null
  } finally {
    ejecutando.value = false
  }
}

onMounted(cargar)
</script>

<template>
  <section class="mx-auto max-w-6xl space-y-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-center gap-3">
        <button type="button" class="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-container" @click="router.push({ name: 'decanatura' })"><span class="material-symbols-outlined text-primary">arrow_back</span></button>
        <div><p class="text-sm font-bold uppercase tracking-wider text-amber-700">Decanatura</p><h1 class="text-3xl font-bold text-primary">Casos Particulares</h1><p class="text-on-surface-variant">Revise la resolución y ejecute cambios de asesor o jurado.</p></div>
      </div>
      <button type="button" :disabled="cargando" class="rounded-xl border border-primary px-4 py-2.5 font-bold text-primary disabled:opacity-50" @click="cargar">Actualizar</button>
    </header>

    <div v-if="error" class="rounded-xl border border-error/30 bg-error-container px-4 py-3 text-on-error-container">{{ error }}</div>
    <div v-if="exito" class="rounded-xl border border-secondary/30 bg-secondary-container px-4 py-3 text-on-secondary-container">{{ exito }}</div>
    <div v-if="cargando" class="rounded-2xl border bg-white p-12 text-center text-on-surface-variant">Cargando casos particulares...</div>
    <div v-else-if="!casos.length" class="rounded-2xl border bg-white p-12 text-center"><span class="material-symbols-outlined text-5xl text-outline">task_alt</span><h2 class="mt-3 text-xl font-bold text-primary">No hay cambios pendientes</h2><p class="text-on-surface-variant">Los casos autorizados por Secretaría Académica aparecerán aquí.</p></div>

    <div v-else class="grid gap-5">
      <article v-for="caso in casos" :key="caso.id" class="rounded-2xl border border-amber-300/60 bg-white p-5 shadow-sm">
        <div class="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div><div class="flex flex-wrap items-center gap-2"><strong class="text-lg text-primary">{{ caso.expediente }}</strong><span class="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Cambio de {{ caso.tipo }}</span><span class="rounded-full bg-surface-container px-3 py-1 text-xs">{{ caso.origen === 'oficio' ? 'De oficio' : 'Solicitud externa' }}</span></div><p class="mt-2 text-sm text-on-surface-variant">Resolución {{ caso.numero_resolucion }} · {{ caso.fecha_emision }}</p></div>
          <button type="button" class="rounded-xl border border-primary px-4 py-2.5 font-bold text-primary" @click="verDocumentoPrivado(caso.documento)">Ver resolución</button>
        </div>
        <div class="mt-5 grid gap-4 border-t border-outline-variant/30 pt-5 md:grid-cols-2">
          <label class="space-y-2 text-xs font-bold uppercase tracking-wide text-outline">Integrante que sale<select v-model="caso.id_saliente" class="w-full rounded-xl border border-outline-variant bg-white px-4 py-3 text-sm font-normal normal-case text-on-surface"><option :value="undefined" disabled>Seleccione integrante</option><option v-for="item in caso.salientes" :key="item.id_docente" :value="item.id_docente">{{ item.nombre }} — {{ item.cargo }}</option></select></label>
          <label class="space-y-2 text-xs font-bold uppercase tracking-wide text-outline">Docente que ingresa<select v-model="caso.id_entrante" class="w-full rounded-xl border border-outline-variant bg-white px-4 py-3 text-sm font-normal normal-case text-on-surface"><option :value="undefined" disabled>Seleccione reemplazante</option><option v-for="item in caso.entrantes" :key="item.id_docente" :value="item.id_docente">{{ item.nombre }}</option></select></label>
        </div>
        <div class="mt-5 flex justify-end"><button type="button" :disabled="!caso.id_saliente || !caso.id_entrante" class="rounded-xl bg-primary px-6 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50" @click="casoConfirmacion = caso">Ejecutar cambio</button></div>
      </article>
    </div>
  </section>

  <div v-if="casoConfirmacion" class="fixed inset-0 z-[100] grid place-items-center bg-black/50 p-4" @click.self="casoConfirmacion = null">
    <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><span class="material-symbols-outlined rounded-full bg-amber-100 p-3 text-3xl text-amber-700">warning</span><h3 class="mt-4 text-xl font-bold text-primary">Confirmar cambio</h3><p class="mt-2 text-on-surface-variant">Se reemplazará a <strong>{{ nombreSeleccionado(casoConfirmacion.salientes, casoConfirmacion.id_saliente) }}</strong> por <strong>{{ nombreSeleccionado(casoConfirmacion.entrantes, casoConfirmacion.id_entrante) }}</strong>.</p><div class="mt-6 flex justify-end gap-3"><button type="button" class="rounded-xl border px-5 py-2.5 font-bold" @click="casoConfirmacion = null">Cancelar</button><button type="button" :disabled="ejecutando" class="rounded-xl bg-primary px-5 py-2.5 font-bold text-white disabled:opacity-50" @click="ejecutarCambio">{{ ejecutando ? 'Ejecutando...' : 'Confirmar y ejecutar' }}</button></div></div>
  </div>
</template>
