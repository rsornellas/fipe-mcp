# 0001 — Snapshot em CSV versionado em vez da API FIPE ao vivo

Data: 2026-12-02 · Status: aceito

## Contexto

O servidor precisa responder perguntas sobre Preço FIPE de carros, motos e caminhões.
Havia duas fontes possíveis:

- uma API pública ao vivo (FIPE API v2), que exige token para uso razoável, limita
  requisições por dia e gasta várias chamadas por pergunta (marca → modelo → ano → preço);
- um arquivo `veiculos.csv` com a tabela inteira de um único Mês de referência (dezembro de 2026).

## Decisão

Usar só o `veiculos.csv`, versionado em `data/` e incluído no pacote npm.
Todo o catálogo é carregado em memória na inicialização. Nenhuma chamada de rede.

## Consequências

- Funciona offline, sem token, sem limite de requisições e sem latência de rede.
- Uma pergunta é respondida com uma única chamada de tool.
- Os preços ficam congelados no Mês de referência do arquivo. Toda resposta informa
  `mes_referencia` para o modelo não apresentar o preço como atual.
- Não há histórico de preços nem meses anteriores.
- Atualizar os preços exige trocar o CSV e publicar nova versão.
- A origem do CSV não é divulgada; a licença MIT do repositório cobre só o código.
