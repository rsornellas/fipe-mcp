/** Lowercase, strip diacritics and collapse whitespace. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalize and split into alphanumeric tokens. */
export function tokenizar(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
}

/** Parse "R$ 10.463,00" into 10463. */
export function parsePreco(texto: string): number {
  const limpo = texto.replace(/R\$\s*/, '').replace(/\./g, '').replace(',', '.').trim();
  if (!/^\d+(\.\d+)?$/.test(limpo)) {
    throw new Error(`Preço inválido: ${texto}`);
  }
  return Number(limpo);
}

/** Collapse repeated whitespace in display names. */
export function limparNome(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}
