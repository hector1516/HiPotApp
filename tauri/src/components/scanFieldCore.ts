// Normalizacion de codigos escaneados: recorte + mayusculas.
// Funcion pura para poder testearla sin montar React.

export function normalizeScanCode(raw: string): string {
  return String(raw ?? '').trim().toUpperCase();
}
