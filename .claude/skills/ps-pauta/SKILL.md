---
name: ps-pauta
description: Abre, retoma ou encerra uma pauta de trabalho (uma demanda com vários posts) e amarra a sessão atual a ela. Use no início de toda sessão sem pauta, quando o usuário pedir algo novo, ou ao concluir uma pauta.
---

# Pautas

Uma pauta = uma demanda de design = um handoff = **uma sessão**. O ID da sessão vem no contexto injetado pelo hook (`ID desta sessão: ...`).

## Abrir nova

1. Pergunte, em linguagem de designer, o nome da pauta e o cliente (se houver).
2. `node scripts/pauta.mjs nova --nome "<nome>" [--cliente "<cliente>"] --sessao <ID desta sessão>`
3. `node .claude/hooks/session-handoff.cjs --sessao <ID desta sessão>` → carrega método do designer e dossiê do cliente (com Aprendizados) nesta conversa. Obrigatório: o carregamento automático só acontece no início da conversa, antes de a pauta existir.
   Em seguida **refresque a memória**: `node scripts/refrescar.mjs --sessao <ID desta sessão> --consulta "abertura da pauta <nome>"` — traz o padrão dos posts já feitos do cliente para você conhecer o jeito dele antes de montar qualquer coisa.
4. Veja `clienteStatus` na saída do passo 2: `inexistente` ou `em-cadastro` → explique que o cliente precisa ser cadastrado primeiro (skill `ps-cliente`, em conversa própria) e pergunte se quer fazer isso antes; `pronto` → siga.
5. Peça a pauta recebida e colete (regras em `.claude/policies/pecas.md`):
   - **quantos posts e de que tipo** — post único ou carrossel (quantas folhas) — e o formato;
   - **Story: não pergunte, não sugira, não mencione.** A designer decide sozinha, depois que o post estiver pronto e aprovado (palavras dela: "quando terminar o post e aprovar eu falo com ele se é para fazer ou não e como vai ser"). Ver `.claude/policies/pecas.md`;
   - **os textos**, página por página, e as características esperadas.
   Faltou algo essencial → pergunte antes de abrir o Photoshop.
   A produção de cada peça segue a skill `ps-executar`.
   **Fontes:** com o Photoshop aberto, `node scripts/aplicar.mjs --fontes nomes=<PostScript das fontes do identidade.json do cliente>`. Faltou alguma → avise o designer antes de montar ("A fonte Altone não está instalada neste computador; sem ela o Photoshop troca por outra sem avisar.") e espere ele instalar ou decidir.
6. Grave `<pauta>/pedido-pecas.json` (`{"posts":[{"tipo":"unico|carrossel","paginas":N,"formato":"instagram-feed-retrato"}]}` — sem `stories`) e rode `node scripts/pecas.mjs plano <slug> --pedido workspace/pautas/<slug>/pedido-pecas.json`.
7. Confirme com o designer em linguagem de design, curto: "São 6 posts: 2 carrosséis de 5 folhas e 4 únicos. Confere?" (sem falar de story)
8. Registre no **Briefing** do handoff: posts e textos **literais** por peça e página. Preencha **Objetivo** e **Decisões de design** já passadas (formato base em `templates/formatos.json`; identidade = dossiê do cliente, carregado no passo 3).
9. Diga onde vão ficar os arquivos: "Os PSDs e as imagens desta pauta vão para Documentos › AI Designer › <slug>."

## Retomar existente

1. `node scripts/pauta.mjs listar` → mostre as pautas abertas pelo nome (não pelo slug).
2. `node scripts/pauta.mjs vincular <slug> --sessao <ID desta sessão>`
3. `node .claude/hooks/session-handoff.cjs --sessao <ID desta sessão>` → carrega handoff, método do designer, dossiê do cliente (com Aprendizados) e estado. Obrigatório: sem isso, as correções que o designer já fez não chegam a esta conversa.
   Depois, **refresque**: `node scripts/refrescar.mjs --sessao <ID desta sessão> --consulta "retomada: <peça aberta + próxima etapa>"` (retomada num novo dia é onde o aprendizado se perdia).
4. Mesma checagem de **fontes** do cliente (passo 5 de "Abrir nova").
5. Siga da **Próxima etapa** do handoff.

## Uma sessão = uma pauta

- Pedido que pertence a **outra** pauta → não misture. Diga: "Isso é de outra pauta. Para não misturar as anotações, abra uma conversa nova (`/clear` ou uma nova janela) e me diga qual pauta é."
- Pauta nova pedida no meio de outra → registre a atual com `ps-handoff` e oriente abrir conversa nova.

## Encerrar

1. Atualize o `handoff.md` (concluído, entregáveis na pasta de saída).
2. `node scripts/pauta.mjs encerrar <slug>`
3. Lembre: "Pauta fechada. Para a próxima, abra uma conversa nova."

## Saída

- PSD e exportações sempre na pasta de saída da pauta (`node scripts/pauta.mjs saida <slug>` devolve o caminho). Use esse caminho em `save_document_as` / exportações.
- Nunca salve PSD ou exportação dentro do repositório.
