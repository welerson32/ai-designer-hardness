#!/usr/bin/env node
// Padrão do cliente: como as peças APROVADAS dele são feitas (fontes, tamanhos, cores, fundo), guardado e versionado.
// Fonte: lotes aplicados (campo "peca"/"folha") de peças aprovadas. Promover um padrão exige aprovação e palavras da designer.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, acerto } from './memoria.mjs';
import { obter } from './pecas.mjs';
import { paths as pautaPaths } from './pauta.mjs';

const lerJson = (f) => {
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; }
};
const hex = (c) => (c && typeof c === 'object' && 'red' in c
  ? '#' + [c.red, c.green, c.blue].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
  : '');
const TIPO_OK = /^[a-z0-9][a-z0-9:-]*$/;
export const TIPOS_SUGERIDOS = ['unico', 'carrossel:capa', 'carrossel:miolo', 'carrossel:fecho', 'story'];

export const arquivoPadrao = (root, cliente) => join(root, 'workspace', 'clientes', cliente, 'padrao.json');

export function carregarPadrao(root, cliente) {
  return lerJson(arquivoPadrao(root, cliente)) ?? { version: 1, cliente, tipos: {}, historico: [] };
}

// Resume COMO a arte foi feita, a partir dos lotes aplicados.
// filtro: { peca, pecasOk:Set, incluirLegado, folha:{frame:'l,t,r,b'} }
//   - lote com "peca": entra se bate com filtro.peca (ou está em filtro.pecasOk);
//   - lote sem "peca" (legado): entra só se filtro.incluirLegado;
//   - lote com "folha": entra só se bate com filtro.folha.nome (quando informado).
export function resumirLotes(etapasDir, filtro = {}) {
  if (!existsSync(etapasDir)) return null;
  const textos = new Map();
  const fundo = [];
  const outros = new Map();
  let centralizou = false;
  let usados = 0;
  const frame = filtro.folha?.frame ? filtro.folha.frame.split(',').map(Number) : null;
  for (const f of readdirSync(etapasDir).filter((x) => x.endsWith('.json')).sort()) {
    if (/erro|ruim|exportar|teste/i.test(f)) continue;
    const lote = lerJson(join(etapasDir, f));
    if (!lote) continue;
    if (lote.peca) {
      const ok = filtro.peca ? lote.peca === filtro.peca : filtro.pecasOk ? filtro.pecasOk.has(lote.peca) : true;
      if (!ok) continue;
    } else if (!filtro.incluirLegado && (filtro.peca || filtro.pecasOk)) continue;
    if (lote.folha && filtro.folha?.nome && lote.folha !== filtro.folha.nome) continue;
    usados++;
    if (/central/i.test(f)) centralizou = true;
    for (const s of lote.steps ?? []) {
      const a = s.args ?? {};
      if (s.tool === 'create_single_line_text_layer' || s.tool === 'create_multi_line_text_layer') {
        const p = a.position;
        if (frame && p && !(p.x >= frame[0] && p.x < frame[2] && p.y >= frame[1] && p.y < frame[3])) continue; // texto de outra folha
        const pos = p ? (frame ? { x: p.x - frame[0], y: p.y - frame[1] } : { x: p.x, y: p.y }) : undefined;
        textos.set(a.layer_name ?? a.text, { papel: a.layer_name, fonte: a.postscript_font_name, tam: a.font_size, cor: hex(a.text_color), pos, exemplo: String(a.text ?? '').slice(0, 40) });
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
  if (!usados || (!textos.size && !fundo.length && !outros.size)) return null;
  return { textos: [...textos.values()], fundo, outros: [...outros], centralizou, lotes: usados };
}

function pautaEPeca(root, slug, peca) {
  const { pauta, peca: p } = obter({ slug, peca, root });
  return { pauta, peca: p, dir: join(pautaPaths(root).pautas, slug) };
}

export function extrair({ slug, peca, folha, root = ROOT }) {
  const { pauta, peca: p, dir } = pautaEPeca(root, slug, peca);
  const pr = folha ? p.pranchetas.find((x) => x.nome === folha) : null;
  if (folha && !pr) throw new Error(`folha inexistente em ${peca}: ${folha} (existem: ${p.pranchetas.map((x) => x.nome).join(', ')})`);
  const unicoPost = (pauta.pecas ?? []).filter((x) => x.tipo === 'post').length === 1;
  const r = resumirLotes(join(dir, 'etapas'), { peca, incluirLegado: unicoPost && p.tipo === 'post', folha: pr ? { nome: pr.nome, frame: pr.frame } : undefined });
  if (!r) throw new Error(`nenhum lote aplicado com "peca": "${peca}"${folha ? ` / "folha": "${folha}"` : ''} em ${slug} — os lotes precisam carregar o campo peca (skill ps-plan)`);
  return { cliente: pauta.cliente ?? '', pauta: slug, peca, folha: folha ?? null, status: p.status, ...r };
}

export function resumoPadrao(t) {
  const linhas = [];
  if (t.fundo?.length) linhas.push(`fundo: ${t.fundo.join(' | ')}`);
  for (const x of t.textos ?? []) linhas.push(`texto "${x.papel ?? ''}": ${x.fonte ?? '?'} ${x.tam ?? '?'}px ${x.cor}${x.pos ? ` @(${x.pos.x},${x.pos.y}) rel. à folha` : ''}`);
  if (t.recursos?.length) linhas.push(`recursos: ${t.recursos.map(([n, c]) => `${n}×${c}`).join(', ')}`);
  return linhas;
}

export function linhasPadrao(padrao) {
  return Object.entries(padrao.tipos ?? {}).map(([chave, t]) =>
    [`#### ${chave} (v${t.versao}, de ${t.origem?.pauta}/${t.origem?.peca}${t.origem?.folha ? `/${t.origem.folha}` : ''}; aprovado: "${String(t.aprovacao?.fala ?? '').slice(0, 80)}")`, ...resumoPadrao(t)].join('\n'));
}

export async function promover({ slug, peca, folha, tipo, fala, escopoFala, root = ROOT, embed }) {
  if (!TIPO_OK.test(String(tipo ?? ''))) throw new Error(`--tipo inválido (sugestões: ${TIPOS_SUGERIDOS.join(', ')})`);
  if (!String(fala ?? '').trim()) throw new Error('--fala obrigatório: as palavras com que a designer aprovou');
  if (!String(escopoFala ?? '').trim()) throw new Error('--escopo-fala obrigatório: palavras da designer dizendo que isto vale como padrão deste cliente (nunca presuma; pergunte "Vale como padrão do <cliente>?")');
  const ficha = extrair({ slug, peca, folha, root });
  if (!['aprovada', 'exportada'].includes(ficha.status)) throw new Error(`a peça ${peca} está "${ficha.status}": só promove padrão de peça aprovada ou exportada`);
  if (!ficha.cliente) throw new Error('pauta sem cliente: padrão é por cliente');

  const padrao = carregarPadrao(root, ficha.cliente);
  const antigo = padrao.tipos[tipo];
  const agora = new Date().toISOString();
  if (antigo) padrao.historico.push({ chave: tipo, ...antigo, substituidoEm: agora });
  const novo = {
    versao: (antigo?.versao ?? 0) + 1, atualizadoEm: agora,
    origem: { pauta: slug, peca, ...(folha ? { folha } : {}) },
    aprovacao: { fala: String(fala).trim(), escopoFala: String(escopoFala).trim() },
    fundo: ficha.fundo, textos: ficha.textos, recursos: ficha.outros,
  };
  padrao.tipos[tipo] = novo;
  const f = arquivoPadrao(root, ficha.cliente);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(padrao, null, 2) + '\n');

  // o que a designer aprovou também entra na memória (busca), ligado ao cliente
  const mem = await acerto({
    escopo: `cliente:${ficha.cliente}`, escopoFala, fala, pauta: slug,
    antes: antigo ? `padrão ${tipo} v${antigo.versao}` : '',
    depois: `padrão ${tipo} v${novo.versao} (peça ${peca}${folha ? `/${folha}` : ''}): ${resumoPadrao(novo).join('; ')}`,
    termos: [tipo, 'padrão', 'padronização', 'como fazer'], root, embed,
  }).catch((e) => ({ status: `memória não gravada: ${e.message}` }));
  return { cliente: ficha.cliente, tipo, versao: novo.versao, substituiu: Boolean(antigo), memoria: mem.status };
}

export function comparar({ slug, peca, folha, tipo, root = ROOT }) {
  const ficha = extrair({ slug, peca, folha, root });
  const t = carregarPadrao(root, ficha.cliente).tipos[tipo];
  if (!t) return { padrao: 'inexistente', divergencias: [] };
  const div = [];
  const atuais = new Map(ficha.textos.map((x) => [x.papel, x]));
  for (const ref of t.textos) {
    const x = atuais.get(ref.papel);
    if (!x) { div.push(`falta o texto "${ref.papel}" (padrão: ${ref.fonte} ${ref.tam}px ${ref.cor})`); continue; }
    for (const [campo, rotulo] of [['fonte', 'fonte'], ['tam', 'tamanho'], ['cor', 'cor']]) {
      if (String(x[campo]) !== String(ref[campo])) div.push(`"${ref.papel}": ${rotulo} ${x[campo]} (padrão ${ref[campo]})`);
    }
  }
  for (const x of ficha.textos) if (!t.textos.some((r) => r.papel === x.papel)) div.push(`texto novo "${x.papel}": ${x.fonte} ${x.tam}px ${x.cor}`);
  const fa = JSON.stringify([...ficha.fundo].sort());
  const fp = JSON.stringify([...(t.fundo ?? [])].sort());
  if (fa !== fp) div.push(`fundo diferente — atual: ${ficha.fundo.join(' | ') || '(nenhum)'}; padrão: ${(t.fundo ?? []).join(' | ') || '(nenhum)'}`);
  return { padrao: `${tipo} v${t.versao}`, divergencias: div };
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

const USAGE = `uso: node scripts/padrao.mjs <comando>
  extrair <slug> <peca> [--folha folha-02]      rascunho do padrão a partir dos lotes (não grava)
  comparar <slug> <peca> --tipo <chave> [--folha ...]   diferenças entre a peça e o padrão do cliente
  promover <slug> <peca> --tipo <chave> --fala "<aprovação dela>" --escopo-fala "<vale como padrão do cliente>" [--folha ...]
                                                grava/versiona o padrão (só peça aprovada/exportada; guarda a versão anterior)
  ver <cliente>                                 padrões do cliente
tipos sugeridos: ${TIPOS_SUGERIDOS.join(', ')}. Os lotes precisam carregar "peca" (e "folha" se forem de uma folha só).`;

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const a = parseArgs(process.argv.slice(2));
  const out = (x) => process.stdout.write((typeof x === 'string' ? x : JSON.stringify(x, null, 2)) + '\n');
  try {
    const [cmd, p1, p2] = a._;
    if (cmd === 'extrair') out(extrair({ slug: p1, peca: p2, folha: a.folha }));
    else if (cmd === 'comparar') out(comparar({ slug: p1, peca: p2, folha: a.folha, tipo: a.tipo }));
    else if (cmd === 'promover') out(await promover({ slug: p1, peca: p2, folha: a.folha, tipo: a.tipo, fala: a.fala, escopoFala: a['escopo-fala'] }));
    else if (cmd === 'ver') out(linhasPadrao(carregarPadrao(ROOT, p1)).join('\n\n') || '(nenhum padrão ainda)');
    else throw new Error(USAGE);
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(1);
  }
}
