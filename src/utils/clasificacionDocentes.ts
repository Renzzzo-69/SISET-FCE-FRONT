export const condicionesDocentes = { nombrado: 'Nombrado', contratado: 'Contratado' }
export const categoriasDocentes = { auxiliar: 'Auxiliar', asociado: 'Asociado', principal: 'Principal' }

export function etiquetaClasificacion(valor: string | null | undefined) {
  const etiquetas: Record<string, string> = { ...condicionesDocentes, ...categoriasDocentes }
  return valor ? etiquetas[valor] ?? 'Sin registrar' : 'Sin registrar'
}

export function coincideClasificacion(valor: string | null | undefined, filtro: string) {
  return !filtro || (filtro === 'sin_registrar' ? !valor : valor === filtro)
}

export function avisoCategoriaPresidente(categoria: string | null | undefined) {
  if (categoria === 'principal') return ''
  return categoria
    ? `El presidente seleccionado tiene categoría ${etiquetaClasificacion(categoria)}. Se sugiere un docente principal; verifique la elección. Puede continuar.`
    : 'El presidente seleccionado no tiene categoría registrada. Verifique sus datos. Puede continuar.'
}
