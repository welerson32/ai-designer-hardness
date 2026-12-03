# Pauta — {{nome}}
Cliente: {{cliente}}
Criada: {{data}}
Saída: {{saida}}

## Objetivo
(o que a pauta precisa entregar: canal, campanha, prazo)

## Briefing
Peças: lista oficial em `pauta.json` (`node scripts/pecas.mjs listar <slug>`; o hook mostra o andamento). Regras: `.claude/policies/pecas.md` — 1 PSD por peça, 1 prancheta por página. Story só se a designer pedir, depois do post aprovado (não perguntar antes).

- Características esperadas: (tom, elementos obrigatórios, restrições)

### Posts
- post-01: (único | carrossel N folhas)
- Story: só quando a designer decidir (anotar aqui o cenário e o CTA que ela passar)

### Textos (literais, como vieram na pauta)
#### post-01
- Folha 1: ...

## Decisões de design (fixas)
- Identidade: dossiê do cliente (`workspace/clientes/{{cliente}}/dossie.md`) — anotar aqui só o que esta pauta muda ou especifica
- Formato / grid / margens: (ver `templates/formatos.json`)
- Adaptação feed → story: método do designer (`workspace/metodo.md` / Aprendizados do dossiê)

## Concluído
- (nada ainda)

## Próxima etapa
(peça + objetivo + critério de aceite)

## Pendências / perguntas ao usuário
- (nenhuma)
