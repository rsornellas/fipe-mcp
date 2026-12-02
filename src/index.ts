#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { carregarCatalogo } from './catalogo.js';
import { criarServidor } from './tools.js';

// data/ sits next to src/ and dist/, so this works from source and from the npm package.
const CAMINHO_CSV = fileURLToPath(new URL('../data/veiculos.csv', import.meta.url));

async function main() {
  const servidor = criarServidor(carregarCatalogo(CAMINHO_CSV));
  await servidor.connect(new StdioServerTransport());
}

main().catch((e) => {
  // stdout is the MCP channel; diagnostics go to stderr.
  console.error('fipe-mcp falhou ao iniciar:', e);
  process.exit(1);
});
