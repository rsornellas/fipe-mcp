import { describe, expect, it } from 'vitest';
import { buscarVeiculos, interpretarAno, interpretarCombustivel } from '../src/busca.js';
import { carregarCatalogo } from '../src/catalogo.js';
import { FIXTURE } from './helpers.js';

const catalogo = carregarCatalogo(FIXTURE);
const buscar = (texto: string, extra = {}) => buscarVeiculos(catalogo, { texto, ...extra });

describe('buscarVeiculos', () => {
  it('matches model words and extracts the year as a filter', () => {
    const r = buscar('civic touring 2024');
    expect(r.total).toBe(1);
    expect(r.veiculos[0]).toMatchObject({ codigo_fipe: '014112-7', ano: 2024, preco: 186482 });
  });

  it('ignores case and accents', () => {
    expect(buscar('NASCERE').total).toBe(2);
    expect(buscar('citroen c3').total).toBe(2);
  });

  it('matches word prefixes, e.g. hb20 finds HB20S', () => {
    expect(buscar('hb20').total).toBe(3);
  });

  it('extracts fuel words as a filter', () => {
    const r = buscar('onix flex 2020');
    expect(r.total).toBe(1);
    expect(r.veiculos[0]).toMatchObject({ ano: 2020, combustivel: 'Flex' });
    expect(buscar('amarok gasolina').total).toBe(0);
  });

  it('understands "zero km" and "0km"', () => {
    expect(buscar('onix zero km').veiculos.map((v) => v.ano)).toEqual(['Zero KM']);
    expect(buscar('hb20 0km').veiculos.map((v) => v.ano)).toEqual(['Zero KM']);
  });

  it('extracts vehicle type words', () => {
    const r = buscar('honda moto');
    expect(r.total).toBe(4);
    expect(r.veiculos.every((v) => v.tipo === 'moto')).toBe(true);
  });

  it('accepts explicit filters', () => {
    expect(buscar('honda', { tipo: 'carro' }).total).toBe(7);
    expect(buscar('civic', { ano: 2023 }).total).toBe(2);
    expect(buscar('civic', { combustivel: 'Híbrido' }).total).toBe(5);
    expect(buscar('onix', { ano: 'Zero KM' }).total).toBe(1);
  });

  it('requires every word to match', () => {
    expect(buscar('civic corolla').total).toBe(0);
  });

  it('sorts newest first with Zero KM on top', () => {
    const anos = buscar('onix').veiculos.map((v) => v.ano);
    expect(anos).toEqual(['Zero KM', 2026, 2022, 2020]);
  });

  it('applies the limit but reports the full total', () => {
    const r = buscar('civic', { limite: 2 });
    expect(r.total).toBe(7);
    expect(r.veiculos).toHaveLength(2);
  });

  it('ranks exact-ish names above longer ones', () => {
    const r = buscar('civic type r');
    expect(r.veiculos[0].codigo_fipe).toBe('014113-5');
  });
});

describe('interpretarAno', () => {
  it('parses numbers, numeric strings and zero km variants', () => {
    expect(interpretarAno(2020)).toBe(2020);
    expect(interpretarAno('2020')).toBe(2020);
    expect(interpretarAno('Zero KM')).toBe('Zero KM');
    expect(interpretarAno('0km')).toBe('Zero KM');
    expect(interpretarAno('ontem')).toBeUndefined();
  });
});

describe('interpretarCombustivel', () => {
  it('maps loose spellings to canonical fuels', () => {
    expect(interpretarCombustivel('alcool')).toBe('Álcool');
    expect(interpretarCombustivel('Etanol')).toBe('Álcool');
    expect(interpretarCombustivel('GNV')).toBe('Gás Natural');
    expect(interpretarCombustivel('eletrico')).toBe('Elétrico');
    expect(interpretarCombustivel('querosene')).toBeUndefined();
  });
});
