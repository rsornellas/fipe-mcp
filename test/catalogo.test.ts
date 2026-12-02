import { describe, expect, it } from 'vitest';
import { carregarCatalogo } from '../src/catalogo.js';
import { FIXTURE } from './helpers.js';

const catalogo = carregarCatalogo(FIXTURE);

describe('carregarCatalogo', () => {
  it('loads every row of the CSV', () => {
    expect(catalogo.veiculos).toHaveLength(33);
  });

  it('maps tipo codes to vehicle types', () => {
    const tipos = new Set(catalogo.veiculos.map((v) => v.tipo));
    expect(tipos).toEqual(new Set(['carro', 'moto', 'caminhao']));
  });

  it('maps year 32000 to Zero KM', () => {
    const onix0km = catalogo.veiculos.find((v) => v.codigo_fipe === '004517-9' && v.ano === 'Zero KM');
    expect(onix0km?.preco).toBe(88298);
    expect(catalogo.veiculos.some((v) => (v.ano as unknown) === 32000)).toBe(false);
  });

  it('parses price and keeps the formatted string', () => {
    const acura = catalogo.veiculos.find((v) => v.codigo_fipe === '038003-2');
    expect(acura).toMatchObject({
      marca: { id: 1, nome: 'Acura' },
      modelo: { id: 1, nome: 'Integra GS 1.8' },
      ano: 1992,
      combustivel: 'Gasolina',
      preco: 10463,
      preco_formatado: 'R$ 10.463,00',
    });
  });

  it('cleans repeated whitespace in model names', () => {
    const hb20 = catalogo.veiculos.find((v) => v.codigo_fipe === '015218-8');
    expect(hb20?.modelo.nome).toBe('HB20S Comfort 1.0 Flex 12V Mec.');
  });

  it('indexes vehicles by codigo FIPE', () => {
    expect(catalogo.porCodigo.get('004517-9')).toHaveLength(4);
    expect(catalogo.porCodigo.get('999999-9')).toBeUndefined();
  });

  it('lists distinct brands per vehicle type, sorted by name', () => {
    expect(catalogo.marcas('moto').map((m) => m.nome)).toEqual(['HONDA', 'TRIUMPH']);
    expect(catalogo.marcas('carro').map((m) => m.nome)).toContain('GM - Chevrolet');
  });

  it('exposes the reference month', () => {
    expect(catalogo.mesReferencia).toBe('dezembro de 2026');
  });
});
