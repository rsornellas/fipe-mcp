import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { limparNome, normalizar, parsePreco } from './normalizar.js';

export const MES_REFERENCIA = 'dezembro de 2026';

export const TIPOS = ['carro', 'moto', 'caminhao'] as const;
export type Tipo = (typeof TIPOS)[number];

export const COMBUSTIVEIS = ['Gasolina', 'Álcool', 'Diesel', 'Elétrico', 'Flex', 'Híbrido', 'Gás Natural'] as const;
export type Combustivel = (typeof COMBUSTIVEIS)[number];

export const ZERO_KM = 'Zero KM';
export type Ano = number | typeof ZERO_KM;

export interface Marca {
  id: number;
  nome: string;
}

export interface Veiculo {
  tipo: Tipo;
  marca: Marca;
  modelo: { id: number; nome: string };
  codigo_fipe: string;
  ano: Ano;
  combustivel: Combustivel;
  preco: number;
  preco_formatado: string;
  /** Normalized "marca modelo" text used by search. */
  textoBusca: string;
}

export interface Catalogo {
  mesReferencia: string;
  veiculos: Veiculo[];
  porCodigo: Map<string, Veiculo[]>;
  marcas(tipo: Tipo): Marca[];
}

const TIPO_POR_CODIGO: Record<string, Tipo> = { '1': 'carro', '2': 'moto', '3': 'caminhao' };
// FIPE encodes "zero km" vehicles with this sentinel year.
const ANO_ZERO_KM = '32000';

interface Linha {
  tipo: string;
  fipe_codigo: string;
  id_marca: string;
  marca: string;
  id_modelo: string;
  modelo: string;
  ano: string;
  combustivel: string;
  preco: string;
}

function paraVeiculo(linha: Linha): Veiculo {
  const tipo = TIPO_POR_CODIGO[linha.tipo];
  if (!tipo) throw new Error(`Tipo desconhecido: ${linha.tipo}`);
  if (!(COMBUSTIVEIS as readonly string[]).includes(linha.combustivel)) {
    throw new Error(`Combustível desconhecido: ${linha.combustivel}`);
  }
  const marca = { id: Number(linha.id_marca), nome: limparNome(linha.marca) };
  const modelo = { id: Number(linha.id_modelo), nome: limparNome(linha.modelo) };
  return {
    tipo,
    marca,
    modelo,
    codigo_fipe: linha.fipe_codigo,
    ano: linha.ano === ANO_ZERO_KM ? ZERO_KM : Number(linha.ano),
    combustivel: linha.combustivel as Combustivel,
    preco: parsePreco(linha.preco),
    preco_formatado: linha.preco.trim(),
    textoBusca: normalizar(`${marca.nome} ${modelo.nome}`),
  };
}

export function carregarCatalogo(caminhoCsv: string): Catalogo {
  const linhas: Linha[] = parse(readFileSync(caminhoCsv, 'utf-8'), {
    columns: true,
    delimiter: ';',
    skip_empty_lines: true,
    bom: true,
  });
  const veiculos = linhas.map(paraVeiculo);

  const porCodigo = new Map<string, Veiculo[]>();
  for (const v of veiculos) {
    const lista = porCodigo.get(v.codigo_fipe);
    if (lista) lista.push(v);
    else porCodigo.set(v.codigo_fipe, [v]);
  }

  const marcasPorTipo = new Map<Tipo, Marca[]>();
  for (const tipo of TIPOS) {
    const unicas = new Map<number, Marca>();
    for (const v of veiculos) if (v.tipo === tipo) unicas.set(v.marca.id, v.marca);
    marcasPorTipo.set(
      tipo,
      [...unicas.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    );
  }

  return {
    mesReferencia: MES_REFERENCIA,
    veiculos,
    porCodigo,
    marcas: (tipo) => marcasPorTipo.get(tipo) ?? [],
  };
}
