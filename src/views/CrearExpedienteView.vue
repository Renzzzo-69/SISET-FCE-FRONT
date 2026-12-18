<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import axios from 'axios'
import { useRouter } from 'vue-router'

import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import type { CandidatoTesista, Expediente } from '@/types/api'

interface CatalogosInforme {
  codigo_expediente?: string
  areas: Array<{ id_area_investigacion: number; nombre: string }>
  lineas: Array<{ id_linea_investigacion: number; nombre: string }>
  sublineas: Array<{
    id_sublinea_investigacion: number
    id_linea_investigacion: number
    nombre: string
  }>
  docentes: Array<{
    id_docente: number
    puede_asesorar: boolean
    nombres: string
    apellido_paterno: string
    apellido_materno: string
  }>
}

const auth = useAuthStore()
const router = useRouter()

const candidatos = ref<CandidatoTesista[]>([])
const cargandoCandidatos = ref(false)
const catalogos = ref<CatalogosInforme>({ areas: [], lineas: [], sublineas: [], docentes: [] })
const cargandoCatalogos = ref(false)
const codigoExpediente = ref('')
const creando = ref(false)
const incluirCoTesista = ref(false)
const incluirCoasesor = ref(false)
const mensajeError = ref('')
const mensajeCandidatos = ref('')
const mensajeCatalogos = ref('')
const erroresServidor = ref<Record<string, string>>({})
const intentoEnvio = ref(false)
const camposVisitados = reactive<Record<string, boolean>>({})
const errores = computed(() => ({
  ...Object.fromEntries(
    Object.entries(obtenerErrores()).filter(
      ([campo]) =>
        intentoEnvio.value ||
        camposVisitados[campo] ||
        (campo === 'titulo' && cantidadPalabrasTitulo.value > 20) ||
        (campo === 'solicitud_adjunta' && formulario.solicitud_adjunta !== null) ||
        (campo === 'proyecto_adjunto' && formulario.proyecto_adjunto !== null) ||
        (campo === 'proyecto_word' && formulario.proyecto_word !== null),
    ),
  ),
  ...erroresServidor.value,
}))
const confirmaciones = reactive({ normativas: false, documentos: false })
const formulario = reactive({
  id_co_tesista: null as number | null,
  solicitud_adjunta: null as File | null,
  id_area_investigacion: null as number | null,
  id_linea_investigacion: null as number | null,
  id_sublinea_investigacion: null as number | null,
  id_asesor: null as number | null,
  id_coasesor: null as number | null,
  titulo: '',
  resumen: '',
  proyecto_adjunto: null as File | null,
  proyecto_word: null as File | null,
})

const puedeRegistrar = computed(() => auth.tieneRol('tesista'))
const alumnoPropio = computed(() => auth.usuario?.alumno ?? null)
const nombreSolicitud = computed(() => formulario.solicitud_adjunta?.name ?? 'Pendiente')
const nombreProyecto = computed(() => formulario.proyecto_adjunto?.name ?? 'Pendiente')
const nombreProyectoWord = computed(() => formulario.proyecto_word?.name ?? 'Pendiente')
const cantidadPalabrasTitulo = computed(
  () => formulario.titulo.trim().split(/\s+/).filter(Boolean).length,
)
const sublineasDisponibles = computed(() =>
  catalogos.value.sublineas.filter(
    (sublinea) => sublinea.id_linea_investigacion === formulario.id_linea_investigacion,
  ),
)
function actualizarLinea() {
  formulario.id_sublinea_investigacion = null
}
const asesoresDisponibles = computed(() =>
  catalogos.value.docentes.filter((docente) => docente.puede_asesorar),
)
const coasesoresDisponibles = computed(() =>
  catalogos.value.docentes.filter((docente) => docente.id_docente !== formulario.id_asesor),
)
watch(
  () => formulario.id_asesor,
  () => {
    if (formulario.id_coasesor === formulario.id_asesor) formulario.id_coasesor = null
  },
  { flush: 'sync' },
)
watch(
  () => ({ ...formulario }),
  (actual, anterior) => {
    for (const campo of Object.keys(actual) as Array<keyof typeof formulario>) {
      if (actual[campo] !== anterior[campo]) delete erroresServidor.value[campo]
    }
  },
  { flush: 'sync' },
)
function marcarVisitado(event: FocusEvent) {
  const campo = (event.target as HTMLInputElement).name
  if (campo) camposVisitados[campo] = true
}

function nombreAlumno(alumno: CandidatoTesista) {
  return [alumno.apellido_paterno, alumno.apellido_materno, alumno.nombres]
    .filter(Boolean)
    .join(' ')
}

function nombreDocente(docente: CatalogosInforme['docentes'][number]) {
  return [docente.apellido_paterno, docente.apellido_materno, docente.nombres]
    .filter(Boolean)
    .join(' ')
}

