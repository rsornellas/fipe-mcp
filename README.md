# fipe-mcp

Servidor [MCP](https://modelcontextprotocol.io) para consultar a tabela FIPE de **carros, motos e caminhões**
direto do seu assistente de IA (Claude Code, Claude Desktop, Cursor, VS Code…).

- Funciona **offline**: a tabela inteira vem no repositório, sem token e sem limite de requisições.
- Preços do mês de referência **dezembro de 2026** (cerca de 51 mil anos-modelo, 11 mil modelos, 242 marcas).
- Não faz consulta por placa.

> **Aviso:** os preços são de um único mês de referência e **não são atualizados automaticamente**.
> Os dados não são oficiais e são fornecidos sem garantia. Para decisões de compra e venda, confira
> na fonte oficial da FIPE.

## Instalação

Requer Node.js 20 ou superior. O projeto roda localmente, a partir do clone (não há pacote no npm).

```bash
git clone https://github.com/rsornellas/fipe-mcp
cd fipe-mcp
npm install
npm run build
```

Isso gera `dist/index.js`. Nas configurações abaixo, troque `/caminho/para/fipe-mcp` pelo caminho absoluto
da pasta clonada (rode `pwd` dentro dela para ver).

### Claude Code

Dentro da pasta clonada:

```bash
claude mcp add fipe -- node "$PWD/dist/index.js"
```

Abra uma sessão nova do `claude` e confira com `/mcp`.

### Claude Desktop

Em `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "fipe": { "command": "node", "args": ["/caminho/para/fipe-mcp/dist/index.js"] }
  }
}
```

### Cursor

Em `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "fipe": { "command": "node", "args": ["/caminho/para/fipe-mcp/dist/index.js"] }
  }
}
```

### VS Code

Em `.vscode/mcp.json`:

```json
{
  "servers": {
    "fipe": { "type": "stdio", "command": "node", "args": ["/caminho/para/fipe-mcp/dist/index.js"] }
  }
}
```

### Testar sem assistente

O MCP Inspector abre uma página no navegador para chamar as tools manualmente:

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

## Exemplos de perguntas

- "Qual o preço FIPE do Civic EXL 2020?"
- "Quanto vale um Onix 2023 flex zero km?"
- "Compare o HB20 e o Onix, os dois 2023."
- "Liste os modelos de caminhão da Volkswagen."
- "Quais anos existem para o código FIPE 004517-9?"

## Tools

| Tool | Para quê | Parâmetros |
|---|---|---|
| `buscar_veiculos` | Busca por texto livre e já retorna os preços. É a tool principal. | `texto`, `tipo?`, `ano?`, `combustivel?`, `limite?` (padrão 20) |
| `consultar_preco` | Preço de todos os anos-modelo de um código FIPE, ou de um ano. | `codigo_fipe`, `ano?` |
| `listar_marcas` | Marcas de um tipo de veículo. | `tipo` |
| `listar_modelos` | Modelos de uma marca, com código FIPE. | `tipo`, `marca` (id ou parte do nome), `filtro?`, `limite?` (padrão 100) |
| `listar_anos` | Anos-modelo de um código FIPE. | `codigo_fipe` |

- `tipo`: `carro`, `moto` ou `caminhao`.
- `ano`: um ano (`2020`) ou `"zero km"`.
- `combustivel`: Gasolina, Álcool, Diesel, Elétrico, Flex, Híbrido ou Gás Natural.

A busca ignora maiúsculas e acentos, aceita começo de palavra (`hb20` encontra `HB20S`) e reconhece
ano, combustível, "zero km"/"0km" e tipo dentro do texto: `"onix flex 0km"`, `"cg 160 moto 2024"`.

Toda resposta é JSON (também em `structuredContent`) e traz `mes_referencia`. O preço vem como número
em reais (`preco`) e como texto (`preco_formatado`, ex.: `"R$ 55.762,00"`).

## Desenvolvimento

```bash
npm install
npm test          # Vitest, sobre test/fixtures/veiculos.csv
npm run typecheck
npm run build     # gera dist/
```

Depois de mudar o código, rode `npm run build` e reinicie o assistente.

Estrutura:

- `src/catalogo.ts` lê `data/veiculos.csv` para a memória.
- `src/busca.ts` faz a busca por texto.
- `src/tools.ts` registra as tools.
- `src/index.ts` inicia o servidor via stdio.

Termos do domínio em [GLOSSARY.md](GLOSSARY.md); decisões em [docs/adr](docs/adr).

### Formato de `data/veiculos.csv`

Separador `;`, UTF-8, todos os campos entre aspas:

```
id;tipo;id_modelo_ano;fipe_codigo;id_marca;marca;id_modelo;modelo;ano;name;combustivel;preco
```

`tipo`: 1 carro, 2 moto, 3 caminhão. `ano` 32000 = zero km. `preco` no formato `R$ 10.463,00`.
Ao trocar o arquivo por outro mês, atualize `MES_REFERENCIA` em `src/catalogo.ts`.

## Licença

O código está sob a licença [MIT](LICENSE). A licença **não** cobre os dados em `data/`.
