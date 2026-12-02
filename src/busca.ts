import { type Ano, type Catalogo, type Combustivel, type Tipo, type Veiculo, ZERO_KM } from './catalogo.js';
import { normalizar, tokenizar } from './normalizar.js';

export interface FiltrosBusca {
  texto: string;
  tipo?: Tipo;
  ano?: Ano;
  combustivel?: Combustivel;
  limite?: number;
}

export interface ResultadoBusca {
  total: number;
  veiculos: Veiculo[];
}

export const LIMITE_PADRAO = 20;

const COMBUSTIVEL_POR_PALAVRA: Record<string, Combustivel> = {
  gasolina: 'Gasolina',
  alcool: 'Álcool',
  etanol: 'Álcool',
  diesel: 'Diesel',
  eletrico: 'Elétrico',
  flex: 'Flex',
  hibrido: 'Híbrido',
  gnv: 'Gás Natural',
  'gas natural': 'Gás Natural',
};

const TIPO_POR_PALAVRA: Record<string, Tipo> = {
  carro: 'carro',
  carros: 'carro',
  moto: 'moto',
  motos: 'moto',
  motocicleta: 'moto',
  motocicletas: 'moto',
  caminhao: 'caminhao',
  caminhoes: 'caminhao',
};

const ZERO_KM_REGEX = /\b(zero ?km|0 ?km)\b/;
const ANO_REGEX = /^(19|20)\d{2}$/;

export function interpretarAno(valor: number | string): Ano | undefined {
  if (typeof valor === 'number') return Number.isInteger(valor) ? valor : undefined;
  const texto = normalizar(valor);
  if (ZERO_KM_REGEX.test(texto)) return ZERO_KM;
  return ANO_REGEX.test(texto) ? Number(texto) : undefined;
}

export function interpretarCombustivel(valor: string): Combustivel | undefined {
  return COMBUSTIVEL_POR_PALAVRA[normalizar(valor)];
}

/** Pull year, fuel and vehicle-type words out of free text; the rest are name tokens. */
function extrairFiltros(texto: string) {
  let resto = normalizar(texto);
  let ano: Ano | undefined;
  let combustivel: Combustivel | undefined;
  let tipo: Tipo | undefined;

  if (ZERO_KM_REGEX.test(resto)) {
    ano = ZERO_KM;
    resto = resto.replace(ZERO_KM_REGEX, ' ');
  }
  if (resto.includes('gas natural')) {
    combustivel = 'Gás Natural';
    resto = resto.replace('gas natural', ' ');
  }

  const tokens: string[] = [];
  for (const token of tokenizar(resto)) {
    if (ano === undefined && ANO_REGEX.test(token)) ano = Number(token);
    else if (combustivel === undefined && COMBUSTIVEL_POR_PALAVRA[token]) combustivel = COMBUSTIVEL_POR_PALAVRA[token];
    else if (tipo === undefined && TIPO_POR_PALAVRA[token]) tipo = TIPO_POR_PALAVRA[token];
    else tokens.push(token);
  }
  return { tokens, ano, combustivel, tipo };
}

function casaTokens(tokensVeiculo: string[], tokensBusca: string[]): boolean {
  return tokensBusca.every((t) => tokensVeiculo.some((v) => v.startsWith(t)));
}

function ordemAno(ano: Ano): number {
  return ano === ZERO_KM ? Number.MAX_SAFE_INTEGER : ano;
}

export function buscarVeiculos(catalogo: Catalogo, filtros: FiltrosBusca): ResultadoBusca {
  const extraidos = extrairFiltros(filtros.texto);
  const tipo = filtros.tipo ?? extraidos.tipo;
  const ano = filtros.ano ?? extraidos.ano;
  const combustivel = filtros.combustivel ?? extraidos.combustivel;
  const limite = filtros.limite ?? LIMITE_PADRAO;

  const encontrados: { veiculo: Veiculo; sobra: number }[] = [];
  for (const v of catalogo.veiculos) {
    if (tipo && v.tipo !== tipo) continue;
    if (ano !== undefined && v.ano !== ano) continue;
    if (combustivel && v.combustivel !== combustivel) continue;
    const tokensVeiculo = v.textoBusca.split(/[^a-z0-9]+/).filter(Boolean);
    if (!casaTokens(tokensVeiculo, extraidos.tokens)) continue;
    // Fewer unmatched words in the name means a closer match.
    encontrados.push({ veiculo: v, sobra: tokensVeiculo.length - extraidos.tokens.length });
  }

  encontrados.sort(
    (a, b) =>
      a.sobra - b.sobra ||
      a.veiculo.modelo.nome.localeCompare(b.veiculo.modelo.nome, 'pt-BR') ||
      ordemAno(b.veiculo.ano) - ordemAno(a.veiculo.ano),
  );

  return { total: encontrados.length, veiculos: encontrados.slice(0, limite).map((e) => e.veiculo) };
}