function mensajeDesdeError(error: unknown, accion: string) {
  if (!axios.isAxiosError(error)) {
    return `No se pudo ${accion}.`
  }

  if (error.response?.status === 401) {
    return 'La sesión expiró. Inicie sesión nuevamente.'
  }

  if (error.response?.status === 403) {
    return `No tiene autorización para ${accion}.`
  }

  if (error.response?.status === 422) {
    return 'Revise los campos marcados e intente nuevamente.'
  }

  return error.response?.data?.message || `No se pudo ${accion}.`
}

function asignarErroresDeValidacion(error: unknown) {
  if (!axios.isAxiosError(error) || error.response?.status !== 422) {
    return
  }

  const erroresApi = error.response.data?.errors as Record<string, string[]> | undefined

  if (!erroresApi) {
    return
  }

  erroresServidor.value = Object.fromEntries(
    Object.entries(erroresApi).map(([campo, mensajes]) => [
      campo === 'id_tesista' ? 'alumno' : campo,
      mensajes[0] ?? 'Valor inválido.',
    ]),
  )
}

function seleccionarSolicitud(event: Event) {
  const input = event.target as HTMLInputElement
  formulario.solicitud_adjunta = input.files?.[0] ?? null
}

function seleccionarProyecto(event: Event) {
  const input = event.target as HTMLInputElement
  formulario.proyecto_adjunto = input.files?.[0] ?? null
}

function seleccionarProyectoWord(event: Event) {
  formulario.proyecto_word = (event.target as HTMLInputElement).files?.[0] ?? null
}

function actualizarCoTesista() {
  if (incluirCoTesista.value && !candidatos.value.length && !cargandoCandidatos.value) {
    void cargarCandidatos()
  }
  if (!incluirCoTesista.value) {
    formulario.id_co_tesista = null
  }
}

function actualizarCoasesor() {
  if (!incluirCoasesor.value) {
    formulario.id_coasesor = null
  }
}

