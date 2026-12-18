<script setup lang="ts">
import { onMounted, ref } from 'vue'
import axios from 'axios'
import { RouterLink } from 'vue-router'
import api from '@/services/api'

type Plazo = { codigo: string; nombre: string; responsable: string; duracion: number; unidad: 'habiles' }
const plazos = ref<Plazo[]>([])
const cargando = ref(true)
const guardando = ref(false)
const error = ref('')
const mensaje = ref('')
const responsables: Record<string, string> = { decanatura: 'Decanatura', presidente: 'Presidente del jurado', jurado: 'Jurado', tesista: 'Tesista' }

function mensajeError(causa: unknown) {
  if (axios.isAxiosError(causa)) {
    return Object.values(causa.response?.data?.errors ?? {}).flat().join(' ') || causa.response?.data?.message || 'No se pudieron consultar o guardar los plazos.'
  }
  return 'No se pudieron consultar o guardar los plazos.'
}
async function cargar() {
  cargando.value = true
  error.value = ''
  try {
    const { data } = await api.get<{ data: Plazo[] }>('/decanatura/plazos')
    plazos.value = data.data
  } catch (causa) {
    error.value = mensajeError(causa)
  } finally {
    cargando.value = false
  }
}
async function guardar() {
  if (guardando.value || cargando.value || !plazos.value.length) return
  if (plazos.value.some((p) => !Number.isInteger(p.duracion) || p.duracion < 1 || p.duracion > 366)) {
    error.value = 'Indique duraciones enteras entre 1 y 366 días hábiles.'
    return
  }
  guardando.value = true
  error.value = ''
  mensaje.value = ''
  try {
    const { data } = await api.put<{ data: Plazo[]; message: string }>('/decanatura/plazos', {
      plazos: plazos.value.map(({ codigo, duracion }) => ({ codigo, duracion })),
    })
    plazos.value = data.data
    mensaje.value = data.message
  } catch (causa) {
    error.value = mensajeError(causa)
  } finally {
    guardando.value = false
  }
}
onMounted(cargar)
</script>

<template>
  <section class="plazos-page" :aria-busy="cargando || guardando">
    <header>
      <p class="eyebrow">Gestión del proceso</p>
      <h1>Configuración de plazos</h1>
      <p>Define las duraciones del proyecto y de la tesis en días hábiles.</p>
    </header>
    <aside class="notice">
      <p>El conteo excluye sábados, domingos, feriados y días no laborables institucionales. Los cambios se aplican a los nuevos plazos; los ya iniciados conservan su duración y vencimiento.</p>
      <RouterLink :to="{ name: 'decanatura-calendario-laboral' }">Consultar calendario laboral</RouterLink>
    </aside>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="mensaje" class="success" role="status">{{ mensaje }}</p>
    <p v-if="cargando" role="status">Cargando plazos…</p>
    <button v-else-if="!plazos.length" type="button" @click="cargar">Reintentar</button>
    <form v-else @submit.prevent="guardar">
      <fieldset :disabled="guardando">
        <section v-for="grupo in [{ prefijo: 'TES-', titulo: 'Espera mínima para presentar la tesis' }, { prefijo: 'PRO-', titulo: 'Proyecto de investigación' }, { prefijo: 'FIN-', titulo: 'Informe final de tesis' }]" :key="grupo.prefijo" class="card">
          <h2>{{ grupo.titulo }}</h2>
          <p v-if="grupo.prefijo === 'TES-'" class="description">Empieza al finalizar la fase de proyecto. Durante la espera se puede consultar el formulario, pero sus campos y la carga de archivos estarán bloqueados. Una vez cumplida, no existe plazo máximo para presentar la tesis.</p>
          <label v-for="plazo in plazos.filter((p) => p.codigo.startsWith(grupo.prefijo))" :key="plazo.codigo" class="plazo-row">
            <span><strong>{{ plazo.nombre }}</strong><small>{{ responsables[plazo.responsable] }}</small></span>
            <span class="duration"><input v-model.number="plazo.duracion" type="number" min="1" max="366" step="1" required :aria-label="`${plazo.nombre}: días hábiles`"> días hábiles</span>
          </label>
        </section>
      </fieldset>
      <footer><button type="submit" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar plazos' }}</button></footer>
    </form>
  </section>
</template>

<style scoped>
.plazos-page { max-width: 1100px; margin: auto; color: #283a70; }
header { margin-bottom: 24px; } h1 { font-size: 26px; margin: 4px 0 12px; } h2 { font-size: 18px; margin: 0 0 16px; }
.eyebrow { text-transform: uppercase; letter-spacing: 1px; font-size: 11px; font-weight: 700; }
header > p:last-child, .description { color: #657086; font-size: 14px; line-height: 1.6; }
.notice, .error, .success { padding: 18px; margin-bottom: 20px; border-radius: 10px; font-size: 14px; line-height: 1.6; }
.notice { background: #edf2fc; border: 1px solid #c8d4eb; } .notice p { margin: 0 0 8px; } .notice a { text-decoration: underline; }
.error { background: #fff0ef; color: #a32b24; } .success { background: #e2f6ed; color: #006b5c; }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; } .card { background: white; border: 1px solid #dce2ec; border-radius: 12px; padding: 24px; margin-bottom: 20px; }
.plazo-row { display: flex; align-items: center; justify-content: space-between; gap: 24px; border-top: 1px solid #e5e9f0; padding: 16px 0; font-size: 14px; }
small { display: block; color: #657086; margin-top: 5px; } .duration { display: flex; align-items: center; gap: 10px; flex-shrink: 0; font-size: 13px; color: #52607e; }
input { width: 88px; padding: 10px; background: #fff; border: 1px solid #aab8d4; border-radius: 6px; color: #283a70; }
footer { display: flex; justify-content: flex-end; } button { background: #283a70; color: white; border: 0; border-radius: 8px; padding: 12px 24px; cursor: pointer; } button:disabled { opacity: .6; cursor: wait; }
input:focus-visible, a:focus-visible, button:focus-visible { outline: 3px solid #8ba6db; outline-offset: 3px; }
@media (max-width: 640px) { .card { padding: 18px; } .plazo-row { flex-direction: column; align-items: flex-start; gap: 12px; } }
</style>
