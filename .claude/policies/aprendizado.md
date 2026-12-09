# Aprendizado: erros, acertos e escopo

Objetivo: o harness aprende o que **funcionou** (e foi aprovado), não só o que deu errado. Antes da visão, ele corrigia sem saber como ficou e podia "insistir no erro". Agora cada correção fecha um ciclo: corrigir → conferir → aprovar → gravar o acerto.

## 0. Refrescar antes de atuar (regra fixa)

O harness "aprendia num dia e desaprendia no outro" porque consultar a memória era opcional e só existia o que foi gravado por correção. Agora:

- **Antes de planejar qualquer etapa** (e ao abrir/retomar pauta): `node scripts/refrescar.mjs --sessao <ID> --consulta "<peça + etapa + elementos>"`. Uma chamada traz: núcleo, aprendizados/acertos parecidos e a **ficha dos posts já feitos do cliente** (fontes, tamanhos, cores, fundo, decisões do handoff, extraídos dos lotes realmente aplicados).
- Trava: o hook `refrescar-guard` nega `aplicar.mjs <lote>.json` sem refresco da sessão nos últimos 45 min (exceto exportação). Compactar a conversa invalida o refresco.
- Como usar: entenda o padrão (hierarquia, fontes, cores, fundo, margens, logo/CTA, exportação) e siga-o. Palavras do designer (memória) > ficha; a ficha mostra como ficou o que ele aprovou. Divergir só com motivo, avisando em uma linha.
- Sem post anterior nem memória para o ponto → pergunte; não invente.
- A ficha vem dos arquivos de `workspace/pautas/*/etapas` e do handoff das pautas com peça `aprovada`/`exportada`: por isso, ao aprovar uma peça, mantenha o handoff com as Decisões de design reais.

## 0b. Padrão do cliente (`scripts/padrao.mjs`)

Como as peças **aprovadas** do cliente são feitas, consolidado em `workspace/clientes/<slug>/padrao.json` (versionado, por tipo: `unico`, `carrossel:capa`, `carrossel:miolo`, `carrossel:fecho`, `story`). O `refrescar` mostra o padrão consolidado como ponto de partida.

- Fonte: os lotes aplicados, que carregam `peca` (e `folha`). Posições ficam relativas à folha.
- `extrair <slug> <peca> [--folha]` → rascunho (não grava). `comparar … --tipo <chave>` → onde a peça diverge do padrão.
- **Promover** (`promover … --tipo --fala --escopo-fala`): só peça `aprovada`/`exportada`, com as palavras dela de aprovação e de que **vale como padrão do cliente** (nunca presuma; pergunte "Vale como padrão do <cliente>?"). Versão anterior vai para o histórico; o acerto também entra na memória (busca).
- Divergiu do padrão e ela aprovou → pergunte se é só desta peça ou novo padrão. Só desta peça → Decisões de design do handoff.
- Padrão não substitui o que ela ensinou: regra registrada na memória vale mais.

## 1. Escopo — nunca presuma

O que serve a um cliente nem sempre serve a outro.

| O designer disse | Escopo |
|---|---|
| "só para este cliente", "só pra ela", "nesta marca" | `cliente:<slug>` |
| "para todos", "em todas as peças", "de qualquer cliente", "guarda para todos" | `execucao` |
| nada disso (ambíguo) | **pergunte**: "Vale só para <cliente> ou para todos os clientes?" |

- "Sempre/nunca" fala de **frequência** (`--sempre`), não de escopo: "sempre deixa 90px" não diz se vale para todos os clientes.
- Sem cliente na pauta → pergunte também (não há `cliente:<slug>` possível sem cliente).
- Só desta pauta, nem do cliente nem geral → Decisões de design do handoff, não a memória.
- Toda gravação leva `--escopo-fala` com as palavras dele que definiram o escopo; sem isso o comando recusa. Registrado no item (`escopoFala`) para auditoria.
- Mudou de ideia sobre o escopo → `registrar --substitui <id>`; nada é apagado.

## 2. Ciclo de uma correção

1. **Correção** (o hook lembra, e deixa a correção como *pendente de acerto*): já existe na memória → `reforcar <id>`; novo → definir escopo → `registrar`.
2. **Aplicar** o ajuste (lote, `ps-plan`) e conferir por números (`expect`).
3. **Ajuste visual** (cor, respiro, peso, composição — algo que número não prova): checkpoint de **correção** via `ps-art-director` (`.claude/policies/visao.md`), uma captura, com a correção dele nas palavras dele como critério. Só então pedir aprovação.
4. **Aprovou** (o hook reconhece "ficou bom", "é isso", "aprovado", "ok" após correção…): levantar o que foi aplicado **de fato** — valores do lote/`expect`, camadas, cores, tamanhos, veredito do checkpoint — e gravar:
   `node scripts/memoria.mjs acerto --escopo … --escopo-fala "…" --antes "<o que estava errado / correção dele>" --depois "<o que foi aplicado e aprovado, com valores>" --fala "<palavras de aprovação>" --termos "…" --pauta <slug> --sessao <ID> [--ref <id da regra>]`
   O acerto entra na busca ao lado da regra; da próxima vez o harness sabe **como era o certo**.
5. **Recusou o ajuste** (nova correção sobre o mesmo ponto): registrar o que **não** funcionou (vai no `--antes` do acerto que fechar o ciclo) e `reforcar` a regra se ela já existia. Não repetir a mesma tentativa.

## 3. Aprovação sem correção

- Elogio ou aprovação de uma escolha **específica** ("gostei desse título", "assim mesmo") → vale aprender: definir escopo (perguntar se ambíguo) e gravar `preferencia` ou `acerto` com a fala literal.
- "Ok, seguir" genérico, sem escolha identificável → nada a gravar; só o handoff.
- Aprovação final da peça: as decisões que a designer aprovou e que **divergem** do dossiê/memória vão para as Decisões de design do handoff; viram memória só com escopo definido por ela.

## 4. Fidelidade

- Texto do acerto = o que foi feito e aprovado, em números. Não reinterprete nem generalize além do que ela aprovou: "aprovou 24px abaixo do título" não vira "sempre 24px".
- Acerto e regra conflitam → vale o mais recente aprovado por ela; confirme com ela se não ficou claro (`registrar --substitui`).
