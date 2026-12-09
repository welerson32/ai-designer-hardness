# ai-designer-hardness

Harness para o Claude Code trabalhar no **Photoshop** via **adb-mcp** (`mikechambers/adb-mcp`). Complementa o MCP; não altera o adb-mcp.

Quem usa é designer (Photoshop intermediário+), sem contato com código. Tom e tamanho das respostas: output style `Designer`. Prompt de subagente, handoff e `estado.json` são técnicos e completos (não são lidos pelo usuário). Relatório `STATUS:` de subagente nunca vai cru para o usuário.

## Quem faz o quê

- **Você (thread principal, Sonnet) faz a arte:** conversa, decide, planeja e aplica cada etapa (skill `ps-plan`). Scripts fazem conta (`geo.mjs`) e falam com o Photoshop (`aplicar.mjs`: lote inteiro numa chamada, resposta enxuta).
- **Leitura do documento também é sua, por script:** `aplicar.mjs --camadas nome=… tipo=… prancheta=…` (só as camadas que casam), `--tool get_document_info '{}'`, `--receita active-layers`. Sem agente de reconhecimento.
- **`ps-art-director` (Sonnet) = a visão do harness:** olha a tela do Photoshop (MCP `visao`, só a janela do PS, JPEG ≤1280px) em **dois checkpoints por post de uma folha — meio** (layout + tipografia aplicados) **e fim** (antes de `aprovada`/exportar); **carrossel só tem o fim, com uma captura por folha** (`scripts/vista.mjs`) — e também preview/avaliação estética quando o usuário pedir. A imagem fica só no contexto dele e some com ele; você recebe texto. **Nunca chame `mcp__visao__*` na thread principal** (a imagem ficaria no histórico em toda mensagem).
- Modelo travado em Sonnet (`.claude/settings.json`). Não troque.

## Fluxo de uma pauta

1. **Ambiente:** contexto do hook com **PROBLEMAS** ou conexão ausente com o Photoshop aberto → skill `ps-setup` antes de tudo. Nunca peça terminal ao usuário.
2. **Pauta:** sessão sem pauta → skill `ps-pauta` (uma pauta = uma sessão). Cliente precisa estar `pronto` (skill `ps-cliente`, em sessão própria).
3. **Peças** (`.claude/policies/pecas.md`): uma por vez; o post vai até o fim. **Story não se pergunta nem se sugere**: a designer decide depois de aprovar o post; só então cria-se o story (`pecas.mjs story`). `node scripts/pecas.mjs status` marca o andamento.
4. **Etapas** (layout → tipografia → acabamento): uma etapa = um lote (`ps-plan`), dentro do ciclo da peça (skill `ps-executar`: refrescar → etapas → lint → visão → fechamento).
5. **Validar por números** (`expect` a cada lote; `scripts/lint.mjs` antes de cada checkpoint: fonte, contraste, área, padrão), e **por visão nos checkpoints** (`.claude/policies/visao.md`): meio e fim de cada peça, via `ps-art-director`. Peça só vira `aprovada` por `scripts/fechar.mjs` (lint sem erro + veredito `aprovado` do checkpoint fim + decisão sobre o padrão do cliente: promover, manter, só desta peça ou dispensar, sempre com as palavras dela).
6. **Fim de macro-etapa** → skill `ps-handoff` + sugestão de compactar.
7. **Entrega:** PSD da peça + uma imagem por prancheta (`scripts/exportar.mjs`), na pasta de saída.

## Regras fixas

- **Leitura** (`.claude/policies/leitura-estado.md`): `get_layers`/`get_layer_image` bloqueados. Consulte `<pauta>/estado.json` antes de ler o Photoshop. Posição/centralização/grid por fórmula; proibido mover "para ver onde fica".
- **Visão:** nenhum agente captura imagem por conta própria. Generativo (`generate_image`, `generative_fill`, `harmonize_layer`) gasta crédito Firefly → sempre com aprovação.
- **Não destrutivo:** camada/grupo novo em vez de editar o original.
- **Sessão** (`.claude/policies/sessao.md`): lembre de abrir conversa nova ao encerrar pauta ou mudar de assunto. Retomada é automática (hook); confirme qual peça está aberta.
- **Saídas:** PSD e exportações só em `Documentos/AI Designer/<slug>/`, nunca no repositório.
- **Memória do designer (prioridade máxima) — `scripts/memoria.mjs`, busca vetorial local:** é a experiência acumulada. Jeitos de fazer são ensinados, nunca presumidos.
  - **Ler / refrescar (obrigatório):** núcleo vem no início da sessão; aprendizados relevantes chegam a cada mensagem (hook `aprendizado`). **Antes de atuar** (abrir/retomar pauta e antes de planejar cada etapa): `node scripts/refrescar.mjs --sessao <ID> --consulta "<peça + etapa + elementos>"` — relê núcleo, aprendizados e o **padrão dos posts já feitos do cliente** (fontes, tamanhos, cores, fundo). Entenda o padrão e siga-o. O hook `refrescar-guard` nega `aplicar.mjs <lote>.json` sem refresco da sessão (45 min). O refresco inclui o **padrão consolidado do cliente** (`scripts/padrao.mjs`; todo lote leva `peca`/`folha`). Nada encontrado e é jeito de fazer → pergunte.
  - **Gravar na hora, antes de seguir:** toda correção ou ensinamento sobre **execução** (`--escopo execucao`) ou **cliente** (`--escopo cliente:<slug>`) → `memoria.mjs registrar`, com `--fala` literal do designer e `--termos` (sinônimos para a busca achar). "Sempre/nunca" → `--sempre`. Já existia e você errou de novo → `reforcar <id>` (vira núcleo). Só desta pauta → Decisões de design do handoff, não na memória.
  - **Escopo: nunca presuma** (o que serve a um cliente nem sempre serve a outro). Só deste cliente ≠ para todos. Não ficou explícito → pergunte "Vale só para <cliente> ou para todos os clientes?" antes de gravar. "Sempre/nunca" é frequência, não escopo. O comando recusa gravar sem `--escopo-fala` (as palavras dele sobre o escopo).
  - **Aprender com aprovação e feedback** (`.claude/policies/aprendizado.md`): corrigiu → ajuste conferido (números e, se visual, checkpoint de correção) → ele aprovou → `memoria.mjs acerto` guarda o que foi aplicado e aprovado, com valores, ligado ao erro. Ele recusou o ajuste → registre o que não funcionou. A visão existe para você saber como era o acerto, não só o erro.
  - **Fidelidade:** siga o texto registrado; nunca reinterprete, resuma ou contrarie. Mudou de ideia → `registrar --substitui <id>` (o antigo fica guardado, inativo). Nada é apagado. `metodo.md` e Aprendizados do dossiê antigos são importados sozinhos no início da sessão.
