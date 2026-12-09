#!/usr/bin/env node
// "Refrescar": antes de atuar, relê a memória do designer e o padrão dos posts já feitos do cliente.
// Grava um marcador por sessão que o hook refrescar-guard exige antes de aplicar qualquer lote.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, nucleo, buscar, linha } from './memoria.mjs';

export const TTL_MIN = 45;
const MAX_PAUTAS = 3;
const MAX_FICHA = 2200;

const nomeSessao = (s) => String(s).replace(/[^\w-]/g, '_');
export const arquivoRefresco = (root, sessao) => join(root, 'workspace', 'memoria', 'refrescos', `${nomeSessao(sessao)}.json`);

const lerJson = (f) => {
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; }
};

export function refrescoValido(root, sessao, agora = Date.now()) {
  const m = sessao ? lerJson(arquivoRefresco(root, sessao)) : null;
  return Boolean(m && agora - Date.parse(m.em) <= TTL_MIN * 60 * 1000);
}

export function clienteDaSessao(root, sessao) {
  const ws = join(root, 'workspace');
  const slug = lerJson(join(ws, 'sessoes.json'))?.[sessao];
  if (!slug) return { slug: '', cliente: '' };
  return { slug, cliente: lerJson(join(ws, 'pautas', slug, 'pauta.json'))?.cliente ?? '' };
}

const hex = (c) => (c && typeof c === 'object' && 'red' in c
  ? '#' + [c.red, c.green, c.blue].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
  : '');

// Lê os lotes aplicados de uma pauta e resume COMO a arte foi feita (fontes, tamanhos, cores, fundo).
export function resumirLotes(etapasDir) {
  if (!existsSync(etapasDir)) return null;
  const textos = new Map();
  const fundo = [];
  const outros = new Map();
  let centralizou = false;
  const arquivos = readdirSync(etapasDir).filter((f) => f.endsWith('.json')).sort();
  for (const f of arquivos) {
    if (/erro|ruim|exportar|teste/i.test(f)) continue;
    if (/central/i.test(f)) centralizou = true;
    const lote = lerJson(join(etapasDir, f));
    for (const s of lote?.steps ?? []) {
      const a = s.args ?? {};
      if (s.tool === 'create_single_line_text_layer' || s.tool === 'create_multi_line_text_layer') {
        textos.set(a.layer_name ?? a.text, { nome: a.layer_name, texto: a.text, fonte: a.postscript_font_name, tam: a.font_size, cor: hex(a.text_color), pos: a.position });
      } else if (s.tool === 'create_gradient_layer_style') {
        fundo.push(`degradê ${a.type ?? ''} ${a.angle ?? ''}°: ${(a.color_stops ?? []).map((c) => `${hex(c.color)}@${c.location}%`).join(' → ')}`);
      } else if (s.tool === 'fill_selection') {
        fundo.push(`preenchimento ${hex(a.color)} opacidade ${a.opacity ?? 100}%`);
      } else if (s.tool === 'apply_gaussian_blur') {
        fundo.push(`desfoque ${a.radius}px`);
      } else if (s.tool && !/^(select_|clear_selection|set_active|get_|save_|create_document|delete_layer|rename)/.test(s.tool)) {
        outros.set(s.tool, (outros.get(s.tool) ?? 0) + 1);
      }
    }
  }
  if (!textos.size && !fundo.length && !outros.size) return null;
  return { textos: [...textos.values()], fundo, outros: [...outros], centralizou };
}

