import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { buscarVeiculos, interpretarAno, interpretarCombustivel, LIMITE_PADRAO } from './busca.js';
import { type Ano, type Catalogo, type Marca, TIPOS, type Veiculo, ZERO_KM } from './catalogo.js';
import { normalizar, tokenizar } from './normalizar.js';

const VERSAO = '0.1.0';
const LIMITE_MODELOS_PADRAO = 100;

// ---------- shared schemas ----------

const tipoSchema = z.enum(TIPOS).describe('Tipo de veículo: carro, moto ou caminhao');
const anoEntrada = z
  .union([z.number().int(), z.string()])
  .describe('Ano do modelo (ex.: 2020) ou "zero km" para veículo novo');
const codigoFipeSchema = z.string().describe('Código FIPE no formato 000000-0');
const anoSaida = z.union([z.number().int(), z.literal(ZERO_KM)]);
const marcaSchema = z.object({ id: z.number().int(), nome: z.string() });

const veiculoSaida = z.object({
  tipo: tipoSchema,
  marca: z.string(),
  modelo: z.string(),
  codigo_fipe: z.string(),
  ano: anoSaida,
  combustivel: z.string(),
  preco: z.number().describe('Preço FIPE em reais'),
  preco_formatado: z.string(),
});

const precoAno = z.object({
  ano: anoSaida,
  combustivel: z.string(),
  preco: z.number(),
  preco_formatado: z.string(),
});

const somenteLeitura = { readOnlyHint: true, openWorldHint: false } as const;

// ---------- result helpers ----------

function ok<T extends Record<string, unknown>>(dados: T) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(dados) }], structuredContent: dados };
}

function erro(mensagem: string) {
  return { content: [{ type: 'text' as const, text: mensagem }], isError: true };
}

function paraSaida(v: Veiculo): z.infer<typeof veiculoSaida> {
  return {
    tipo: v.tipo,
    marca: v.marca.nome,
    modelo: v.modelo.nome,
    codigo_fipe: v.codigo_fipe,
    ano: v.ano,
    combustivel: v.combustivel,
    preco: v.preco,
    preco_formatado: v.preco_formatado,
  };
}

function ordemAno(ano: Ano): number {
  return ano === ZERO_KM ? Number.MAX_SAFE_INTEGER : ano;
}

function rotuloAno(ano: Ano): string {
  return String(ano);
}

/** Resolve a brand by id or by partial, accent-insensitive name. */
function resolverMarca(marcas: Marca[], entrada: string): Marca[] {
  const texto = entrada.trim();
  if (/^\d+$/.test(texto)) return marcas.filter((m) => m.id === Number(texto));
  const exata = marcas.filter((m) => normalizar(m.nome) === normalizar(texto));
  if (exata.length > 0) return exata;
  const tokensBusca = tokenizar(texto);
  return marcas.filter((m) => {
    const tokensMarca = tokenizar(m.nome);
    return tokensBusca.every((t) => tokensMarca.some((tm) => tm.startsWith(t)));
  });
}

// ---------- server ----------

