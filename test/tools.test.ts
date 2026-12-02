import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { carregarCatalogo } from '../src/catalogo.js';
import { criarServidor } from '../src/tools.js';
import { FIXTURE } from './helpers.js';

const servidor = criarServidor(carregarCatalogo(FIXTURE));
const cliente = new Client({ name: 'teste', version: '1.0.0' });

beforeAll(async () => {
  const [lado_cliente, lado_servidor] = InMemoryTransport.createLinkedPair();
  await servidor.connect(lado_servidor);
  await cliente.connect(lado_cliente);
});

afterAll(async () => {
  await cliente.close();
  await servidor.close();
});

async function chamar(name: string, args: Record<string, unknown>) {
  const r = await cliente.callTool({ name, arguments: args });
  return r as { isError?: boolean; structuredContent?: any; content: { type: string; text: string }[] };
}

describe('tools/list', () => {
  it('exposes the five tools, all read-only with output schemas', async () => {
    const { tools } = await cliente.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      ['buscar_veiculos', 'consultar_preco', 'listar_anos', 'listar_marcas', 'listar_modelos'].sort(),
    );
    for (const t of tools) {
      expect(t.outputSchema).toBeDefined();
      expect(t.annotations?.readOnlyHint).toBe(true);
    }
  });
});

describe('buscar_veiculos', () => {
  it('returns vehicles with price and reference month, without internal fields', async () => {
    const r = await chamar('buscar_veiculos', { texto: 'onix 2020' });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent).toEqual({
      mes_referencia: 'dezembro de 2026',
      total: 1,
      veiculos: [
        {
          tipo: 'carro',
          marca: 'GM - Chevrolet',
          modelo: 'ONIX HATCH LT 1.0 12V Flex 5p Mec.',
          codigo_fipe: '004517-9',
          ano: 2020,
          combustivel: 'Flex',
          preco: 55762,
          preco_formatado: 'R$ 55.762,00',
        },
      ],
    });
    expect(JSON.parse(r.content[0].text)).toEqual(r.structuredContent);
  });

  it('accepts "zero km" as the ano filter', async () => {
    const r = await chamar('buscar_veiculos', { texto: 'civic', ano: 'zero km' });
    expect(r.structuredContent.veiculos.map((v: any) => v.ano)).toEqual(['Zero KM']);
  });

  it('rejects an unknown fuel', async () => {
    const r = await chamar('buscar_veiculos', { texto: 'civic', combustivel: 'querosene' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toMatch(/Combustível/);
  });
});

describe('consultar_preco', () => {
  it('lists every model year of a FIPE code, newest first', async () => {
    const r = await chamar('consultar_preco', { codigo_fipe: '004517-9' });
    expect(r.structuredContent).toMatchObject({
      mes_referencia: 'dezembro de 2026',
      codigo_fipe: '004517-9',
      tipo: 'carro',
      marca: 'GM - Chevrolet',
      modelo: 'ONIX HATCH LT 1.0 12V Flex 5p Mec.',
    });
    expect(r.structuredContent.anos.map((a: any) => a.ano)).toEqual(['Zero KM', 2026, 2022, 2020]);
    expect(r.structuredContent.anos[1]).toEqual({ ano: 2026, combustivel: 'Flex', preco: 79987, preco_formatado: 'R$ 79.987,00' });
  });

  it('filters by year', async () => {
    const r = await chamar('consultar_preco', { codigo_fipe: '004517-9', ano: 2022 });
    expect(r.structuredContent.anos).toHaveLength(1);
  });

  it('errors on unknown code with a hint', async () => {
    const r = await chamar('consultar_preco', { codigo_fipe: '999999-9' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toMatch(/buscar_veiculos/);
  });

  it('errors on missing year and lists the available ones', async () => {
    const r = await chamar('consultar_preco', { codigo_fipe: '004517-9', ano: 1999 });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toMatch(/2020/);
  });
});

describe('listar_marcas', () => {
  it('lists brands of a vehicle type', async () => {
    const r = await chamar('listar_marcas', { tipo: 'moto' });
    expect(r.structuredContent).toEqual({
      mes_referencia: 'dezembro de 2026',
      tipo: 'moto',
      marcas: [
        { id: expect.any(Number), nome: 'HONDA' },
        { id: expect.any(Number), nome: 'TRIUMPH' },
      ],
    });
  });
});

describe('listar_modelos', () => {
  it('resolves a partial brand name', async () => {
    const r = await chamar('listar_modelos', { tipo: 'carro', marca: 'chevrolet' });
    expect(r.structuredContent).toMatchObject({
      ambigua: false,
      marca: { nome: 'GM - Chevrolet' },
      total: 1,
      modelos: [{ codigo_fipe: '004517-9', nome: 'ONIX HATCH LT 1.0 12V Flex 5p Mec.' }],
    });
  });

  it('resolves VW by its acronym and by brand id', async () => {
    const porNome = await chamar('listar_modelos', { tipo: 'carro', marca: 'vw' });
    const id = porNome.structuredContent.marca.id;
    const porId = await chamar('listar_modelos', { tipo: 'carro', marca: String(id) });
    expect(porId.structuredContent.modelos).toEqual(porNome.structuredContent.modelos);
  });

  it('returns options when the brand is ambiguous', async () => {
    const r = await chamar('listar_modelos', { tipo: 'carro', marca: 'c' });
    expect(r.structuredContent.ambigua).toBe(true);
    expect(r.structuredContent.opcoes.map((m: any) => m.nome)).toEqual(['Cadillac', 'Citroën', 'GM - Chevrolet']);
  });

  it('filters models and applies the limit', async () => {
    const r = await chamar('listar_modelos', { tipo: 'carro', marca: 'honda', filtro: 'type', limite: 5 });
    expect(r.structuredContent.modelos.map((m: any) => m.codigo_fipe)).toEqual(['014113-5']);
    const limitado = await chamar('listar_modelos', { tipo: 'carro', marca: 'honda', limite: 1 });
    expect(limitado.structuredContent).toMatchObject({ total: 2 });
    expect(limitado.structuredContent.modelos).toHaveLength(1);
  });

  it('errors on unknown brand', async () => {
    const r = await chamar('listar_modelos', { tipo: 'carro', marca: 'ferrari' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toMatch(/listar_marcas/);
  });
});

describe('listar_anos', () => {
  it('lists model years for a FIPE code', async () => {
    const r = await chamar('listar_anos', { codigo_fipe: '015218-8' });
    expect(r.structuredContent).toEqual({
      mes_referencia: 'dezembro de 2026',
      codigo_fipe: '015218-8',
      modelo: 'HB20S Comfort 1.0 Flex 12V Mec.',
      anos: [
        { ano: 'Zero KM', combustivel: 'Flex' },
        { ano: 2027, combustivel: 'Flex' },
        { ano: 2023, combustivel: 'Flex' },
      ],
    });
  });
});