function decisoesDoHandoff(md) {
  const m = String(md ?? '').match(/^##\s*Decis[õo]es de design[^\n]*\n([\s\S]*?)(?=^##\s|$(?![\s\S]))/m);
  if (!m) return [];
  return m[1].split('\n').map((l) => l.trim()).filter((l) => l.startsWith('-') && !/dossiê do cliente|\(ver |método do designer/i.test(l));
}

function fichaDaPauta(meta, dir, atual) {
  const feitas = (meta.pecas ?? []).filter((p) => p.status === 'aprovada' || p.status === 'exportada');
  if (!feitas.length) return null;
  const r = resumirLotes(join(dir, 'etapas'));
  const decisoes = decisoesDoHandoff(readFileSync(join(dir, 'handoff.md'), 'utf8').toString());
  const linhas = [`### ${meta.nome} (${meta.slug})${atual ? ' — ESTA pauta' : ''}`, `Peças prontas: ${feitas.map((p) => `${p.id} (${p.modelo ?? p.tipo}, ${p.W}x${p.H}, ${p.status})`).join('; ')}`];
  if (r?.fundo.length) linhas.push(`Fundo: ${r.fundo.join(' | ')}`);
  for (const t of r?.textos ?? []) {
    linhas.push(`Texto "${t.nome ?? ''}": ${t.fonte ?? '?'} ${t.tam ?? '?'}px ${t.cor}${t.pos ? ` @(${t.pos.x},${t.pos.y})` : ''} — "${String(t.texto ?? '').slice(0, 50)}"`);
  }
  if (r?.outros.length) linhas.push(`Outros recursos: ${r.outros.map(([n, c]) => `${n}×${c}`).join(', ')}`);
  if (r?.centralizou) linhas.push('Obs.: houve lote de centralização depois — as posições acima são as iniciais; o texto acabou centralizado.');
  if (decisoes.length) linhas.push('Decisões registradas no handoff:', ...decisoes);
  const txt = linhas.join('\n');
  return txt.length > MAX_FICHA ? txt.slice(0, MAX_FICHA) + '\n[...ficha cortada]' : txt;
}

export function fichaPostsAnteriores({ root = ROOT, cliente, pautaAtual = '' }) {
  const pdir = join(root, 'workspace', 'pautas');
  if (!cliente || !existsSync(pdir)) return { fichas: [], total: 0 };
  const metas = readdirSync(pdir)
    .map((slug) => ({ slug, dir: join(pdir, slug), meta: lerJson(join(pdir, slug, 'pauta.json')) }))
    .filter((p) => p.meta && p.meta.cliente === cliente)
    .sort((a, b) => String(b.meta.criadaEm).localeCompare(String(a.meta.criadaEm)));
  const fichas = [];
  for (const p of metas) {
    if (!existsSync(join(p.dir, 'handoff.md'))) continue;
    const f = fichaDaPauta({ ...p.meta, slug: p.slug }, p.dir, p.slug === pautaAtual);
    if (f) fichas.push(f);
    if (fichas.length >= MAX_PAUTAS) break;
  }
  return { fichas, total: metas.length };
}

export async function refrescar({ root = ROOT, sessao = '', cliente = '', consulta = '', embed } = {}) {
  const sess = sessao ? clienteDaSessao(root, sessao) : { slug: '', cliente: '' };
  const cli = cliente || sess.cliente;
  const nuc = nucleo({ cliente: cli, root });
  const rel = consulta
    ? await buscar({ consulta, cliente: cli, k: 10, excluirNucleo: true, root, embed })
    : { modo: 'vazio', itens: [] };
  const { fichas } = fichaPostsAnteriores({ root, cliente: cli, pautaAtual: sess.slug });

  const out = [`# Refresco da memória${cli ? ` — cliente ${cli}` : ' — sem cliente'}${consulta ? ` — ${consulta}` : ''}`];
  out.push('## 1. Regras fixas (núcleo)', nuc.map(linha).join('\n') || '(nenhuma ainda)');
  out.push('## 2. Aprendizados e acertos relacionados', rel.itens.map(linha).join('\n') || (consulta ? '(nada parecido registrado)' : '(sem consulta — passe --consulta "<peça + etapa + elementos>")'));
  out.push('## 3. Posts já feitos deste cliente — padrão', fichas.join('\n\n') || (cli
    ? '(nenhum post aprovado/exportado deste cliente ainda) → o padrão vem do dossiê e das referências; faltou, PERGUNTE ao designer, não invente.'
    : '(pauta sem cliente: sem histórico para consultar)'));
  out.push([
    '## Como usar (obrigatório antes de planejar)',
    '1. Entenda o padrão: fontes e hierarquia de tamanhos, cores, tratamento de fundo, margens, posição do logo/CTA, formato de exportação.',
    '2. Siga esse padrão nesta etapa. Divergir só com motivo claro, avisando o designer em uma linha.',
    '3. Conflito: o que o designer ensinou (seções 1-2, palavras dele) vale mais que a ficha (3), e a ficha mostra como ficou o que ele aprovou. Nunca contrarie o texto registrado.',
    '4. Sem histórico para esta etapa → pergunte como ele faz. Aprendeu algo novo → `memoria.mjs registrar` na hora.',
  ].join('\n'));

  if (sessao) {
    const f = arquivoRefresco(root, sessao);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify({ em: new Date().toISOString(), cliente: cli, consulta, pauta: sess.slug }));
  }
  return out.join('\n\n');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const a = {};
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) a[v[i].slice(2)] = v[i + 1]?.startsWith('--') || v[i + 1] === undefined ? true : v[++i];
  if (typeof a.sessao !== 'string') {
    process.stderr.write('uso: node scripts/refrescar.mjs --sessao <ID da sessão> --consulta "<peça + etapa + elementos>" [--cliente <slug>]\n');
    process.exit(1);
  }
  try {
    process.stdout.write((await refrescar({ sessao: a.sessao, cliente: a.cliente ?? '', consulta: typeof a.consulta === 'string' ? a.consulta : '' })) + '\n');
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(1);
  }
}
