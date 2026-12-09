import assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refrescar, refrescoValido, resumirLotes, fichaPostsAnteriores, TTL_MIN } from './refrescar.mjs';
import { registrar, tokens } from './memoria.mjs';

const DIM = 64;
const fake = async (textos) => textos.map((t) => {
  const v = new Array(DIM).fill(0);
  for (const tk of tokens(t)) v[[...tk].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % DIM, 7)] += 1;
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
});

const root = mkdtempSync(join(tmpdir(), 'refrescar-'));
const w = (rel, obj) => {
  const f = join(root, ...rel.split('/'));
  mkdirSync(join(f, '..'), { recursive: true });
  writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj));
};
try {
  // pauta antiga do cliente, com peça exportada e lotes aplicados
  w('workspace/pautas/p-antiga/pauta.json', { slug: 'p-antiga', nome: 'Antiga', cliente: 'acme', criadaEm: '2026-11-01', pecas: [{ id: 'post-01', tipo: 'post', modelo: 'unico', W: 1080, H: 1350, status: 'exportada' }] });
  w('workspace/pautas/p-antiga/handoff.md', '# x\n\n## Decisões de design (fixas)\n- Identidade: dossiê do cliente (`x`)\n- Título sempre em Raleway ExtraBold branco\n\n## Concluído\n- a');
  w('workspace/pautas/p-antiga/etapas/06-textos.json', { steps: [
    { tool: 'create_single_line_text_layer', args: { layer_name: 'titulo', text: 'Olá mundo', font_size: 104, postscript_font_name: 'Raleway-ExtraBold', text_color: { red: 255, green: 255, blue: 255 }, position: { x: 100, y: 600 } } },
    { tool: 'create_gradient_layer_style', args: { type: 'LINEAR', angle: -90, color_stops: [{ location: 0, color: { red: 30, green: 35, blue: 46 } }] } },
  ] });
  w('workspace/pautas/p-antiga/etapas/04-erro.json', { steps: [{ tool: 'create_single_line_text_layer', args: { layer_name: 'lixo', text: 'x' } }] });
  // pauta de outro cliente não pode vazar
  w('workspace/pautas/p-outra/pauta.json', { slug: 'p-outra', nome: 'Outra', cliente: 'zeta', criadaEm: '2026-11-02', pecas: [{ id: 'post-01', status: 'exportada' }] });
  w('workspace/pautas/p-outra/handoff.md', '## Decisões de design\n- segredo do outro cliente');
  // pauta atual, sem peça pronta
  w('workspace/pautas/p-atual/pauta.json', { slug: 'p-atual', nome: 'Atual', cliente: 'acme', criadaEm: '2026-12-01', pecas: [{ id: 'post-01', status: 'montando' }] });
  w('workspace/pautas/p-atual/handoff.md', '');
  w('workspace/sessoes.json', { S1: 'p-atual' });

  const r = resumirLotes(join(root, 'workspace/pautas/p-antiga/etapas'));
  assert.equal(r.textos.length, 1, 'lote de erro ignorado');
  assert.equal(r.textos[0].cor, '#FFFFFF');
  assert.match(r.fundo[0], /#1E232E/);

  const { fichas } = fichaPostsAnteriores({ root, cliente: 'acme', pautaAtual: 'p-atual' });
  assert.equal(fichas.length, 1);
  assert.match(fichas[0], /Raleway-ExtraBold 104px #FFFFFF/);
  assert.match(fichas[0], /Título sempre em Raleway/);
  assert.ok(!fichas[0].includes('segredo'), 'não mistura clientes');

  await registrar({ root, embed: fake, escopo: 'cliente:acme', texto: 'Logo sempre no canto inferior direito', sempre: true, escopoFala: 'só dele' });
  await registrar({ root, embed: fake, escopo: 'cliente:acme', texto: 'Capa com título grande centralizado', escopoFala: 'só dele' });

  assert.equal(refrescoValido(root, 'S1'), false, 'sem refresco ainda');
  const out = await refrescar({ root, sessao: 'S1', consulta: 'capa título', embed: fake });
  assert.match(out, /cliente acme/, 'cliente vem da sessão');
  assert.match(out, /Logo sempre/);
  assert.match(out, /Capa com título grande/);
  assert.match(out, /Raleway-ExtraBold 104px/);
  assert.match(out, /Como usar/);
  assert.equal(refrescoValido(root, 'S1'), true, 'marcador gravado');
  assert.equal(refrescoValido(root, 'S1', Date.now() + (TTL_MIN + 1) * 60000), false, 'expira');
  assert.equal(refrescoValido(root, 'OUTRA'), false, 'por sessão');

  const sem = await refrescar({ root, cliente: 'novo', consulta: 'x', embed: fake });
  assert.match(sem, /nenhum post aprovado/);
  console.log('refrescar: ok');
} finally {
  rmSync(root, { recursive: true, force: true });
}
