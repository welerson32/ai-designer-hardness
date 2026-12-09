#!/usr/bin/env node
// Lint de padrão: confere a peça por NÚMEROS (lotes aplicados + estado.json + identidade + padrão do cliente),
// sem Photoshop e sem imagem. Roda antes do checkpoint de visão: erro aqui se corrige antes de gastar captura.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './memoria.mjs';
import { obter } from './pecas.mjs';
import { paths as pautaPaths } from './pauta.mjs';
import { extrair, comparar, carregarPadrao } from './padrao.mjs';

const lerJson = (f) => {
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; }
};
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function luminancia(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
  if (!m) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a, b) {
  const la = luminancia(a);
  const lb = luminancia(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

export function dentro(b, rect) {
  return b.left >= rect[0] && b.top >= rect[1] && b.right <= rect[2] && b.bottom <= rect[3];
}

const sobrepoe = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export function tipoDaFolha(peca, folha) {
  if (peca.tipo === 'story') return 'story';
  if (peca.modelo !== 'carrossel') return 'unico';
  const nomes = peca.pranchetas.map((p) => p.nome);
  const i = nomes.indexOf(folha);
  return i === 0 ? 'carrossel:capa' : i === nomes.length - 1 ? 'carrossel:fecho' : 'carrossel:miolo';
}

export function lintarFolha({ ficha, folha, identidade, estadoCamadas, padraoComparacao }) {
  const itens = [];
  const add = (nivel, regra, mensagem) => itens.push({ nivel, regra, folha: folha.nome, mensagem });

  // 1. fontes da identidade
  const familias = Object.values(identidade?.fontes ?? {}).map(norm).filter(Boolean);
  if (!familias.length) add('info', 'fonte', 'identidade sem fontes cadastradas: não deu para conferir');
  else for (const t of ficha.textos) {
    if (t.fonte && !familias.some((f) => norm(t.fonte).startsWith(f))) add('erro', 'fonte', `"${t.papel}" usa ${t.fonte}, fora da identidade (${Object.values(identidade.fontes).join(', ')})`);
  }

  // 2. contraste texto × fundo (gradiente/preenchimento do lote)
  const fundos = [...new Set(ficha.fundo.flatMap((f) => f.match(/#[0-9A-F]{6}/g) ?? []))];
  if (!fundos.length) add('info', 'contraste', 'sem cor de fundo nos lotes (foto ou fundo de outro lote): contraste não calculado');
  else for (const t of ficha.textos) {
    const rs = fundos.map((f) => contraste(t.cor, f)).filter((x) => x !== null);
    if (!rs.length) continue;
    const pior = Math.min(...rs);
    const grande = Number(t.tam) >= 24;
    const minimo = grande ? 3 : 4.5;
    if (pior < minimo) add(pior < 3 ? 'erro' : 'aviso', 'contraste', `"${t.papel}" ${t.cor} ${t.tam}px: contraste ${pior}:1 contra o fundo (mínimo ${minimo}:1)`);
  }

  // 3. área de conteúdo e sobreposição (bounds do estado.json; null = incerto, não verificável)
  const rect = folha.conteudo ? folha.conteudo.split(',').map(Number) : null;
  const comBounds = (estadoCamadas ?? []).filter((l) => l.bounds);
  const semBounds = (estadoCamadas ?? []).filter((l) => l.kind === 'text' && !l.bounds).length;
  if (rect) for (const l of comBounds) {
    if (!dentro(l.bounds, rect)) add('erro', 'area', `"${l.name}" sai da área de conteúdo (${l.bounds.left},${l.bounds.top},${l.bounds.right},${l.bounds.bottom} fora de ${rect.join(',')})`);
  }
  const textos = comBounds.filter((l) => l.kind === 'text');
  for (let i = 0; i < textos.length; i++) for (let j = i + 1; j < textos.length; j++) {
    if (sobrepoe(textos[i].bounds, textos[j].bounds)) add('aviso', 'sobreposicao', `"${textos[i].name}" e "${textos[j].name}" se sobrepõem`);
  }
  if (semBounds) add('info', 'area', `${semBounds} texto(s) sem posição conferida no estado: área/sobreposição não verificadas para eles`);

  // 4. padrão do cliente
  if (padraoComparacao?.padrao === 'inexistente') add('info', 'padrao', 'cliente sem padrão para este tipo de folha ainda');
  else for (const d of padraoComparacao?.divergencias ?? []) add('aviso', 'padrao', `${d} [${padraoComparacao.padrao}]`);
  return itens;
}

export function lintar({ slug, peca, folha, tipo, root = ROOT }) {
  const { pauta, peca: p } = obter({ slug, peca, root });
  const dir = join(pautaPaths(root).pautas, slug);
  const identidade = pauta.cliente ? lerJson(join(root, 'workspace', 'clientes', pauta.cliente, 'identidade.json')) : null;
  const estadoPeca = lerJson(join(dir, 'estado.json'))?.pecas?.[peca];
  const folhas = folha ? p.pranchetas.filter((x) => x.nome === folha) : p.pranchetas;
  if (!folhas.length) throw new Error(`folha inexistente em ${peca}: ${folha}`);
  const idPrancheta = new Map((estadoPeca?.pranchetas ?? []).map((x) => [x.nome, x.id]));
  const temPadrao = Object.keys(carregarPadrao(root, pauta.cliente ?? '').tipos).length > 0;

  const itens = [];
  for (const f of folhas) {
    let ficha;
    try {
      ficha = extrair({ slug, peca, folha: f.nome, root });
    } catch (e) {
      itens.push({ nivel: 'erro', regra: 'lotes', folha: f.nome, mensagem: e.message });
      continue;
    }
    const tp = tipo ?? tipoDaFolha(p, f.nome);
    const camadas = (estadoPeca?.layers ?? []).filter((l) => l.parentId === idPrancheta.get(f.nome));
    const cmp = temPadrao ? comparar({ slug, peca, folha: f.nome, tipo: tp, root }) : { padrao: 'inexistente', divergencias: [] };
    itens.push(...lintarFolha({ ficha, folha: f, identidade, estadoCamadas: camadas, padraoComparacao: cmp }));
  }
  const conta = (n) => itens.filter((i) => i.nivel === n).length;
  const erros = conta('erro');
  return { peca, folhas: folhas.map((x) => x.nome), veredito: erros ? 'corrigir' : conta('aviso') ? 'conferir' : 'ok', erros, avisos: conta('aviso'), itens };
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

const USAGE = `uso: node scripts/lint.mjs <slug> <peca> [--folha folha-02] [--tipo <chave do padrão>]
confere por números: fontes da identidade, contraste, área de conteúdo, sobreposição e divergência do padrão do cliente.
veredito: ok | conferir (só avisos) | corrigir (há erro: corrija ANTES do checkpoint de visão).`;

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    const a = parseArgs(process.argv.slice(2));
    if (!a._[0] || !a._[1]) throw new Error(USAGE);
    process.stdout.write(JSON.stringify(lintar({ slug: a._[0], peca: a._[1], folha: a.folha, tipo: a.tipo }), null, 2) + '\n');
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(1);
  }
}