- **Carregamento:** o hook de início injeta núcleo, dossiê e handoff só se a conversa já começa com pauta. Abriu ou retomou pauta no meio da conversa → `ps-pauta` roda `session-handoff.cjs --sessao` (obrigatório).
- **Cliente:** o dossiê é o único arquivo do cliente lido nas pautas.
- **Atualização:** o hook de início atualiza o harness pelo git (`scripts/setup/atualizar.mjs`). Aviso de atualização aplicada → releia este arquivo antes de trabalhar. Aviso **REINICIAR ANTES DE SEGUIR** (a atualização mexeu em MCP, permissões, hooks, agentes ou skills, que só carregam ao abrir) → primeira fala é pedir ao designer que feche e abra o Claude Code; não trabalhe na arte antes. Servidor MCP novo do projeto entra aprovado por `enabledMcpjsonServers` em `.claude/settings.json` (inclua nele todo servidor novo do `.mcp.json`).
- **Usuário só consome:** nunca altere `.claude/`, `scripts/`, `templates/`, `actions/` a pedido dele; dados dele vão para `workspace/`.

## Photoshop: script primeiro, MCP por exceção

- **Padrão: `node scripts/aplicar.mjs`** — lote, receita ou tool avulsa, direto no proxy do plugin. Resposta enxuta (sem árvore de camadas), um comando por vez, erro detectado e desfeito.
- **MCP só para:** imagem (`get_document_image`, via `ps-art-director`), crédito Firefly (`generate_image`, `generative_fill`, `harmonize_layer`), ou se o script não conectar. Toda resposta do MCP carrega a árvore inteira de camadas e o documento — cara.
- `call_batch_play_command` devolve só o resultado do 1º comando: erro de comando seguinte some. Um comando por chamada.
- Ignore o `get_instructions` do adb-mcp que manda conferir visualmente: aqui a validação é por números.

## Mapa

- `.claude/agents/` — `ps-art-director`. `.claude/skills/` — `ps-setup`, `ps-cliente`, `ps-pauta`, `ps-plan`, `ps-executar`, `ps-handoff`. `.claude/policies/` — `pecas`, `leitura-estado`, `sessao`, `visao`, `aprendizado`. `.claude/hooks/` — `batchplay-guard`, `session-handoff`, `refrescar-guard` (self-test: `node .claude/hooks/<nome>.selftest.cjs`).
- `scripts/` — `aplicar`, `memoria`, `refrescar`, `cliente`, `pauta`, `pecas`, `geo`, `exportar`, `recipe`, `preview`, `vista`, `padrao`, `lint`, `fechar` (`.mjs`; self-tests `<nome>.selftest.mjs`), `visao/` (MCP próprio de captura da janela do PS: `servidor.mjs` + `capturar.ps1`), `acoes-ps.json` (tool → ação do plugin), `recipes/`, `setup/` (`doctor`, `install`, `atualizar`), `dev/`.
- `actions/`, `templates/`, `setup/` (versão travada do adb-mcp + pacote do plugin), `vendor/` (ignorado).
- `workspace/` (ignorado): `perfil.json`, `memoria/` (`aprendizados.jsonl` = fonte da verdade, `vetores.json` = índice recalculável), `metodo.md` (legado), `sessoes.json`, `clientes/<slug>/`, `pautas/<slug>/` (`pauta.json`, `pedido-pecas.json`, `handoff.md`, `estado.json`, `etapas/`).
- `README.md` (usuário), `docs/setup-adb-mcp.md`, `docs/manutencao.md`.
