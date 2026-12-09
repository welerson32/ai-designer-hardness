# Visão: checkpoints de tela

Objetivo: validar a peça olhando o Photoshop (elementos e texto) sem inflar o histórico.

## Quando

- **Meio** — só em **post de uma folha**: depois dos lotes de layout + tipografia, antes do acabamento. Confirma andamento: elementos no lugar, textos presentes, nada cortado. **Carrossel e story multi-tela não têm checkpoint de meio** (custo: N capturas, e o meio não paga o que custa); o acompanhamento no meio é por números (`expect`).
- **Fim** — antes de `status … aprovada` e antes de `exportar.mjs`. Confirma entrega: texto literal do briefing, hierarquia, margens, contraste, sem sobra/camada vazando.
- **Carrossel / multi-tela (fim): uma captura da tela POR FOLHA**, nunca o carrossel inteiro (o zoom-out para caber tudo deixa o texto ilegível). Fluxo no agente: selecionar a prancheta → `fit-on-screen` → ler o zoom → capturar só se o zoom for legível (`scripts/vista.mjs` calcula o zoom mínimo pelo menor texto). Sem cópia nem exportação (custo). Máx. **5 folhas por chamada** do `ps-art-director`; carrossel maior → chamadas em grupos. Folha com zoom ilegível = "não verificável" = não aprovada: peça conferência ao designer.
- **Correção** — depois de aplicar uma correção **visual** do designer (algo que número não prova: cor, respiro, peso, composição), antes de pedir aprovação. Uma captura, critério = a correção nas palavras dele. Serve para o harness saber como ficou o acerto e gravá-lo quando ele aprovar (`.claude/policies/aprendizado.md`). Correção que número prova (posição, tamanho, texto) → só `expect`, sem captura.
- Fora disso, só a pedido do usuário. Nunca captura "para ver como ficou" a cada lote.

## Antes de capturar: lint por números (grátis)

`node scripts/lint.mjs <slug> <peca> [--folha …]` confere, sem Photoshop e sem imagem, fontes da identidade, contraste texto × fundo, texto dentro da área de conteúdo, sobreposição e divergência do padrão do cliente. Roda **antes** de todo checkpoint de **fim** (e do meio, em post de uma folha):

- `corrigir` (há erro) → corrija por lote e rode de novo; **não gaste captura** com peça que já se sabe errada.
- `conferir` (só avisos, p.ex. divergiu do padrão) → siga para o checkpoint e leve os avisos no checklist do agente; divergência aprovada pela designer → pergunte se vira padrão (`padrao.mjs promover`) ou é só desta peça.
- `ok` → checkpoint normal. A visão fica para o que número não prova (composição, respiro, leitura).
- O lint depende de `peca`/`folha` nos lotes e de bounds no `estado.json`; o que faltar vem como `info` (não verificado), nunca como aprovação.

## Como

1. Monte o **checklist** do checkpoint: textos literais (do Briefing do handoff, por página), elementos esperados e posição, critérios visuais.
2. Chame `ps-art-director` (Agent) com: modo (`meio`|`fim`), peça, `doc.id`, `W`/`H`, checklist, limites. Prompt técnico e completo.
3. Leia só o relatório de texto (`STATUS`/`VEREDITO`). **Não repasse cru** ao usuário: resuma em até 3 linhas na linguagem do output style.
4. `ajustar` → planeje o lote de correção (`ps-plan`) e repita **uma** vez o checkpoint. Segunda reprovação → mostre o problema ao usuário e peça conferência no Photoshop.
5. `aprovado` no fim → fechamento: `node scripts/fechar.mjs <slug> <peca> --visao aprovado --padrao …` (lint + decisão sobre o padrão do cliente; é o único caminho para `aprovada`, ver skill `ps-executar`) e siga para exportar.
6. "Não verificável" no relatório = não aprovado: resolva (zoom/região) ou peça conferência ao usuário.

## Sem histórico pesado (regra fixa)

- A captura vive **só** no contexto do `ps-art-director`; ao terminar, o subagente chama `limpar_capturas` e o servidor já não grava a imagem em disco. A thread principal nunca chama `mcp__visao__*`.
- Não cole nem descreva a imagem em arquivos (`estado.json`, handoff). Registre só o veredito e a data (`notes` do estado).

## Limites

- Captura só a janela do Photoshop, em segundo plano (PrintWindow): funciona com ele atrás de outras janelas ou em outro monitor, sem trazê-lo para a frente e sem registrar outro app. Minimizado: restaura sem roubar o foco. Captura em branco ou recusada → erro (nunca imagem inútil); peça ao usuário para deixar o Photoshop aberto.
- Carrossel por folha (`select-layer` da prancheta + `fit-on-screen`, receita `get-zoom`) **escrito em 2026-12-09 sem o Photoshop aberto: ainda não validado**. Na primeira peça com carrossel confirmar que o zoom fecha na prancheta e o que a captura rende; se não fechar, a folha cai em "não verificável" e o designer confere (não voltar para exportar cópias).
- Validado em 2026-12-02 com peça vazia; **validar com peça com conteúdo** (texto, imagem, efeitos) para confirmar que a tela com GPU sai renderizada.
- Leitura de texto pequeno é falível: palavra duvidosa → "não verificável" e conferência do usuário; o texto literal continua sendo validado por `expect`/camada quando possível.
