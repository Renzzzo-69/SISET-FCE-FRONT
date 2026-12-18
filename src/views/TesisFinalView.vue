<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import axios from 'axios'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import type { Expediente, ExpedienteDetalle, ExpedienteDetalleResponse } from '@/types/api'

const auth = useAuthStore()
const router = useRouter()
const expedientes = ref<Expediente[]>([])
const seleccionado = ref<number | null>(null)
const detalle = ref<ExpedienteDetalle | null>(null)
const cargando = ref(true)
const error = ref('')
const resolucionProyecto = ref<{ numero_resolucion: string; archivo_pdf: string } | null>(null)
const errorResolucion = ref('')
const faseIniciada = computed(() =>
  ['revision_jurados_tesis_final', 'aprobacion_informe_final', 'cierre_archivo'].includes(
    detalle.value?.etapa_actual?.codigo ?? '',
  ),
)
const proyecto = computed(
  () =>
    [...(detalle.value?.informes ?? [])]
      .filter((item) => item.es_tesis === 0)
      .sort((a, b) => b.version - a.version)[0],
)
const habilitada = computed(
  () =>
    detalle.value?.etapa_actual?.codigo === 'fase_tesis_informe_final' &&
    detalle.value?.estado_actual?.codigo === 'fase_tesis_habilitada',
)
const puedeAbrirFormulario = computed(() => {
  const alumno = auth.usuario?.alumno?.id_alumno
  return (
    habilitada.value &&
    auth.tieneRol('tesista') &&
    alumno !== undefined &&
    [detalle.value?.tesista_1?.id_alumno, detalle.value?.tesista_2?.id_alumno].includes(alumno) &&
    Boolean(detalle.value?.informes.some((informe) => informe.es_tesis === 0))
  )
})
const puedeRegistrar = computed(() => puedeAbrirFormulario.value && detalle.value?.espera_tesis?.cumplida === true)
const requisitos = computed(() => [
  {
    nombre: 'Proyecto aprobado',
    valor:
      habilitada.value ||
      faseIniciada.value ||
      detalle.value?.estado_actual?.codigo === 'proyecto_aprobado'
        ? 'Sí'
        : 'Sin confirmar',
    icono: habilitada.value || faseIniciada.value ? 'check_circle' : 'info',
    conforme: habilitada.value || faseIniciada.value,
  },
  {
    nombre: 'Resolución de aprobación',
    valor:
      resolucionProyecto.value?.numero_resolucion ??
      (errorResolucion.value ? 'No se pudo consultar' : 'Pendiente'),
    icono: resolucionProyecto.value ? 'check_circle' : 'info',
    conforme: Boolean(resolucionProyecto.value),
  },
  {
    nombre: 'Observaciones pendientes',
    valor: habilitada.value
      ? 'Resueltas'
      : ['observado', 'pendiente_subsanacion'].includes(detalle.value?.estado_actual?.codigo ?? '')
        ? 'Sí'
        : 'Sin confirmar',
    icono: habilitada.value ? 'check_circle' : 'warning',
    conforme: habilitada.value,
  },
])
async function cargarDetalle() {
  if (seleccionado.value === null) return
  cargando.value = true
  error.value = ''
  detalle.value = null
  resolucionProyecto.value = null
  errorResolucion.value = ''
  try {
    const { data } = await api.get<ExpedienteDetalleResponse>(`/expedientes/${seleccionado.value}`)
    detalle.value = data.data
    try {
      const respuesta = await api.get<{
        data: {
          tipo_resolucion: string
          estado: string
          numero_resolucion: string
          archivo_pdf: string
        }[]
      }>('/resoluciones', { params: { id_expediente: seleccionado.value } })
      resolucionProyecto.value =
        respuesta.data.data.find(
          (item) => item.tipo_resolucion === 'aprobacion_proyecto' && item.estado === 'vigente',
        ) ?? null
    } catch {
      errorResolucion.value = 'No se pudo consultar la resolución de aprobación.'
    }
    if (!data.data) error.value = 'No hay información de detalle disponible para este expediente.'
  } catch (causa) {
    error.value = axios.isAxiosError(causa)
      ? causa.response?.data?.message || 'No se pudo cargar el expediente.'
      : 'No se pudo cargar el expediente.'
  } finally {
    cargando.value = false
  }
}
async function cargar() {
  cargando.value = true
  error.value = ''
  try {
    const { data } = await api.get<Expediente[]>('/expedientes')
    expedientes.value = data
    seleccionado.value =
      data.find((item) => item.id_expediente === seleccionado.value)?.id_expediente ??
      data[0]?.id_expediente ??
      null
    await cargarDetalle()
  } catch (causa) {
    error.value = axios.isAxiosError(causa)
      ? causa.response?.data?.message || 'No se pudieron cargar los expedientes.'
      : 'No se pudieron cargar los expedientes.'
  } finally {
    cargando.value = false
  }
}
function registrar() {
  if (!puedeAbrirFormulario.value || !detalle.value) return
  return router.push({
    name: 'expedientes-detalle',
    params: { id: detalle.value.id_expediente },
    query: { registrar: 'tesis-final' },
    hash: '#informes',
  })
}
onMounted(cargar)
</script>

