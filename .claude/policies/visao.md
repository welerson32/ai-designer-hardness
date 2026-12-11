# Visão: checkpoints de tela

Objetivo: validar a peça olhando o Photoshop (elementos e texto) sem inflar o histórico.

## Quando

- **Meio** — depois dos lotes de layout + tipografia da peça, antes do acabamento. Confirma andamento: elementos no lugar, textos presentes, nada cortado.
- **Fim** — antes de `status … aprovada` e antes de `exportar.mjs`. Confirma entrega: texto literal do briefing, hierarquia, margens, contraste, sem sobra/camada vazando.
- Carrossel: um checkpoint por prancheta, no mesmo `ps-art-director` (uma captura por prancheta, no máximo; peça inteira cabendo na janela → uma captura só).
- **Correção** — depois de aplicar uma correção **visual** do designer (algo que número não prova: cor, respiro, peso, composição), antes de pedir aprovação. Uma captura, critério = a correção nas palavras dele. Serve para o harness saber como ficou o acerto e gravá-lo quando ele aprovar (`.claude/policies/aprendizado.md`). Correção que número prova (posição, tamanho, texto) → só `expect`, sem captura.
- Fora disso, só a pedido do usuário. Nunca captura "para ver como ficou" a cada lote.

## Como

1. Monte o **checklist** do checkpoint: textos literais (do Briefing do handoff, por página), elementos esperados e posição, critérios visuais.
2. Chame `ps-art-director` (Agent) com: modo (`meio`|`fim`), peça, `doc.id`, `W`/`H`, checklist, limites. Prompt técnico e completo.
3. Leia só o relatório de texto (`STATUS`/`VEREDITO`). **Não repasse cru** ao usuário: resuma em até 3 linhas na linguagem do output style.
4. `ajustar` → planeje o lote de correção (`ps-plan`) e repita **uma** vez o checkpoint. Segunda reprovação → mostre o problema ao usuário e peça conferência no Photoshop.
5. `aprovado` no fim → `pecas.mjs status … aprovada` e siga para exportar.
6. "Não verificável" no relatório = não aprovado: resolva (zoom/região) ou peça conferência ao usuário.

## Sem histórico pesado (regra fixa)

- A captura vive **só** no contexto do `ps-art-director`; ao terminar, o subagente chama `limpar_capturas` e o servidor já não grava a imagem em disco. A thread principal nunca chama `mcp__visao__*`.
- Não cole nem descreva a imagem em arquivos (`estado.json`, handoff). Registre só o veredito e a data (`notes` do estado).

## Limites

- Captura só a janela do Photoshop, em segundo plano (PrintWindow): funciona com ele atrás de outras janelas ou em outro monitor, sem trazê-lo para a frente e sem registrar outro app. Minimizado: restaura sem roubar o foco. Captura em branco ou recusada → erro (nunca imagem inútil); peça ao usuário para deixar o Photoshop aberto.
- Validado em 2026-12-02 com peça vazia; **validar com peça com conteúdo** (texto, imagem, efeitos) para confirmar que a tela com GPU sai renderizada.
- Leitura de texto pequeno é falível: palavra duvidosa → "não verificável" e conferência do usuário; o texto literal continua sendo validado por `expect`/camada quando possível.
