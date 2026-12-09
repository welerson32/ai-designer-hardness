#!/usr/bin/env node
// Plano de captura por folha (carrossel / story multi-tela) para o ps-art-director.
// Problema: com o carrossel inteiro na janela o Photoshop dá zoom-out (~15%) e a captura fica ilegível.
// Solução: uma captura da TELA por folha, com o zoom ajustado àquela prancheta. Sem cópia nem exportação (custo).
// Este script só calcula: ids das pranchetas (estado.json), zoom mínimo legível e a ordem das folhas.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { obter } from './pecas.mjs';
import { paths } from './pauta.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MAX_FOLHAS = 5; // cada captura fica no contexto do agente: acima disso, dividir em chamadas
export const TEXTO_LEGIVEL_PX = 9; // altura mínima, em pixels de tela, para o agente conseguir ler

export function zoomMinimo(menorTextoPx) {
  const t = Number(menorTextoPx);
  if (!(t > 0)) throw new Error('--texto-min deve ser > 0');
  return Math.min(100, Math.ceil((TEXTO_LEGIVEL_PX / t) * 100));
}

export function planoVista({ peca, estadoPeca, folhas, textoMin = 16 }) {
  const ids = new Map((estadoPeca?.pranchetas ?? []).map((p) => [p.nome, p.id]));
  const alvo = folhas?.length ? peca.pranchetas.filter((p) => folhas.includes(p.nome)) : peca.pranchetas;
  if (folhas?.length && alvo.length !== folhas.length) {
    throw new Error(`folha inexistente em ${peca.id}: ${folhas.filter((f) => !alvo.some((p) => p.nome === f)).join(', ')} (existem: ${peca.pranchetas.map((p) => p.nome).join(', ')})`);
  }
  if (!alvo.length) throw new Error('nenhuma folha para ver');
  const semId = alvo.filter((p) => !ids.has(p.nome)).map((p) => p.nome);
  if (semId.length) throw new Error(`sem ID de prancheta no estado.json para: ${semId.join(', ')} — use \`aplicar.mjs --camadas tipo=grupo\` / \`--receita active-layers\` e registre no estado`);
  if (alvo.length > MAX_FOLHAS) throw new Error(`no máximo ${MAX_FOLHAS} folhas por chamada do agente: divida com --folhas (ex.: ${alvo.slice(0, MAX_FOLHAS).map((p) => p.nome).join(',')})`);
  return {
    peca: peca.id,
    zoomMinimoPct: zoomMinimo(textoMin),
    folhas: alvo.map((p) => ({ nome: p.nome, prancheta: ids.get(p.nome), frame: p.frame, conteudo: p.conteudo })),
  };
}

export function gerar({ slug, peca, folhas, textoMin, root = ROOT }) {
  const { peca: p } = obter({ slug, peca, root });
  const arq = join(paths(root).pautas, slug, 'estado.json');
  const estado = existsSync(arq) ? JSON.parse(readFileSync(arq, 'utf8')) : {};
  return planoVista({ peca: p, estadoPeca: estado.pecas?.[peca], folhas, textoMin });
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

const USAGE = `uso: node scripts/vista.mjs <slug> <peca> [--folhas folha-01,folha-02] [--texto-min 16]
devolve as folhas (id da prancheta, frame) e o zoom mínimo (%) para o menor texto (px) ficar legível na captura. Máx. ${MAX_FOLHAS} folhas.`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const a = parseArgs(process.argv.slice(2));
    if (!a._[0] || !a._[1]) throw new Error(USAGE);
    const folhas = a.folhas ? String(a.folhas).split(',').map((s) => s.trim()).filter(Boolean) : undefined;
    process.stdout.write(JSON.stringify(gerar({ slug: a._[0], peca: a._[1], folhas, textoMin: a['texto-min'] ?? 16 })) + '\n');
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
  }
}
