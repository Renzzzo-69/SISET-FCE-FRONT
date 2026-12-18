export interface RolActivo {
  id_rol: number
  codigo: string
  nombre: string
}

export interface UsuarioActual {
  id_usuario: number
  correo_electronico: string
  estado: 0 | 1
  alumno: {
    id_alumno: number
  } | null
  roles: RolActivo[]
}

export interface LoginCredentials {
  correo_electronico: string
  password: string
}

export interface LoginResponse {
  message: string
  token: string
  token_type: 'Bearer'
  usuario: Omit<UsuarioActual, 'alumno' | 'roles'>
}

export interface MeResponse {
  usuario: UsuarioActual
}

export interface Expediente {
  id_expediente: number
  cod_expediente: string
  id_tesista: number // Tesista 1
  id_co_tesista: number | null // Tesista 2; clave JSON heredada del backend
  id_etapa_actual: number
  id_estado_actual: number
  solicitud_adjunta: string | null
  version: number
  cumple: 0 | 1
  estado: 0 | 1
  tesista: ParticipanteExpediente | null
  co_tesista: ParticipanteExpediente | null
  etapa: EtapaExpedienteActual | null
  estado_actual: EstadoExpedienteActual | null
}

export interface CandidatoTesista {
  id_alumno: number
  apellido_paterno: string
  apellido_materno: string
  nombres: string
}

export interface ParticipanteExpediente {
  dni?: string | null
  celular?: string | null
  correo_electronico?: string | null
  id_alumno: number
  apellido_paterno: string
  apellido_materno: string
  nombres: string
}

export interface EtapaExpedienteActual {
  id_etapa_expediente: number
  codigo: string
  nombre: string
}

export interface EstadoExpedienteActual {
  id_estado_expediente: number
  codigo: string
  nombre: string
}

export interface InformeExpediente {
  id_informe_proyecto_tesis: number
  id_area_investigacion?: number | null
  id_sublinea_investigacion?: number | null
  area_nombre?: string | null
  linea_nombre?: string | null
  sublinea_nombre?: string | null
  id_asesor?: number | null
  id_coasesor?: number | null
  version: number
  es_tesis: 0 | 1
  titulo: string
  turnitin: number | null
  archivo_adjunto: string | null
  archivo_formato: 'pdf' | 'docx' | null
  archivo_word?: string | null
  carta_aceptacion_asesor: string | null
  carta_aceptacion_formato: 'pdf' | 'docx' | null
  estado: 0 | 1
}

export interface AreaInvestigacionCatalogo {
  id_area_investigacion: number
  nombre: string
}

export interface SublineaInvestigacionCatalogo {
  id_sublinea_investigacion: number
  id_linea_investigacion: number
  nombre: string
}

export interface DocenteCatalogo {
  id_docente: number
  nombres: string
  apellido_paterno: string
  apellido_materno: string
}

export interface CatalogosInformeTesis {
  areas: AreaInvestigacionCatalogo[]
  sublineas: SublineaInvestigacionCatalogo[]
  docentes: DocenteCatalogo[]
}

export interface InformeProyectoTesisCreado {
  id_informe_proyecto__tesis: number
  id_expediente: number
  id_area_investigacion: number
  id_sublinea_investigacion: number
  id_asesor: number
  id_coasesor: number | null
  version: number
  es_tesis: 0 | 1
  resumen: string
  titulo: string
  turnitin: null
  archivo_adjunto: string | null
  carta_aceptacion_asesor: string | null
  fecha_revision: string | null
  fecha_subsanacion: string | null
  estado: 0 | 1
}

export interface EventoHistorialExpediente {
  id_historial: number
  fecha_cambio: string
  accion_realizada: string
  detalle: string | null
  archivo_adjunto?: ArchivoConsulta | null
  solicitud_adjunta?: ArchivoConsulta | null
  etapa_anterior: EtapaExpedienteActual | null
  etapa_nueva: EtapaExpedienteActual | null
  estado_anterior: EstadoExpedienteActual | null
  estado_nuevo: EstadoExpedienteActual | null
  responsable: {
    id_usuario: number
    nombre: string | null
    roles?: { codigo: string; nombre: string }[]
  } | null
}