<template>
  <section class="tesis-final" :aria-busy="cargando">
    <header class="page-heading">
      <p class="eyebrow">Seguimiento académico</p>
      <h1>Tesis Final</h1>
      <p>Consulta los requisitos de esta etapa, registra tu informe final y sigue su evaluación.</p>
    </header>
    <label v-if="expedientes.length > 1" class="file-picker"
      >Expediente<select v-model="seleccionado" :disabled="cargando" @change="cargarDetalle">
        <option v-for="item in expedientes" :key="item.id_expediente" :value="item.id_expediente">
          {{ item.cod_expediente }}
        </option>
      </select></label
    >
    <p v-if="cargando" class="empty card" role="status">Cargando estado de habilitación…</p>
    <div v-else-if="error" class="empty card" role="alert">
      <p>{{ error }}</p>
      <button @click="cargar">Reintentar</button>
    </div>
    <div v-else-if="!detalle" class="empty card">
      <span class="material-symbols-outlined" aria-hidden="true">folder_open</span>
      <p>Aún no tienes expedientes registrados.</p>
      <RouterLink :to="{ name: 'expedientes-nuevo' }">Registrar expediente</RouterLink>
    </div>
    <div v-else class="phase-grid">
      <article class="card phase-card" :class="{ enabled: puedeRegistrar, 'in-progress': faseIniciada }">
        <header class="card-heading">
          <span class="material-symbols-outlined" aria-hidden="true">{{
            puedeRegistrar ? 'check_circle' : habilitada || faseIniciada ? 'hourglass_top' : 'lock'
          }}</span
          ><span>Estado Actual</span>
        </header>
        <div class="card-body">
          <span class="phase-icon material-symbols-outlined" aria-hidden="true">{{
            puedeRegistrar ? 'check_circle' : habilitada || faseIniciada ? 'hourglass_top' : 'lock'
          }}</span>
          <h2>
            {{
              habilitada
                ? puedeRegistrar ? 'Fase habilitada' : 'Periodo mínimo en curso'
                : faseIniciada
                  ? 'Fase de tesis en curso'
                  : 'Fase bloqueada'
            }}
          </h2>
          <p>
            {{
              habilitada
                ? detalle.espera_tesis?.mensaje ?? 'No se pudo confirmar el periodo mínimo de espera.'
                : faseIniciada
                  ? 'El informe final ya ingresó a evaluación. Consulte sus rondas y el historial del expediente.'
                  : 'No es posible continuar. Revise los requisitos pendientes a continuación.'
            }}
          </p>
          <dl class="requirements">
            <div v-for="requisito in requisitos" :key="requisito.nombre">
              <dt>{{ requisito.nombre }}</dt>
              <dd :class="{ success: requisito.conforme }">
                {{ requisito.valor
                }}<span class="material-symbols-outlined" aria-hidden="true">{{
                  requisito.icono
                }}</span>
              </dd>
            </div>
          </dl>
          <button v-if="puedeAbrirFormulario && !puedeRegistrar" type="button" @click="cargarDetalle">Actualizar estado del periodo</button>
          <button class="register-button" :disabled="!puedeAbrirFormulario" @click="registrar">
            <span class="material-symbols-outlined" aria-hidden="true">{{
              puedeRegistrar ? 'upload_file' : 'block'
            }}</span
            >{{ puedeRegistrar ? 'Registrar informe final' : 'Ver formulario de tesis' }}
          </button>
        </div>
      </article>
      <article class="card phase-card project-card">
        <header class="card-heading">
          <span class="material-symbols-outlined" aria-hidden="true">history</span>Proyecto de tesis
        </header>
        <div class="card-body">
          <h2>{{ proyecto?.titulo ?? 'Proyecto registrado' }}</h2>
          <p>
            El proyecto, sus versiones, resoluciones y rondas de revisión se conservan al iniciar la
            tesis final. La tesis registra sus propias versiones y rondas.
          </p>
          <p v-if="resolucionProyecto" class="project-resolution">
            <span class="material-symbols-outlined" aria-hidden="true">verified</span>
            <span>Resolución de aprobación<strong>{{ resolucionProyecto.numero_resolucion }}</strong></span>
          </p>
          <p v-if="errorResolucion" role="alert">{{ errorResolucion }}</p>
          <nav class="project-links" aria-label="Consultar el expediente">
          <RouterLink
            :to="{ name: 'observaciones', query: { expediente: seleccionado, etapa: 'proyecto' } }"
            ><span class="material-symbols-outlined" aria-hidden="true">history</span>Rondas del proyecto<span class="material-symbols-outlined link-arrow" aria-hidden="true">chevron_right</span></RouterLink
          >
          <RouterLink
            :to="{ name: 'observaciones', query: { expediente: seleccionado, etapa: 'tesis' } }"
            ><span class="material-symbols-outlined" aria-hidden="true">rate_review</span>Rondas de la tesis<span class="material-symbols-outlined link-arrow" aria-hidden="true">chevron_right</span></RouterLink
          >
          <RouterLink :to="{ name: 'expedientes-detalle', params: { id: seleccionado } }"
            ><span class="material-symbols-outlined" aria-hidden="true">folder_open</span>Documentos e historial<span class="material-symbols-outlined link-arrow" aria-hidden="true">chevron_right</span></RouterLink
          >
          </nav>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.tesis-final {
  max-width: 1120px;
  margin: 0 auto;
  font-size: 14px;
  line-height: 20px;
}
h1,
h2,
p,
dl,
dd {
  margin: 0;
}
.page-heading {
  margin-bottom: 24px;
}
h1 {
  color: #283a70;
  font-size: 26px;
  font-weight: 700;
  line-height: 36px;
  letter-spacing: -0.5px;
  margin-bottom: 8px;
}
.page-heading p {
  max-width: 672px;
  color: #45464f;
}
.page-heading .eyebrow { margin-bottom: 6px; color: #657086; font-size: 11px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; }
.phase-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  align-items: start;
  margin-bottom: 48px;
}
.card {
  background: white;
  border: 1px solid #e0e4ed;
  border-radius: 12px;
  box-shadow: 0 2px 6px #26396806;
}
.phase-card {
  overflow: hidden;
  position: relative;
}
.card-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 24px;
  border-bottom: 1px solid #e0e4ed;
  background: #f8f9fc;
  color: #283a70;
  font-size: 13px;
  line-height: 20px;
  font-weight: 650;
}
.card-heading .material-symbols-outlined {
  font-size: 20px;
}
.card-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 24px;
}
.phase-icon {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  background: #edf0f6;
  color: #657086;
  font-size: 32px;
  margin-bottom: 8px;
}
h2 {
  color: #283a70;
  font-size: 20px;
  line-height: 28px;
  font-weight: 600;
  margin-bottom: 4px;
}
.card-body > p {
  color: #657086;
  font-size: 13px;
  line-height: 21px;
  margin-bottom: 16px;
}
.requirements {
  width: 100%;
  padding: 16px;
  margin-bottom: 24px;
  background: #f7f8fc;
  border: 1px solid #e0e4ed;
  border-radius: 8px;
  text-align: left;
  font-size: 12px;
  line-height: 16px;
}
.requirements > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 8px;
  margin-bottom: 12px;
  border-bottom: 1px solid #e2e2e8;
}
.requirements > div:last-child {
  padding: 0;
  margin: 0;
  border: 0;
}
.requirements dd {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  text-align: right;
  color: #757681;
}
.requirements dd.success {
  color: #006b5c;
}
.requirements .material-symbols-outlined {
  font-size: 16px;
}
.register-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 12px 16px;
  border: 0;
  border-radius: 8px;
  background: #283a70;
  color: white;
  font-size: 12px;
  line-height: 16px;
  font-weight: 600;
  cursor: pointer;
}
.register-button .material-symbols-outlined {
  font-size: 18px;
}
.register-button:not(:disabled):hover {
  background: #1d2c58;
}
.register-button:disabled {
  background: #e2e2e8;
  color: #45464f;
  opacity: 0.7;
  cursor: not-allowed;
}
.enabled::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: #006b5c;
}
.enabled .card-heading {
  background: #f3f3f9;
  color: #45464f;
}
.enabled .card-heading .material-symbols-outlined {
  color: #006b5c;
}
.enabled .phase-icon {
  background: #6ff5dc33;
  color: #006b5c;
  border: 1px solid #006b5c4d;
}
.in-progress .phase-icon { color: #283a70; background: #e8edf9; }
.project-card .card-body { align-items: stretch; text-align: left; gap: 14px; }
.project-card h2 { font-size: 18px; line-height: 27px; overflow-wrap: anywhere; }
.project-card .card-body > p { margin-bottom: 0; }
.project-card .project-resolution { display: flex; align-items: center; gap: 12px; padding: 14px; border: 1px solid #d6eadd; border-radius: 8px; background: #f2faf6; color: #33735f; }
.project-resolution > .material-symbols-outlined { font-size: 24px; }
.project-resolution strong { display: block; color: #1e5d49; font-size: 13px; overflow-wrap: anywhere; }
.project-links { display: grid; gap: 8px; margin-top: 4px; }
.project-links a { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border: 1px solid #e0e4ed; border-radius: 8px; color: #283a70; font-size: 13px; font-weight: 500; text-decoration: none; }
.project-links a:hover { background: #f2f4fa; border-color: #b7c4df; }
.project-links .material-symbols-outlined { font-size: 20px; }
.project-links .link-arrow { margin-left: auto; }
button:focus-visible, a:focus-visible, select:focus-visible { outline: 3px solid #7a94d652; outline-offset: 2px; }

.file-picker {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}
.file-picker select {
  padding: 8px 12px;
  background: white;
  border: 1px solid #d6dce8;
  border-radius: 8px;
  font: inherit;
}
.empty {
  display: grid;
  justify-items: center;
  gap: 16px;
  text-align: center;
  padding: 40px 24px;
}
.empty button {
  padding: 8px 16px;
  color: white;
  background: #283a70;
  border: 0;
  border-radius: 8px;
}
@media (max-width: 1023px) {
  .phase-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 480px) {
  .card-body {
    padding: 20px 16px;
  }
  h1 {
    font-size: 24px;
    line-height: 32px;
  }
}
</style>
