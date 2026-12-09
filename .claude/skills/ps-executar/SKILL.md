---
name: ps-executar
description: Conduz a produção de uma peça (post, carrossel, story) do começo ao fim com padronização e aprendizado contínuo — refrescar memória e padrão do cliente, etapas em lote, lint por números, visão, aprovação e fechamento com decisão sobre o padrão. Use ao montar, ajustar ou aprovar qualquer peça de uma pauta aberta.
---

# Execução de uma peça

Uma peça por vez, do início ao fim. Esta skill é o ciclo; as ferramentas são as dos scripts (cada passo abaixo diz qual). Memória e padrão do cliente são **ponto de partida**: o que a designer ensinou vale mais.

## Ciclo

1. **Peça ativa:** confirme qual peça está aberta; `node scripts/pecas.mjs ver <slug> <peca>` (frames e conteúdo).
2. **Refrescar** (trava no hook): `node scripts/refrescar.mjs --sessao <ID> --consulta "<peça + etapa + elementos>"`. Entenda o padrão consolidado do cliente (fontes, hierarquia, cores, fundo) e siga-o; divergir só com motivo, avisando em uma linha. Mudou de etapa ou de peça → refresque de novo.
3. **Etapa = um lote** (skill `ps-plan`): layout → tipografia → acabamento. **Todo lote leva `peca` (e `folha` se for de uma folha só)** — é o que alimenta o padrão. Confira por `expect`.
4. **Lint antes de capturar:** `node scripts/lint.mjs <slug> <peca>`. `corrigir` → corrija por lote e rode de novo (não gasta visão com peça errada). `conferir` → leve os avisos para o checkpoint.
5. **Visão** (`.claude/policies/visao.md`, via `ps-art-director`): post de uma folha → **meio** (layout + tipografia) e **fim**; **carrossel/multi-tela → só o fim, uma captura por folha** (≤5 folhas por chamada). Texto "não verificável" não é aprovado.
6. **Mostrar à designer** (output style: até 3 linhas, pergunta no fim). Nada de jargão.
7. **Correção dela:** ciclo de `.claude/policies/aprendizado.md` — escopo (pergunte se ambíguo), `registrar`/`reforcar`, ajuste conferido por números (visão de correção se for visual), e `acerto` quando ela aprovar o ajuste.
8. **Aprovação → fechamento (obrigatório).** "Aprovada" só existe via `fechar.mjs`; `pecas.mjs status … aprovada` sem fechamento é recusado.
   - **Padrão do cliente** — decida pelo `lint`/`padrao.mjs comparar`:
     - já existe padrão para o tipo da folha e a peça **não diverge** → `--padrao mantido` (sem perguntar nada);
     - **não existe** padrão do tipo, ou a peça **diverge** → pergunte em linguagem de designer, citando o que mudou: *"O miolo ficou com título 90 (o usual do <cliente> é 104). Vale como novo padrão dele ou é só desta peça?"*
       - "vale como padrão" → `node scripts/padrao.mjs promover <slug> <peca> --tipo <unico|carrossel:capa|carrossel:miolo|carrossel:fecho|story> [--folha …] --fala "<aprovação dela>" --escopo-fala "<ela dizendo que vale como padrão do cliente>"` e depois `--padrao promovido`;
       - "só desta peça" → `--padrao so-desta-peca --fala "<palavras dela>"`; registre o motivo em Decisões de design do handoff;
       - "agora não" → `--padrao dispensado --fala "<palavras dela>"`.
     - Nunca promova sem o sim dela e nunca presuma o escopo.
   - **Fechar:** `node scripts/fechar.mjs <slug> <peca> --visao aprovado|dispensada --padrao promovido|mantido|so-desta-peca|dispensado [--fala "…"]`. Roda o lint (erro bloqueia), confere a decisão sobre o padrão e marca a peça `aprovada`. `--visao aprovado` só com o veredito `aprovado` do checkpoint fim; `dispensada` só se ela abrir mão (com `--fala`).
   - Depois: handoff (`ps-handoff`) com as decisões reais; exportar (`exportar.mjs`, `.claude/policies/pecas.md`) e `pecas.mjs status … exportada`.
9. **Retrabalho** de peça já aprovada: `pecas.mjs status … montando` (apaga o fechamento) e volte ao passo 3.

## Regras

- Story não se pergunta nem se sugere; só quando ela pedir, depois do post aprovado (`pecas.md`).
- Lote sem `peca` = a peça não ensina nada ao padrão (o `aplicar` avisa). Corrija o lote seguinte.
- Conflito entre ficha/padrão e memória registrada → vale a memória (palavras dela). Aprendeu algo novo → grave na hora.
- Não há atalho: nem para aprovar, nem para pular o refresco (hook), nem para promover padrão sem aprovação.