export interface ResumenRevisionDocumentaria {
  id_revision_documentaria: number
  numero_ronda: number
  fecha_inicio: string | null
  fecha_cierre: string | null
  resultado_final: string | null
}

export type ResultadoRevisionSubsanacion = 'aceptada' | 'rechazada'

export interface RevisarSubsanacionPayload {
  resultado: ResultadoRevisionSubsanacion
  id_informe?: number
  turnitin?: number
}

export interface SubsanacionDocumentaria {
  id_subsanacion_documentaria: number
  numero_intento: number
  detalle: string | null
  archivo_adjunto: string | null
  fecha_presentacion: string
  resultado: ResultadoRevisionSubsanacion | null
  fecha_revision: string | null
}

export interface ObservacionDocumentaria {
  id_observacion_documentaria: number
  detalle: string
  es_subsanable: boolean | 0 | 1
  estado: 'pendiente' | 'en_subsanacion' | 'cerrada'
  fecha_emision: string
  subsanaciones: SubsanacionDocumentaria[]
}

export type ResultadoEvaluacionRequisito = 'conforme' | 'observado' | 'no_presentado'

export interface EvaluacionRequisitoDocumentario {
  id_evaluacion_requisito: number
  resultado: ResultadoEvaluacionRequisito
  comentario: string | null
  fecha_evaluacion: string
  observaciones: ObservacionDocumentaria[]
}

export interface EvaluarRequisitoPayload {
  resultado: ResultadoEvaluacionRequisito
  comentario: string | null
}

export interface RegistrarObservacionPayload {
  detalle: string
  es_subsanable: boolean
}

export interface RequisitoRevisionDocumentaria {
  id_requisito_documentario: number
  codigo: string
  nombre: string
  descripcion: string | null
  estado: 0 | 1
  evaluacion: EvaluacionRequisitoDocumentario | null
}

export interface RevisionDocumentariaDetalle extends ResumenRevisionDocumentaria {
  requisitos: RequisitoRevisionDocumentaria[]
}

export interface RevisionDocumentariaConsulta {
  id_expediente: number
  rondas: ResumenRevisionDocumentaria[]
  revision: RevisionDocumentariaDetalle | null
  documentos_derivacion: {
    conformidad_tecnica: string | null
    informe_turnitin: string | null
    propuesta_jurados: string | null
    id_designacion: number | null
  }
}

export interface RevisionDocumentariaResponse {
  data: RevisionDocumentariaConsulta
}

export interface CartaAprobacionProyectoDatos {
  archivo: string
  fecha: string
  justificacion: string | null
  por_vencimiento: boolean
}

export interface ExpedienteDetalle {
  espera_tesis?: { cumplida: boolean; inicio: string | null; habilitada_desde: string | null; duracion: number | null; mensaje: string }
  id_expediente: number
  cod_expediente: string
  solicitud_adjunta: string | null
  solicitud_formato: 'pdf' | 'docx' | null
  version: number
  declaro_normativas: boolean
  declaro_documentos_fieles: boolean
  cumple: 0 | 1
  estado: 0 | 1
  tesista_1: ParticipanteExpediente | null
  tesista_2: ParticipanteExpediente | null
  etapa_actual: EtapaExpedienteActual | null
  estado_actual: EstadoExpedienteActual | null
  informes: InformeExpediente[]
  historial: EventoHistorialExpediente[]
  revision_documentaria_reciente: ResumenRevisionDocumentaria | null
}

export interface ExpedienteDetalleResponse {
  data: ExpedienteDetalle | null
}

export interface RevisionJuradoTesista {
  vigente?: boolean
  id_docente: number
  id_revision: number
  numero_ronda: number
  veredicto: string
  comentarios: string | null
  fecha_revision: string | null
  docente: string
  archivo_observacion?: ArchivoConsulta | null
  puede_subsanar?: boolean
  subsanacion?: {
    archivo: ArchivoConsulta | null
    proyecto: ArchivoConsulta | null
    fecha: string
    detalle: string | null
  } | null
}

export interface ArchivoConsulta {
  ruta: string
  formato: 'pdf' | 'docx' | null
}

export interface JuradoObservaciones {
  id_docente: number
  cargo: string
  docente: string
}