export function criarServidor(catalogo: Catalogo): McpServer {
  const servidor = new McpServer({ name: 'fipe-mcp', version: VERSAO });
  const mes = catalogo.mesReferencia;
  const avisoMes = `Preços da tabela FIPE de ${mes}; não são preços atuais.`;

  servidor.registerTool(
    'buscar_veiculos',
    {
      title: 'Buscar veículos na tabela FIPE',
      description:
        'Busca carros, motos e caminhões por texto livre (marca, modelo, ano, combustível) e retorna o preço FIPE de cada ' +
        'ano-modelo encontrado. Ex.: "civic touring 2024", "onix flex 0km", "honda moto". Use primeiro esta tool. ' +
        avisoMes,
      inputSchema: z.object({
        texto: z.string().min(1).describe('Texto livre, ex.: "hb20 comfort 2023 flex"'),
        tipo: tipoSchema.optional(),
        ano: anoEntrada.optional(),
        combustivel: z
          .string()
          .optional()
          .describe('Gasolina, Álcool, Diesel, Elétrico, Flex, Híbrido ou Gás Natural'),
        limite: z.number().int().min(1).max(100).optional().describe(`Máximo de resultados (padrão ${LIMITE_PADRAO})`),
      }),
      outputSchema: z.object({ mes_referencia: z.string(), total: z.number().int(), veiculos: z.array(veiculoSaida) }),
      annotations: somenteLeitura,
    },
    async ({ texto, tipo, ano, combustivel, limite }) => {
      const anoFiltro = ano === undefined ? undefined : interpretarAno(ano);
      if (ano !== undefined && anoFiltro === undefined) return erro(`Ano inválido: ${ano}. Use um ano (ex.: 2020) ou "zero km".`);
      const combustivelFiltro = combustivel === undefined ? undefined : interpretarCombustivel(combustivel);
      if (combustivel !== undefined && combustivelFiltro === undefined) {
        return erro(`Combustível inválido: ${combustivel}. Use Gasolina, Álcool, Diesel, Elétrico, Flex, Híbrido ou Gás Natural.`);
      }
      const r = buscarVeiculos(catalogo, { texto, tipo, ano: anoFiltro, combustivel: combustivelFiltro, limite });
      return ok({ mes_referencia: mes, total: r.total, veiculos: r.veiculos.map(paraSaida) });
    },
  );

  servidor.registerTool(
    'consultar_preco',
    {
      title: 'Consultar preço por código FIPE',
      description:
        'Retorna o preço FIPE de todos os anos-modelo de um código FIPE, ou de um ano só. ' +
        'O código FIPE vem de buscar_veiculos ou listar_modelos. ' +
        avisoMes,
      inputSchema: z.object({ codigo_fipe: codigoFipeSchema, ano: anoEntrada.optional() }),
      outputSchema: z.object({
        mes_referencia: z.string(),
        codigo_fipe: z.string(),
        tipo: tipoSchema,
        marca: z.string(),
        modelo: z.string(),
        anos: z.array(precoAno),
      }),
      annotations: somenteLeitura,
    },
    async ({ codigo_fipe, ano }) => {
      const veiculos = catalogo.porCodigo.get(codigo_fipe.trim());
      if (!veiculos) return erro(`Código FIPE ${codigo_fipe} não existe. Use buscar_veiculos para encontrar o código.`);
      const ordenados = [...veiculos].sort((a, b) => ordemAno(b.ano) - ordemAno(a.ano));
      let selecionados = ordenados;
      if (ano !== undefined) {
        const anoFiltro = interpretarAno(ano);
        selecionados = ordenados.filter((v) => v.ano === anoFiltro);
        if (selecionados.length === 0) {
          const disponiveis = ordenados.map((v) => rotuloAno(v.ano)).join(', ');
          return erro(`Ano ${ano} não existe para o código ${codigo_fipe}. Anos disponíveis: ${disponiveis}.`);
        }
      }
      const [primeiro] = ordenados;
      return ok({
        mes_referencia: mes,
        codigo_fipe: primeiro.codigo_fipe,
        tipo: primeiro.tipo,
        marca: primeiro.marca.nome,
        modelo: primeiro.modelo.nome,
        anos: selecionados.map((v) => ({
          ano: v.ano,
          combustivel: v.combustivel,
          preco: v.preco,
          preco_formatado: v.preco_formatado,
        })),
      });
    },
  );

  servidor.registerTool(
    'listar_marcas',
    {
      title: 'Listar marcas',
      description: 'Lista as marcas da tabela FIPE de um tipo de veículo (carro, moto ou caminhao).',
      inputSchema: z.object({ tipo: tipoSchema }),
      outputSchema: z.object({ mes_referencia: z.string(), tipo: tipoSchema, marcas: z.array(marcaSchema) }),
      annotations: somenteLeitura,
    },
    async ({ tipo }) => ok({ mes_referencia: mes, tipo, marcas: catalogo.marcas(tipo) }),
  );

  servidor.registerTool(
    'listar_modelos',
    {
      title: 'Listar modelos de uma marca',
      description:
        'Lista os modelos (com código FIPE) de uma marca. A marca pode ser o id ou parte do nome ("vw", "chevrolet"). ' +
        'Se o nome casar com mais de uma marca, retorna ambigua=true e as opções.',
      inputSchema: z.object({
        tipo: tipoSchema,
        marca: z.string().min(1).describe('Id da marca ou parte do nome'),
        filtro: z.string().optional().describe('Palavras que o nome do modelo deve conter, ex.: "onix lt"'),
        limite: z
          .number()
          .int()
          .min(1)
          .max(1000)
          .optional()
          .describe(`Máximo de modelos (padrão ${LIMITE_MODELOS_PADRAO})`),
      }),
      outputSchema: z.object({
        mes_referencia: z.string(),
        ambigua: z.boolean(),
        opcoes: z.array(marcaSchema).optional(),
        marca: marcaSchema.optional(),
        total: z.number().int().optional(),
        modelos: z.array(z.object({ codigo_fipe: z.string(), nome: z.string() })).optional(),
      }),
      annotations: somenteLeitura,
    },
    async ({ tipo, marca, filtro, limite }) => {
      const candidatas = resolverMarca(catalogo.marcas(tipo), marca);
      if (candidatas.length === 0) return erro(`Marca "${marca}" não encontrada para ${tipo}. Use listar_marcas.`);
      if (candidatas.length > 1) return ok({ mes_referencia: mes, ambigua: true, opcoes: candidatas });

      const [escolhida] = candidatas;
      const tokensFiltro = filtro ? tokenizar(filtro) : [];
      const modelos = new Map<string, string>();
      for (const v of catalogo.veiculos) {
        if (v.tipo !== tipo || v.marca.id !== escolhida.id || modelos.has(v.codigo_fipe)) continue;
        const tokensModelo = tokenizar(v.modelo.nome);
        if (!tokensFiltro.every((t) => tokensModelo.some((tm) => tm.startsWith(t)))) continue;
        modelos.set(v.codigo_fipe, v.modelo.nome);
      }
      const lista = [...modelos]
        .map(([codigo_fipe, nome]) => ({ codigo_fipe, nome }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return ok({
        mes_referencia: mes,
        ambigua: false,
        marca: escolhida,
        total: lista.length,
        modelos: lista.slice(0, limite ?? LIMITE_MODELOS_PADRAO),
      });
    },
  );

  servidor.registerTool(
    'listar_anos',
    {
      title: 'Listar anos-modelo',
      description: 'Lista os anos-modelo (ano e combustível) disponíveis para um código FIPE.',
      inputSchema: z.object({ codigo_fipe: codigoFipeSchema }),
      outputSchema: z.object({
        mes_referencia: z.string(),
        codigo_fipe: z.string(),
        modelo: z.string(),
        anos: z.array(z.object({ ano: anoSaida, combustivel: z.string() })),
      }),
      annotations: somenteLeitura,
    },
    async ({ codigo_fipe }) => {
      const veiculos = catalogo.porCodigo.get(codigo_fipe.trim());
      if (!veiculos) return erro(`Código FIPE ${codigo_fipe} não existe. Use buscar_veiculos para encontrar o código.`);
      const anos = [...veiculos]
        .sort((a, b) => ordemAno(b.ano) - ordemAno(a.ano))
        .map((v) => ({ ano: v.ano, combustivel: v.combustivel }));
      return ok({ mes_referencia: mes, codigo_fipe: veiculos[0].codigo_fipe, modelo: veiculos[0].modelo.nome, anos });
    },
  );

  return servidor;
}
