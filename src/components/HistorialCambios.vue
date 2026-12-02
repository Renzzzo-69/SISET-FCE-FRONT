<script setup lang="ts">
import { ref, watch } from 'vue'
import axios from 'axios'
import api from '@/services/api'
import DocumentoAcciones from '@/components/DocumentoAcciones.vue'
import type { CambioIntegrante } from '@/services/cambiosIntegrantes'

const props = defineProps<{ expediente: number }>()
const emit = defineEmits<{ actualizado: [] }>()
const cambios = ref<CambioIntegrante[]>([])
const error = ref('')
const archivo = ref<File | null>(null)
const enviando = ref(false)
const exito = ref('')

function seleccionarArchivo(evento: Event) {
  archivo.value = (evento.target as HTMLInputElement).files?.[0] ?? null
  error.value = ''
}

async function presentar(cambio: CambioIntegrante) {
  if (enviando.value || cambio.tipo !== 'asesor' || !cambio.puede_actualizar_archivo) return
  error.value = ''
  exito.value = ''
  if (!archivo.value || !/\.(pdf|docx)$/i.test(archivo.value.name) || archivo.value.size > 30 * 1024 * 1024) {
    error.value = 'Seleccione un archivo PDF o DOCX de hasta 30 MiB.'
    return
  }
  const expediente = props.expediente
  const datos = new FormData()
  datos.append('archivo_informe', archivo.value)
  enviando.value = true
  try {
    await api.post(`/cambios-integrantes/${cambio.id}/archivo`, datos)
    if (props.expediente !== expediente) return
    cambio.pendiente_archivo = cambio.puede_actualizar_archivo = false
    archivo.value = null
    exito.value = 'Archivo actualizado. Las revisiones de los jurados se conservan.'
    emit('actualizado')
  } catch (causa) {
    if (props.expediente === expediente) {
      error.value = axios.isAxiosError(causa)
        ? causa.response?.data?.message ?? 'No se pudo presentar el archivo. Intente nuevamente.'
        : 'No se pudo presentar el archivo. Intente nuevamente.'
    }
  } finally {
    enviando.value = false
  }
}
watch(
  () => props.expediente,
  async (id, _, limpiar) => {
    let vigente = true
    limpiar(() => {
      vigente = false
    })
    cambios.value = []
    archivo.value = null
    exito.value = ''
    error.value = ''
    try {
      const { data } = await api.get<{ data: CambioIntegrante[] }>('/cambios-integrantes', {
        params: { id_expediente: id },
      })
      if (vigente) cambios.value = data.data.filter((c) => c.fecha_ejecucion)
    } catch {
      if (vigente) error.value = 'No se pudo cargar el historial de cambios.'
    }
  },
  { immediate: true },
)
</script>

<template>
  <section id="cambios-integrantes" aria-label="Historial de cambios" class="space-y-4">
    <h2 class="text-xl font-bold text-primary">Historial de cambios de asesor y jurados</h2>
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <p v-if="exito" role="status">{{ exito }}</p>
    <p v-if="!error && !exito && !cambios.length" class="text-on-surface-variant">No hay reemplazos ejecutados.</p>
    <article
      v-for="c in cambios"
      :key="c.id"
      class="rounded-xl border border-outline-variant p-4 space-y-2"
    >
      <h3 class="font-bold">Cambio de {{ c.tipo }} · {{ c.cargo ?? 'Asesor' }}</h3>
      <p>{{ c.saliente }} → {{ c.entrante }}</p>
      <p class="text-sm">
        {{ c.origen === 'oficio' ? 'De oficio' : 'Externo' }} · Ejecutado: {{ c.fecha_ejecucion }}
      </p>
      <DocumentoAcciones :archivo="c.archivo" :nombre="`Resolución ${c.numero_resolucion}`" />
      <template v-if="c.tipo === 'asesor'">
        <p v-if="c.pendiente_archivo">Pendiente: presentar una nueva versión del proyecto o tesis con el asesor autorizado. Las revisiones de los jurados se conservan.</p>
        <p v-else-if="c.fecha_archivo">Archivo actualizado presentado: {{ c.fecha_archivo }}. Se conservan las revisiones de los jurados.</p>
        <form v-if="c.puede_actualizar_archivo" class="space-y-3" @submit.prevent="presentar(c)">
          <label class="block">
            Proyecto o tesis actualizado (PDF o DOCX, máximo 30 MiB)
            <input type="file" accept=".pdf,.docx" required :disabled="enviando" @change="seleccionarArchivo">
          </label>
          <button type="submit" class="rounded-lg bg-primary px-4 py-2 text-on-primary disabled:opacity-50" :disabled="enviando || !archivo">{{ enviando ? 'Presentando…' : 'Presentar archivo actualizado' }}</button>
        </form>
      </template>
    </article>
  </section>
</template>
