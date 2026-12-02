import { describe, expect, it } from 'vitest';
import { limparNome, normalizar, parsePreco, tokenizar } from '../src/normalizar.js';

describe('normalizar', () => {
  it('removes accents and lowercases', () => {
    expect(normalizar('NÀSCERE Elétrico Citroën')).toBe('nascere eletrico citroen');
  });

  it('collapses whitespace and trims', () => {
    expect(normalizar('  HB20S   Comfort ')).toBe('hb20s comfort');
  });
});

describe('tokenizar', () => {
  it('splits on spaces and punctuation, dropping empties', () => {
    expect(tokenizar('Civic Sed.Touring 2.0 (Híbrido)')).toEqual(['civic', 'sed', 'touring', '2', '0', 'hibrido']);
  });

  it('keeps hyphenated words split', () => {
    expect(tokenizar('Type-R')).toEqual(['type', 'r']);
  });
});

describe('parsePreco', () => {
  it('parses Brazilian currency strings', () => {
    expect(parsePreco('R$ 10.463,00')).toBe(10463);
    expect(parsePreco('R$ 990.000,50')).toBe(990000.5);
    expect(parsePreco('R$ 6.944,00')).toBe(6944);
  });

  it('throws on garbage', () => {
    expect(() => parsePreco('abc')).toThrow();
  });
});

describe('limparNome', () => {
  it('collapses inner whitespace and trims without changing case', () => {
    expect(limparNome('HB20S Comfort 1.0  Flex ')).toBe('HB20S Comfort 1.0 Flex');
  });
});
