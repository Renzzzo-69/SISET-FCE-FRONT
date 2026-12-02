<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import axios from 'axios'
import api from '@/services/api'
import DocumentoAcciones from '@/components/DocumentoAcciones.vue'

interface CambioTitulo {
  id: number
  titulo_anterior: string
  titulo_nuevo: string
  numero_resolucion: string
  fecha_ejecucion: string
  pendiente_archivo: boolean
  puede_actualizar_archivo: boolean
  archivo: { ruta: string; formato: 'pdf' }
}

const props = defineProps<{ expediente: number }>()
const emit = defineEmits<{ actualizado: [] }>()
const cambios = ref<CambioTitulo[]>([])
const cargando = ref(false)
const enviando = ref(false)
const archivo = ref<File | null>(null)
const error = ref('')
const exito = ref('')
let consulta = 0

async function cargar(id: number) {
  const actual = ++consulta
  cambios.value = []
  archivo.value = null
  error.value = ''
  cargando.value = true
  try {
    const { data } = await api.get<{ data: CambioTitulo[] }>(`/expedientes/${id}/cambios-titulo`)
    if (actual === consulta) cambios.value = data.data
  } catch {
    if (actual === consulta) error.value = 'No se pudo cargar el historial de títulos.'
  } finally {
    if (actual === consulta) cargando.value = false
  }
}

function seleccionarArchivo(evento: Event) {
  archivo.value = (evento.target as HTMLInputElement).files?.[0] ?? null
  error.value = ''
}

async function presentar(cambio: CambioTitulo) {
  if (enviando.value || !cambio.puede_actualizar_archivo) return
  error.value = ''
  exito.value = ''
  if (!archivo.value || !/\.(pdf|docx)$/i.test(archivo.value.name) || archivo.value.size > 30 * 1024 * 1024) {
    error.value = 'Seleccione un archivo PDF o DOCX de hasta 30 MiB.'
    return
  }
  const id = props.expediente
  const datos = new FormData()
  datos.append('archivo_proyecto', archivo.value)
  enviando.value = true
  try {
    await api.post(`/expedientes/${id}/cambios-titulo/${cambio.id}/archivo`, datos)
    if (props.expediente !== id) return
    exito.value = 'Archivo presentado. El proyecto se revisará desde cero con el título autorizado.'
    await cargar(id)
    if (props.expediente === id) emit('actualizado')
  } catch (causa) {
    if (props.expediente === id) {
      error.value = axios.isAxiosError(causa)
        ? causa.response?.data?.message ?? 'No se pudo presentar el archivo. Intente nuevamente.'
        : 'No se pudo presentar el archivo. Intente nuevamente.'
    }
  } finally {
    enviando.value = false
  }
}

watch(() => props.expediente, (id) => {
  exito.value = ''
  cargar(id)
}, { immediate: true })
onBeforeUnmount(() => { consulta += 1 })
</script>

<template>
  <section id="cambios-titulo" aria-label="Cambios de título del proyecto" class="space-y-4">
    <h2 class="text-xl font-bold text-primary">Cambios de título del proyecto</h2>
    <p v-if="cargando" role="status">Cargando cambios de título…</p>
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <p v-if="exito" role="status">{{ exito }}</p>
    <button v-if="error && !enviando" type="button" @click="cargar(expediente)">Actualizar historial</button>
    <p v-if="!cargando && !error && !cambios.length" class="text-on-surface-variant">No hay cambios de título ejecutados.</p>
    <article v-for="cambio in cambios" :key="cambio.id" class="space-y-3 rounded-xl border border-outline-variant p-4">
      <p><strong>Título anterior:</strong> {{ cambio.titulo_anterior }}</p>
      <p><strong>Nuevo título autorizado:</strong> {{ cambio.titulo_nuevo }}</p>
      <p>Ejecutado: {{ cambio.fecha_ejecucion }}</p>
      <p v-if="cambio.pendiente_archivo">Pendiente: el tesista debe presentar el proyecto con el nuevo título. Las revisiones de los jurados se reinician.</p>
      <p v-else>Archivo actualizado presentado. Se conserva la versión anterior en el expediente.</p>
      <DocumentoAcciones :archivo="cambio.archivo" :nombre="`Resolución ${cambio.numero_resolucion}`" />
      <form v-if="cambio.puede_actualizar_archivo" class="space-y-3" @submit.prevent="presentar(cambio)">
        <label class="block">
          Proyecto actualizado con el título autorizado (PDF o DOCX, máximo 30 MiB)
          <input type="file" accept=".pdf,.docx" required :disabled="enviando" @change="seleccionarArchivo">
        </label>
        <button type="submit" class="rounded-lg bg-primary px-4 py-2 text-on-primary disabled:opacity-50" :disabled="enviando || !archivo">{{ enviando ? 'Presentando…' : 'Presentar proyecto actualizado' }}</button>
      </form>
    </article>
  </section>
</template>