function obtenerErrores() {
  const siguientes: Record<string, string> = {}
  const solicitud = formulario.solicitud_adjunta
  const proyecto = formulario.proyecto_adjunto

  if (alumnoPropio.value === null) {
    siguientes.alumno = 'Su cuenta no tiene un perfil Alumno activo para registrar el expediente.'
  }

  if (
    incluirCoTesista.value &&
    !candidatos.value.some((alumno) => alumno.id_alumno === formulario.id_co_tesista)
  ) {
    siguientes.id_co_tesista = 'Seleccione un Tesista dos válido.'
  }

  if (solicitud === null) {
    siguientes.solicitud_adjunta = 'Adjunte la solicitud en formato PDF o DOCX.'
  } else if (
    !/\.(pdf|docx)$/i.test(solicitud.name) ||
    ![
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ].includes(solicitud.type)
  ) {
    siguientes.solicitud_adjunta = 'La solicitud debe ser un archivo PDF o DOCX.'
  } else if (solicitud.size > 30 * 1024 * 1024) {
    siguientes.solicitud_adjunta = 'La solicitud no puede superar 30 MiB.'
  }

  if (!Number.isInteger(formulario.id_area_investigacion)) {
    siguientes.id_area_investigacion = 'Seleccione un área de investigación.'
  }

  if (
    !catalogos.value.lineas.some(
      (linea) => linea.id_linea_investigacion === formulario.id_linea_investigacion,
    )
  ) {
    siguientes.id_linea_investigacion = 'Seleccione una línea de investigación.'
  }
  if (
    !sublineasDisponibles.value.some(
      (s) => s.id_sublinea_investigacion === formulario.id_sublinea_investigacion,
    )
  ) {
    siguientes.id_sublinea_investigacion = 'Seleccione una sublínea de investigación.'
  }

  if (!asesoresDisponibles.value.some((docente) => docente.id_docente === formulario.id_asesor)) {
    siguientes.id_asesor = 'Seleccione un asesor de su misma escuela.'
  }

  if (incluirCoasesor.value && !Number.isInteger(formulario.id_coasesor)) {
    siguientes.id_coasesor = 'Seleccione un coasesor válido.'
  } else if (
    incluirCoasesor.value &&
    formulario.id_coasesor !== null &&
    formulario.id_coasesor === formulario.id_asesor
  ) {
    siguientes.id_coasesor = 'El coasesor debe ser distinto al asesor propuesto.'
  }

  if (!formulario.titulo.trim()) {
    siguientes.titulo = 'Ingrese el título del proyecto.'
  } else if (cantidadPalabrasTitulo.value > 20) {
    siguientes.titulo = 'El título no puede superar las 20 palabras.'
  }

  if (!formulario.resumen.trim()) {
    siguientes.resumen = 'Ingrese el resumen ejecutivo.'
  }

  for (const [campo, archivo, extension, mime] of [
    ['proyecto_adjunto', proyecto, 'pdf', 'application/pdf'],
    [
      'proyecto_word',
      formulario.proyecto_word,
      'docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
  ] as const) {
    if (archivo === null) {
      siguientes[campo] = `Adjunte el proyecto en formato ${extension.toUpperCase()}.`
    } else if (!archivo.name.toLowerCase().endsWith(`.${extension}`) || archivo.type !== mime) {
      siguientes[campo] = `El proyecto debe ser un archivo ${extension.toUpperCase()}.`
    } else if (archivo.size > 30 * 1024 * 1024) {
      siguientes[campo] = 'El proyecto no puede superar 30 MiB por archivo.'
    }
  }

  if (!confirmaciones.normativas || !confirmaciones.documentos) {
    siguientes.confirmaciones = 'Confirme las validaciones previas para enviar el expediente.'
  }

  return siguientes
}

function validarFormulario() {
  intentoEnvio.value = true
  return Object.keys(obtenerErrores()).length === 0
}

async function cargarCandidatos() {
  if (!puedeRegistrar.value || alumnoPropio.value === null) {
    return
  }

  cargandoCandidatos.value = true
  mensajeCandidatos.value = ''

  try {
    const { data } = await api.get<CandidatoTesista[]>('/alumnos/candidatos-tesista')
    candidatos.value = data
  } catch (error) {
    mensajeCandidatos.value = mensajeDesdeError(error, 'consultar los candidatos a Tesista dos')
  } finally {
    cargandoCandidatos.value = false
  }
}

async function cargarCatalogos() {
  if (!puedeRegistrar.value || alumnoPropio.value === null) {
    return
  }

  cargandoCatalogos.value = true
  mensajeCatalogos.value = ''

  try {
    const { data } = await api.get<CatalogosInforme>('/informes-tesis/catalogos', {
      params: { inscripcion: 1 },
    })
    catalogos.value = data
    codigoExpediente.value = data.codigo_expediente ?? ''
  } catch (error) {
    mensajeCatalogos.value = mensajeDesdeError(error, 'consultar los catálogos académicos')
  } finally {
    cargandoCatalogos.value = false
  }
}

async function registrarExpediente() {
  mensajeError.value = ''

  const alumno = alumnoPropio.value
  const solicitud = formulario.solicitud_adjunta
  const proyecto = formulario.proyecto_adjunto

  if (
    !validarFormulario() ||
    alumno === null ||
    solicitud === null ||
    proyecto === null ||
    formulario.proyecto_word === null
  ) {
    return
  }

  const datos = new FormData()
  datos.append('id_tesista', String(alumno.id_alumno))
  datos.append('solicitud_adjunta', solicitud)
  datos.append('id_area_investigacion', String(formulario.id_area_investigacion))
  datos.append('id_linea_investigacion', String(formulario.id_linea_investigacion))
  datos.append('id_sublinea_investigacion', String(formulario.id_sublinea_investigacion))
  datos.append('id_asesor', String(formulario.id_asesor))
  datos.append('titulo', formulario.titulo.trim())
  datos.append('resumen', formulario.resumen.trim())
  datos.append('proyecto_adjunto', proyecto)
  datos.append('proyecto_word', formulario.proyecto_word)
  datos.append('declaro_normativas', '1')
  datos.append('declaro_documentos_fieles', '1')

  if (incluirCoTesista.value && formulario.id_co_tesista !== null) {
    datos.append('id_co_tesista', String(formulario.id_co_tesista))
  }

  if (incluirCoasesor.value && formulario.id_coasesor !== null) {
    datos.append('id_coasesor', String(formulario.id_coasesor))
  }

  creando.value = true

  try {
    const { data } = await api.post<Expediente>('/expedientes/registro-proyecto', datos)
    auth.sincronizarExpedientes([
      ...auth.expedientes.filter((item) => item.id_expediente !== data.id_expediente),
      data,
    ])
    await router.push({ name: 'expedientes' })
  } catch (error) {
    asignarErroresDeValidacion(error)
    mensajeError.value = mensajeDesdeError(error, 'registrar el expediente')
  } finally {
    creando.value = false
  }
}

onMounted(() => {
  void cargarCandidatos()
  void cargarCatalogos()
})
</script>

<template>
  <section class="registration-page">
    <header class="page-heading">
      <div>
        <p class="eyebrow">Gestión académica</p>
        <h1>Registrar Expediente Digital</h1>
        <p class="page-description">
          Complete los datos y adjunte la solicitud para iniciar su proceso.
        </p>
      </div>
      <button
        type="button"
        class="secondary-button"
        :disabled="creando"
        @click="router.push({ name: 'expedientes' })"
      >
        <span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
        Volver a mis expedientes
      </button>
    </header>

    <div v-if="!puedeRegistrar" class="interface-state error-state" role="alert">
      <span class="material-symbols-outlined" aria-hidden="true">error</span>
      <div>
        <h2>Registro no disponible</h2>
        <p>Su rol no puede registrar expedientes.</p>
      </div>
    </div>

    <div v-else-if="alumnoPropio === null" class="interface-state error-state" role="alert">
      <span class="material-symbols-outlined" aria-hidden="true">error</span>
      <div>
        <h2>Perfil de tesista no disponible</h2>
        <p>Su cuenta no tiene un perfil Alumno activo para registrar el expediente.</p>
      </div>
    </div>

    <form
      v-else
      class="registration-form"
      novalidate
      @focusout="marcarVisitado"
      @submit.prevent="registrarExpediente"
    >
      <div v-if="mensajeError" class="interface-state error-state" role="alert">
        <span class="material-symbols-outlined" aria-hidden="true">error</span>
        <div>
          <h2>No se pudo registrar el expediente</h2>
          <p>{{ mensajeError }}</p>
        </div>
      </div>

      <div class="form-grid">
        <section class="form-column">
          <article class="form-card">
            <header class="card-heading">
              <span class="material-symbols-outlined" aria-hidden="true">edit_document</span>
              <div>
                <p class="card-kicker">Sección A</p>
                <h2>Datos del Expediente</h2>
              </div>
            </header>

            <div class="fields-grid">
              <label class="field field-span">
                <span>Tipo de trámite</span>
                <select disabled aria-describedby="tramite-help">
                  <option>Aprobación de proyecto de tesis</option>
                </select>
                <small id="tramite-help" class="hint"
                  >Este registro abre el flujo de aprobación de proyecto de tesis.</small
                >
              </label>

              <label class="field field-span">
                <span>N.º de expediente</span>
                <input
                  type="text"
                  :value="codigoExpediente"
                  :placeholder="cargandoCatalogos ? 'Consultando número…' : 'No disponible'"
                  aria-describedby="numero-expediente-help"
                  readonly
                />
                <small id="numero-expediente-help" class="hint">
                  Se confirma al registrar; puede cambiar si otro tesista registra antes.
                </small>
              </label>

              <small v-if="errores.alumno" class="field-error field-span">{{
                errores.alumno
              }}</small>

              <div class="field">
                <label class="check-label"
                  ><input
                    v-model="incluirCoTesista"
                    type="checkbox"
                    @change="actualizarCoTesista"
                  /><span>¿Tesista dos?</span></label
                >
                <select
                  aria-label="Tesista 2"
                  v-model.number="formulario.id_co_tesista"
                  name="id_co_tesista"
                  :aria-invalid="Boolean(errores.id_co_tesista)"
                  :disabled="!incluirCoTesista || cargandoCandidatos"
                >
                  <option :value="null">Seleccione Tesista dos...</option>
                  <option
                    v-for="alumno in candidatos"
                    :key="alumno.id_alumno"
                    :value="alumno.id_alumno"
                  >
                    {{ nombreAlumno(alumno) }}
                  </option>
                </select>
                <small v-if="cargandoCandidatos" class="hint">Cargando candidatos…</small>
                <small v-else-if="mensajeCandidatos" class="field-error" role="alert">{{
                  mensajeCandidatos
                }}</small>
                <small v-else-if="!candidatos.length" class="hint"
                  >No hay otros alumnos activos de su escuela sin expediente disponibles.</small
                >
                <button v-if="mensajeCandidatos" type="button" @click="cargarCandidatos">
                  Reintentar carga de tesistas
                </button>
                <small v-if="errores.id_co_tesista" class="field-error">{{
                  errores.id_co_tesista
                }}</small>
              </div>

              <label class="field field-span">
                <span>Título del proyecto</span>
                <textarea
                  v-model.trim="formulario.titulo"
                  name="titulo"
                  :aria-invalid="Boolean(errores.titulo)"
                  rows="2"
                  placeholder="Ingrese el título propuesto..."
                  required
                ></textarea>
                <small class="hint" :class="{ 'field-error': errores.titulo }"
                  >{{ cantidadPalabrasTitulo }}/20 palabras</small
                >
                <small v-if="errores.titulo" class="field-error">{{ errores.titulo }}</small>
              </label>

              <label class="field">
                <span>Área de investigación</span>
                <select
                  v-model.number="formulario.id_area_investigacion"
                  name="id_area_investigacion"
                  :aria-invalid="Boolean(errores.id_area_investigacion)"
                  :disabled="cargandoCatalogos"
                  required
                >
                  <option :value="null">Seleccione un área...</option>
                  <option
                    v-for="area in catalogos.areas"
                    :key="area.id_area_investigacion"
                    :value="area.id_area_investigacion"
                  >
                    {{ area.nombre }}
                  </option>
                </select>
                <small v-if="errores.id_area_investigacion" class="field-error">{{
                  errores.id_area_investigacion
                }}</small>
              </label>

              <label class="field">
                <span>Línea de investigación</span>
                <select
                  v-model.number="formulario.id_linea_investigacion"
                  name="id_linea_investigacion"
                  :aria-invalid="Boolean(errores.id_linea_investigacion)"
                  :disabled="cargandoCatalogos"
                  required
                  @change="actualizarLinea"
                >
                  <option :value="null">Seleccione una línea...</option>
                  <option
                    v-for="linea in catalogos.lineas"
                    :key="linea.id_linea_investigacion"
                    :value="linea.id_linea_investigacion"
                  >
                    {{ linea.nombre }}
                  </option>
                </select>
                <small v-if="errores.id_linea_investigacion" class="field-error">{{
                  errores.id_linea_investigacion
                }}</small>
                <small v-if="!cargandoCatalogos && !mensajeCatalogos && !catalogos.lineas.length">
                  No hay líneas de investigación asignadas a su escuela. Comuníquese con UDI.
                </small>
              </label>

              <label class="field">
                <span>Sublínea de investigación</span>
                <select
                  v-model.number="formulario.id_sublinea_investigacion"
                  name="id_sublinea_investigacion"
                  :aria-invalid="Boolean(errores.id_sublinea_investigacion)"
                  :disabled="cargandoCatalogos || formulario.id_linea_investigacion === null"
                  required
                >
                  <option :value="null">Seleccione una sublínea...</option>
                  <option
                    v-for="sublinea in sublineasDisponibles"
                    :key="sublinea.id_sublinea_investigacion"
                    :value="sublinea.id_sublinea_investigacion"
                  >
                    {{ sublinea.nombre }}
                  </option>
                </select>
                <small v-if="errores.id_sublinea_investigacion" class="field-error">{{
                  errores.id_sublinea_investigacion
                }}</small>
              </label>

              <label class="field">
                <span>Asesor propuesto</span>
                <select
                  v-model.number="formulario.id_asesor"
                  name="id_asesor"
                  :aria-invalid="Boolean(errores.id_asesor)"
                  :disabled="cargandoCatalogos"
                  required
                >
                  <option :value="null">Seleccione un asesor...</option>
                  <option
                    v-for="docente in asesoresDisponibles"
                    :key="docente.id_docente"
                    :value="docente.id_docente"
                  >
                    {{ nombreDocente(docente) }}
                  </option>
                </select>
                <small v-if="errores.id_asesor" class="field-error">{{ errores.id_asesor }}</small>
              </label>

              <div class="field">
                <label class="check-label"
                  ><input
                    v-model="incluirCoasesor"
                    type="checkbox"
                    @change="actualizarCoasesor"
                  /><span>¿Coasesor?</span></label
                >
                <select
                  v-model.number="formulario.id_coasesor"
                  name="id_coasesor"
                  :aria-invalid="Boolean(errores.id_coasesor)"
                  :disabled="!incluirCoasesor || cargandoCatalogos"
                >
                  <option :value="null">Seleccione un coasesor...</option>
                  <option
                    v-for="docente in coasesoresDisponibles"
                    :key="docente.id_docente"
                    :value="docente.id_docente"
                  >
                    {{ nombreDocente(docente) }}
                  </option>
                </select>
                <small v-if="errores.id_coasesor" class="field-error">{{
                  errores.id_coasesor
                }}</small>
              </div>

              <small v-if="cargandoCatalogos" class="hint field-span"
                >Cargando catálogos académicos…</small
              >
              <small v-else-if="mensajeCatalogos" class="field-error field-span" role="alert">{{
                mensajeCatalogos
              }}</small>
              <button v-if="mensajeCatalogos" type="button" @click="cargarCatalogos">
                Reintentar catálogos
              </button>

              <label class="field field-span">
                <span>Resumen ejecutivo</span>
                <textarea
                  v-model.trim="formulario.resumen"
                  name="resumen"
                  :aria-invalid="Boolean(errores.resumen)"
                  rows="4"
                  placeholder="Breve descripción del proyecto..."
                  required
                ></textarea>
                <small v-if="errores.resumen" class="field-error">{{ errores.resumen }}</small>
              </label>
            </div>
          </article>
        </section>

        <aside class="form-column">
          <article class="form-card">
            <header class="card-heading">
              <span class="material-symbols-outlined" aria-hidden="true">folder_open</span>
              <div>
                <p class="card-kicker">Sección B</p>
                <h2>Documentos</h2>
              </div>
            </header>

            <div class="document-list">
              <div class="document-item" :class="{ 'has-error': errores.solicitud_adjunta }">
                <span class="material-symbols-outlined" aria-hidden="true">description</span>
                <div class="document-copy">
                  <strong>Solicitud de inscripción</strong>
                  <span
                    :class="
                      formulario.solicitud_adjunta ? 'document-status is-loaded' : 'document-status'
                    "
                    >{{ formulario.solicitud_adjunta ? 'Cargado' : 'Pendiente' }}</span
                  >
                  <small v-if="formulario.solicitud_adjunta">{{ nombreSolicitud }}</small>
                </div>
                <label class="icon-button" title="Adjuntar solicitud">
                  <span class="material-symbols-outlined" aria-hidden="true">upload</span
                  ><span class="sr-only">Adjuntar solicitud</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    name="solicitud_adjunta"
                    :aria-invalid="Boolean(errores.solicitud_adjunta)"
                    @change="seleccionarSolicitud"
                  />
                </label>
              </div>
              <small class="document-hint">PDF o DOCX, con un tamaño máximo de 30 MiB.</small>
              <small v-if="errores.solicitud_adjunta" class="field-error">{{
                errores.solicitud_adjunta
              }}</small>

              <div class="document-item" :class="{ 'has-error': errores.proyecto_adjunto }">
                <span class="material-symbols-outlined" aria-hidden="true">task</span>
                <div class="document-copy">
                  <strong>Proyecto de tesis · PDF</strong>
                  <span
                    :class="
                      formulario.proyecto_adjunto ? 'document-status is-loaded' : 'document-status'
                    "
                    >{{ formulario.proyecto_adjunto ? 'Cargado' : 'Pendiente' }}</span
                  >
                  <small v-if="formulario.proyecto_adjunto">{{ nombreProyecto }}</small>
                </div>
                <label class="icon-button" title="Adjuntar proyecto en PDF">
                  <span class="material-symbols-outlined" aria-hidden="true">upload</span
                  ><span class="sr-only">Adjuntar proyecto en PDF</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    name="proyecto_adjunto"
                    :aria-invalid="Boolean(errores.proyecto_adjunto)"
                    @change="seleccionarProyecto"
                  />
                </label>
              </div>
              <small class="document-hint"
                >PDF obligatorio, máximo 30 MiB. Adjunte la misma versión en Word.</small
              >
              <small v-if="errores.proyecto_adjunto" class="field-error">{{
                errores.proyecto_adjunto
              }}</small>

              <div class="document-item" :class="{ 'has-error': errores.proyecto_word }">
                <span class="material-symbols-outlined" aria-hidden="true">task</span>
                <div class="document-copy">
                  <strong>Proyecto de tesis · Word</strong>
                  <span
                    :class="
                      formulario.proyecto_word ? 'document-status is-loaded' : 'document-status'
                    "
                    >{{ formulario.proyecto_word ? 'Cargado' : 'Pendiente' }}</span
                  >
                  <small v-if="formulario.proyecto_word">{{ nombreProyectoWord }}</small>
                </div>
                <label class="icon-button" title="Adjuntar proyecto en Word">
                  <span class="material-symbols-outlined" aria-hidden="true">upload</span
                  ><span class="sr-only">Adjuntar proyecto en Word</span>
                  <input
                    type="file"
                    accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    name="proyecto_word"
                    :aria-invalid="Boolean(errores.proyecto_word)"
                    @change="seleccionarProyectoWord"
                  />
                </label>
              </div>
              <small class="document-hint">Word (.docx) obligatorio, máximo 30 MiB.</small>
              <small v-if="errores.proyecto_word" class="field-error">{{
                errores.proyecto_word
              }}</small>
            </div>
          </article>

          <article class="form-card">
            <header class="card-heading">
              <span class="material-symbols-outlined" aria-hidden="true">fact_check</span>
              <div>
                <p class="card-kicker">Sección C</p>
                <h2>Validación previa</h2>
              </div>
            </header>
            <p class="pending-copy">Confirme las declaraciones antes de enviar el expediente.</p>
            <label class="declaration"
              ><input
                v-model="confirmaciones.normativas"
                name="confirmaciones"
                :aria-invalid="Boolean(errores.confirmaciones) && !confirmaciones.normativas"
                type="checkbox"
              /><span>He revisado las normativas vigentes.</span></label
            >
            <label class="declaration"
              ><input
                v-model="confirmaciones.documentos"
                name="confirmaciones"
                :aria-invalid="Boolean(errores.confirmaciones) && !confirmaciones.documentos"
                type="checkbox"
              /><span
                >Declaro que los documentos adjuntos son copias fieles al original.</span
              ></label
            >
            <small v-if="errores.confirmaciones" class="field-error">{{
              errores.confirmaciones
            }}</small>
          </article>
        </aside>
      </div>

      <footer class="action-bar">
        <div class="flow-info">
          <span class="material-symbols-outlined" aria-hidden="true">account_tree</span>
          <p>
            <strong>Asignación inicial del sistema</strong>Registro de expediente digital ·
            Pendiente de derivación
          </p>
        </div>
        <div class="action-buttons">
          <button
            type="button"
            class="text-button"
            :disabled="creando"
            @click="router.push({ name: 'expedientes' })"
          >
            Cancelar
          </button>
          <button type="submit" class="primary-button" :disabled="creando">
            <span class="material-symbols-outlined" aria-hidden="true">send</span
            >{{ creando ? 'Enviando…' : 'Enviar expediente' }}
          </button>
        </div>
      </footer>
    </form>
  </section>
</template>

<style scoped>
.registration-page,
.registration-form {
  display: grid;
  width: 100%;
  gap: var(--siset-space-6);
}
.page-heading,
.action-bar,
.action-buttons,
.card-heading,
.document-item,
.flow-info,
.interface-state {
  display: flex;
  align-items: center;
}
.page-heading,
.action-bar {
  justify-content: space-between;
  gap: var(--siset-space-4);
}
.eyebrow,
.card-kicker {
  margin: 0 0 var(--siset-space-1);
  color: var(--siset-color-primary);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
h1,
h2,
p {
  margin: 0;
}
h1 {
  color: var(--siset-color-primary);
  font-size: clamp(1.5rem, 2vw, 1.9rem);
  line-height: 1.2;
}
h2 {
  color: var(--siset-color-text);
  font-size: 1rem;
}
.page-description {
  margin-top: var(--siset-space-2);
  color: var(--siset-color-text-muted);
}
button {
  min-height: 2.75rem;
  border-radius: var(--siset-radius-lg);
  transition:
    background-color 160ms ease,
    border-color 160ms ease,
    color 160ms ease;
}
.secondary-button,
.text-button {
  padding: var(--siset-space-2) var(--siset-space-4);
  color: var(--siset-color-primary);
  font-weight: 700;
  background: var(--siset-color-surface);
  border: 1px solid var(--siset-color-border-strong);
}
.secondary-button {
  display: inline-flex;
  gap: var(--siset-space-2);
  align-items: center;
}
.secondary-button:hover,
.text-button:hover {
  background: var(--siset-color-surface-muted);
}
.primary-button {
  display: inline-flex;
  gap: var(--siset-space-2);
  align-items: center;
  padding: var(--siset-space-2) var(--siset-space-5);
  color: var(--siset-color-surface);
  font-weight: 700;
  background: var(--siset-color-primary);
  border: 1px solid var(--siset-color-primary);
  box-shadow: var(--siset-shadow-sm);
}
.primary-button:hover {
  background: var(--siset-color-primary-container);
  border-color: var(--siset-color-primary-container);
}
button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
.interface-state {
  gap: var(--siset-space-4);
  padding: var(--siset-space-5);
  border: 1px solid var(--siset-color-border);
  border-radius: var(--siset-radius-xl);
}
.interface-state .material-symbols-outlined {
  font-size: 2rem;
}
.error-state {
  color: var(--siset-color-error);
  background: var(--siset-color-error-container);
  border-color: var(--siset-color-error);
}
.error-state h2,
.error-state p {
  color: var(--siset-color-error);
}
.form-grid {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(20rem, 5fr);
  gap: var(--siset-space-5);
  align-items: start;
}
.form-column {
  display: grid;
  gap: var(--siset-space-5);
}
.form-card {
  padding: var(--siset-space-5);
  background: var(--siset-color-surface);
  border: 1px solid var(--siset-color-border);
  border-radius: var(--siset-radius-xl);
  box-shadow: var(--siset-shadow-sm);
}
.card-heading {
  gap: var(--siset-space-3);
  padding-bottom: var(--siset-space-4);
  margin-bottom: var(--siset-space-5);
  border-bottom: 1px solid var(--siset-color-border);
}
.card-heading > .material-symbols-outlined {
  color: var(--siset-color-primary);
  font-size: 1.4rem;
}
.fields-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--siset-space-5);
}
.field {
  display: grid;
  gap: var(--siset-space-2);
  color: var(--siset-color-text);
  font-size: 0.875rem;
  font-weight: 700;
}
.field-span {
  grid-column: span 2;
}
.field b,
.field-error {
  color: var(--siset-color-error);
}
input,
select,
textarea {
  width: 100%;
  padding: var(--siset-space-3);
  color: var(--siset-color-text);
  line-height: 1.3;
  background: var(--siset-color-background);
  border: 1px solid var(--siset-color-border);
  border-radius: var(--siset-radius-lg);
}
textarea {
  resize: vertical;
}
input[readonly],
input:disabled,
select:disabled,
textarea:disabled {
  color: var(--siset-color-text-muted);
  cursor: not-allowed;
  background: var(--siset-color-surface-muted);
}
.hint,
.document-hint,
.pending-copy {
  color: var(--siset-color-text-muted);
  font-size: 0.75rem;
  font-weight: 400;
}
[aria-invalid='true'],
.document-item.has-error {
  border-color: var(--siset-color-error);
  background: var(--siset-color-error-container);
  outline-color: var(--siset-color-error);
}
.hint.field-error {
  color: var(--siset-color-error);
}
.field-error {
  font-size: 0.75rem;
}
.check-label,
.declaration {
  display: inline-flex;
  gap: var(--siset-space-2);
  align-items: center;
  min-height: 2rem;
  cursor: pointer;
}
.check-label input,
.declaration input {
  appearance: none;
  display: inline-grid;
  place-content: center;
  flex: 0 0 1.25rem;
  width: 1.25rem;
  height: 1.25rem;
  padding: 0;
  border-radius: 0.3rem;
  cursor: pointer;
}
.check-label input:checked,
.declaration input:checked {
  color: white;
  background: var(--siset-color-primary);
  border-color: var(--siset-color-primary);
}
.check-label input:checked::after,
.declaration input:checked::after {
  content: '\2714';
  font-size: 0.95rem;
  font-weight: 700;
}
.check-label:has(input:checked),
.declaration:has(input:checked) {
  color: var(--siset-color-primary);
  background: color-mix(in srgb, var(--siset-color-primary) 8%, transparent);
  border-radius: var(--siset-radius-lg);
}
input:focus-visible {
  outline: 2px solid var(--siset-color-primary);
  outline-offset: 3px;
}
.document-list {
  display: grid;
  gap: var(--siset-space-3);
}
.document-item {
  gap: var(--siset-space-3);
  padding: var(--siset-space-3);
  background: var(--siset-color-background);
  border: 1px solid var(--siset-color-border);
  border-radius: var(--siset-radius-lg);
}
.document-item > .material-symbols-outlined {
  color: var(--siset-color-primary);
}
.document-copy {
  display: grid;
  flex: 1;
  gap: var(--siset-space-1);
  min-width: 0;
}
.document-copy strong,
.document-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.document-copy small {
  color: var(--siset-color-text-muted);
  font-size: 0.75rem;
}
.document-status {
  justify-self: start;
  padding: 0.15rem var(--siset-space-2);
  color: var(--siset-color-error);
  font-size: 0.6875rem;
  font-weight: 700;
  background: var(--siset-color-error-container);
  border-radius: var(--siset-radius-md);
}
.document-status.is-loaded {
  color: var(--siset-color-success);
  background: var(--siset-color-success-container);
}
.icon-button {
  display: inline-grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  color: var(--siset-color-primary);
  cursor: pointer;
  border-radius: 50%;
}
.icon-button:hover {
  background: color-mix(in srgb, var(--siset-color-primary) 10%, transparent);
}
.icon-button input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
}
.is-disabled {
  opacity: 0.7;
}
.pending-copy {
  margin: calc(var(--siset-space-5) * -0.25) 0 var(--siset-space-3);
}
.declaration {
  align-items: flex-start;
  width: 100%;
  padding: var(--siset-space-3) 0;
  color: var(--siset-color-text-muted);
  font-size: 0.875rem;
  border-top: 1px solid var(--siset-color-border);
}
.declaration.is-disabled {
  cursor: not-allowed;
}
.action-bar {
  flex-wrap: wrap;
  padding-top: var(--siset-space-5);
  border-top: 1px solid var(--siset-color-border);
}
.flow-info {
  gap: var(--siset-space-3);
  color: var(--siset-color-text-muted);
  font-size: 0.8125rem;
}
.flow-info .material-symbols-outlined {
  color: var(--siset-color-primary);
}
.flow-info strong {
  display: block;
  color: var(--siset-color-text);
}
.action-buttons {
  gap: var(--siset-space-3);
}
@media (max-width: 64rem) {
  .form-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 48rem) {
  .page-heading,
  .action-bar {
    align-items: stretch;
    flex-direction: column;
  }
  .secondary-button,
  .action-buttons,
  .text-button,
  .primary-button {
    width: 100%;
  }
  .action-buttons {
    flex-direction: column-reverse;
  }
  .fields-grid {
    grid-template-columns: 1fr;
  }
  .field-span {
    grid-column: auto;
  }
  .form-card {
    padding: var(--siset-space-4);
  }
}
</style>
