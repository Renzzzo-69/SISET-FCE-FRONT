<script setup lang="ts">
import { ref } from 'vue'
import { descargarDocumentoPrivado, verDocumentoPrivado } from '@/services/api'
import type { CartaAprobacionProyectoDatos } from '@/types/api'

const props = defineProps<{ carta: CartaAprobacionProyectoDatos; codigo: string }>()
const ocupado = ref(false)
const error = ref('')
function fecha(valor: string) {
  return new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(valor))
}
async function abrir(descargar = false) {
  if (ocupado.value) return
  ocupado.value = true
  error.value = ''
  try {
    if (descargar) await descargarDocumentoPrivado(props.carta.archivo, `Carta-aprobacion-${props.codigo}`)
    else await verDocumentoPrivado(props.carta.archivo)
  } catch {
    error.value = 'No se pudo abrir la carta de aprobación. Intente nuevamente.'
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <div class="rounded-xl border border-outline-variant/40 bg-surface-container-low p-4 sm:p-5" :aria-busy="ocupado">
    <h4 class="font-bold text-primary">Carta de aprobación del proyecto</h4>
    <p class="mt-1 text-sm text-on-surface-variant">Remitida por el presidente del jurado el {{ fecha(carta.fecha) }}.</p>
    <p class="mt-3 text-sm font-bold" :class="carta.por_vencimiento ? 'text-tertiary' : 'text-secondary'">{{ carta.por_vencimiento ? 'Aprobación por vencimiento del plazo de jurados sin respuesta' : 'Aprobación de los tres jurados' }}</p>
    <div v-if="carta.por_vencimiento" class="mt-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-3 text-sm">
      <p class="font-bold text-primary">Justificación del presidente</p>
      <p class="mt-1 whitespace-pre-line break-words text-on-surface-variant">{{ carta.justificacion }}</p>
    </div>
    <div class="mt-4 flex flex-wrap gap-3">
      <button type="button" :disabled="ocupado" class="flex items-center gap-2 rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary disabled:opacity-50" :aria-label="`Ver carta de aprobación de ${codigo}`" @click="abrir()"><span class="material-symbols-outlined" aria-hidden="true">visibility</span>Ver carta</button>
      <button type="button" :disabled="ocupado" class="flex items-center gap-2 rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold text-primary disabled:opacity-50" :aria-label="`Descargar carta de aprobación de ${codigo}`" @click="abrir(true)"><span class="material-symbols-outlined" aria-hidden="true">download</span>Descargar</button>
    </div>
    <p v-if="error" role="alert" class="mt-3 text-sm text-error">{{ error }}</p>
  </div>
</template>
