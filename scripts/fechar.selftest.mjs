import assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fechar } from './fechar.mjs';
import { promover } from './padrao.mjs';
import { obter, status } from './pecas.mjs';
import { tokens } from './memoria.mjs';

const DIM = 64;
const fake = async (textos) => textos.map((t) => {
  const v = new Array(DIM).fill(0);
  for (const tk of tokens(t)) v[[...tk].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % DIM, 7)] += 1;
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
});
const root = mkdtempSync(join(tmpdir(), 'fechar-'));
const w = (rel, obj) => {
  const f = join(root, ...rel.split('/'));
  mkdirSync(join(f, '..'), { recursive: true });
  writeFileSync(f, JSON.stringify(obj));
};
const branco = { red: 255, green: 255, blue: 255 };
const txt = (nome, fonte, tam, cor = branco) => ({ tool: 'create_single_line_text_layer', args: { layer_name: nome, text: nome, font_size: tam, postscript_font_name: fonte, text_color: cor, position: { x: 100, y: 300 } } });
const fundo = { tool: 'create_gradient_layer_style', args: { type: 'LINEAR', angle: -90, color_stops: [{ location: 0, color: { red: 14, green: 17, blue: 24 } }] } };
{
  w('workspace/clientes/acme/identidade.json', { fontes: { titulo: 'Raleway' } });
  w('workspace/pautas/p1/pauta.json', { slug: 'p1', nome: 'P1', cliente: 'acme', saida: join(root, 's'), pecas: [
    { id: 'post-01', tipo: 'post', modelo: 'unico', status: 'montando', pranchetas: [{ nome: 'folha-01', frame: '0,0,1080,1350', conteudo: '60,60,1020,1290' }] },
    { id: 'post-02', tipo: 'post', modelo: 'unico', status: 'pendente', pranchetas: [{ nome: 'folha-01', frame: '0,0,1080,1350' }] },
  ] });
  w('workspace/pautas/p1/etapas/01.json', { name: '01', peca: 'post-01', steps: [fundo, txt('titulo', 'Raleway-ExtraBold', 104)] });
  w('workspace/pautas/p1/estado.json', { pecas: {} });

  // argumentos obrigatórios
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-01', visao: 'talvez', padrao: 'mantido', root }), /--visao/);
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-01', visao: 'aprovado', padrao: 'nada', root }), /--padrao/);
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-01', visao: 'dispensada', padrao: 'dispensado', root }), /--fala/);
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-01', visao: 'aprovado', padrao: 'so-desta-peca', root }), /--fala/);
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-02', visao: 'aprovado', padrao: 'dispensado', fala: 'x', root }), /ainda não começou/);

  // "mantido" sem padrão existente não passa; "promovido" sem promover também não
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-01', visao: 'aprovado', padrao: 'mantido', root }), /exige padrão existente/);
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-01', visao: 'aprovado', padrao: 'promovido', root }), /nenhum padrão foi promovido/);
  assert.equal(obter({ slug: 'p1', peca: 'post-01', root }).peca.status, 'montando', 'falhou: continua montando');
  assert.throws(() => status({ slug: 'p1', peca: 'post-01', valor: 'aprovada', root }), /passa pelo fechamento/, 'não há atalho');

  // lint com erro bloqueia
  w('workspace/pautas/p1/etapas/02.json', { name: '02', peca: 'post-01', steps: [txt('tag', 'Comic-Sans', 30)] });
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-01', visao: 'aprovado', padrao: 'dispensado', fala: 'sem padrão por agora', root }), /lint com erro[\s\S]*Comic-Sans/);
  w('workspace/pautas/p1/etapas/02.json', { name: '02', peca: 'post-01', steps: [] });

  // sem padrão e ela dispensa → aprova, registrando as palavras dela
  let r = fechar({ slug: 'p1', peca: 'post-01', visao: 'aprovado', padrao: 'dispensado', fala: 'não quero padrão ainda', root });
  assert.equal(r.status, 'aprovada');
  assert.equal(obter({ slug: 'p1', peca: 'post-01', root }).peca.fechamento.fala, 'não quero padrão ainda');

  // retrabalho apaga o fechamento; agora promove e fecha como "promovido"
  status({ slug: 'p1', peca: 'post-01', valor: 'montando', root });
  assert.equal(obter({ slug: 'p1', peca: 'post-01', root }).peca.fechamento, undefined);
  assert.throws(() => status({ slug: 'p1', peca: 'post-01', valor: 'aprovada', root }), /passa pelo fechamento/, 'sem atalho nem depois do retrabalho');
}

// segunda parte: promovido → mantido / divergente
try {
  w('workspace/pautas/p1/pauta.json', { slug: 'p1', nome: 'P1', cliente: 'acme', saida: join(root, 's'), pecas: [
    { id: 'post-01', tipo: 'post', modelo: 'unico', status: 'aprovada', pranchetas: [{ nome: 'folha-01', frame: '0,0,1080,1350', conteudo: '60,60,1020,1290' }] },
    { id: 'post-02', tipo: 'post', modelo: 'unico', status: 'montando', pranchetas: [{ nome: 'folha-01', frame: '0,0,1080,1350', conteudo: '60,60,1020,1290' }] },
  ] });
  w('workspace/pautas/p1/etapas/03.json', { name: '03', peca: 'post-02', steps: [fundo, txt('titulo', 'Raleway-ExtraBold', 104)] });
  await promover({ slug: 'p1', peca: 'post-01', tipo: 'unico', fala: 'ficou ótimo', escopoFala: 'vale como padrão da Acme', root, embed: fake });
  // post-02 igual ao padrão → "mantido" passa
  const m = fechar({ slug: 'p1', peca: 'post-02', visao: 'aprovado', padrao: 'mantido', root });
  assert.equal(m.fechamento.padrao, 'mantido');
  // post-02 divergente → "mantido" pede decisão
  status({ slug: 'p1', peca: 'post-02', valor: 'montando', root });
  w('workspace/pautas/p1/etapas/04.json', { name: '04', peca: 'post-02', steps: [txt('titulo', 'Raleway-ExtraBold', 90)] });
  assert.throws(() => fechar({ slug: 'p1', peca: 'post-02', visao: 'aprovado', padrao: 'mantido', root }), /diverge do padrão/);
  const so = fechar({ slug: 'p1', peca: 'post-02', visao: 'dispensada', padrao: 'so-desta-peca', fala: 'só nesse post, pode', root });
  assert.equal(so.fechamento.visao, 'dispensada');
  console.log('fechar: ok');
} finally {
  rmSync(root, { recursive: true, force: true });
}
