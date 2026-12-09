#!/usr/bin/env node
// Fechamento da peça = o único caminho para "aprovada". Junta: lint (números), visão (checkpoint fim) e a decisão
// sobre o padrão do cliente. É aqui que o aprendizado fecha o ciclo: peça aprovada ou vira padrão, ou fica registrado
// que não vira (com as palavras da designer). Nada é presumido.
import { fileURLToPath } from 'node:url';
import { ROOT } from './memoria.mjs';
import { obter, status, registrarFechamento } from './pecas.mjs';
import { lintar, tipoDaFolha } from './lint.mjs';
import { carregarPadrao, comparar } from './padrao.mjs';

export const PADRAO_OPCOES = ['promovido', 'mantido', 'so-desta-peca', 'dispensado'];
export const VISAO_OPCOES = ['aprovado', 'dispensada'];

const vazio = (v) => !String(v ?? '').trim();

export function fechar({ slug, peca, visao, padrao, fala, lintDispensado, root = ROOT }) {
  if (!VISAO_OPCOES.includes(visao)) throw new Error(`--visao deve ser ${VISAO_OPCOES.join('|')} ("aprovado" = veredito do checkpoint fim do ps-art-director; "dispensada" = a designer abriu mão, com --fala)`);
  if (!PADRAO_OPCOES.includes(padrao)) throw new Error(`--padrao deve ser ${PADRAO_OPCOES.join('|')}`);
  if ((visao === 'dispensada' || padrao === 'so-desta-peca' || padrao === 'dispensado') && vazio(fala)) {
    throw new Error('--fala obrigatório: as palavras da designer que dispensaram a visão ou que disseram que isto não vira padrão (nunca presuma)');
  }
  const { pauta, peca: p } = obter({ slug, peca, root });
  if (p.status === 'pendente') throw new Error(`${peca} ainda não começou (status pendente)`);
  if (!pauta.cliente) throw new Error('pauta sem cliente: o padrão é por cliente (cadastre o cliente antes de fechar)');

  // 1. lint por números
  let lint = { veredito: 'dispensado', avisos: 0, erros: 0 };
  if (!vazio(lintDispensado)) lint = { veredito: 'dispensado', motivo: String(lintDispensado).trim(), avisos: 0, erros: 0 };
  else {
    const r = lintar({ slug, peca, root });
    if (r.veredito === 'corrigir') {
      const erros = r.itens.filter((i) => i.nivel === 'erro').map((i) => `- [${i.folha}] ${i.regra}: ${i.mensagem}`);
      throw new Error(`lint com erro — corrija antes de fechar:\n${erros.join('\n')}`);
    }
    lint = { veredito: r.veredito, avisos: r.avisos, erros: 0 };
  }

  // 2. padrão do cliente: a decisão precisa bater com o que existe
  const pad = carregarPadrao(root, pauta.cliente);
  const tipos = [...new Set(p.pranchetas.map((f) => tipoDaFolha(p, f.nome)))];
  if (padrao === 'promovido') {
    const ok = Object.values(pad.tipos).some((t) => t.origem?.pauta === slug && t.origem?.peca === peca);
    if (!ok) throw new Error(`nenhum padrão foi promovido a partir de ${peca}: rode node scripts/padrao.mjs promover ${slug} ${peca} --tipo <chave> --fala … --escopo-fala … (só com o "sim" da designer)`);
  } else if (padrao === 'mantido') {
    const faltam = tipos.filter((t) => !pad.tipos[t]);
    if (faltam.length) throw new Error(`"mantido" exige padrão existente para: ${faltam.join(', ')} — cliente sem padrão desse tipo: pergunte se vale promover (promovido) ou registre dispensado com a fala dela`);
    const div = p.pranchetas.flatMap((f) => comparar({ slug, peca, folha: f.nome, tipo: tipoDaFolha(p, f.nome), root }).divergencias.map((d) => `[${f.nome}] ${d}`));
    if (div.length) throw new Error(`a peça diverge do padrão — pergunte se é novo padrão (promover) ou só desta peça (so-desta-peca):\n${div.map((d) => `- ${d}`).join('\n')}`);
  }

  const fechamento = {
    em: new Date().toISOString(), lint, visao, padrao,
    ...(vazio(fala) ? {} : { fala: String(fala).trim() }),
  };
  registrarFechamento({ slug, peca, fechamento, root });
  status({ slug, peca, valor: 'aprovada', root });
  return { peca, status: 'aprovada', fechamento };
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

const USAGE = `uso: node scripts/fechar.mjs <slug> <peca> --visao ${VISAO_OPCOES.join('|')} --padrao ${PADRAO_OPCOES.join('|')} [--fala "<palavras dela>"] [--lint-dispensado "<motivo>"]
aprova a peça (único caminho para "aprovada"): roda o lint (erro bloqueia), confere a decisão sobre o padrão do cliente e registra o fechamento.
  promovido      já rodou padrao.mjs promover a partir desta peça (com o sim dela)
  mantido        a peça segue o padrão existente (sem divergência)
  so-desta-peca  divergiu e ela disse que vale só aqui (--fala obrigatório)
  dispensado     ela não quer padrão agora (--fala obrigatório)`;

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    const a = parseArgs(process.argv.slice(2));
    if (!a._[0] || !a._[1]) throw new Error(USAGE);
    process.stdout.write(JSON.stringify(fechar({ slug: a._[0], peca: a._[1], visao: a.visao, padrao: a.padrao, fala: a.fala, lintDispensado: a['lint-dispensado'] }), null, 2) + '\n');
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(1);
  }
}
