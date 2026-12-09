import assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lintar, contraste, dentro, tipoDaFolha } from './lint.mjs';
import { promover } from './padrao.mjs';
import { tokens } from './memoria.mjs';

assert.equal(contraste('#FFFFFF', '#000000'), 21);
assert.equal(contraste('#000000', '#FFFFFF'), 21);
assert.ok(contraste('#777777', '#888888') < 1.5);
assert.equal(contraste('x', '#000000'), null);
assert.ok(dentro({ left: 10, top: 10, right: 20, bottom: 20 }, [0, 0, 30, 30]));
assert.ok(!dentro({ left: -1, top: 10, right: 20, bottom: 20 }, [0, 0, 30, 30]));

const car = { tipo: 'post', modelo: 'carrossel', pranchetas: [{ nome: 'folha-01' }, { nome: 'folha-02' }, { nome: 'folha-03' }] };
assert.equal(tipoDaFolha(car, 'folha-01'), 'carrossel:capa');
assert.equal(tipoDaFolha(car, 'folha-02'), 'carrossel:miolo');
assert.equal(tipoDaFolha(car, 'folha-03'), 'carrossel:fecho');
assert.equal(tipoDaFolha({ tipo: 'post', modelo: 'unico', pranchetas: [{ nome: 'folha-01' }] }, 'folha-01'), 'unico');
assert.equal(tipoDaFolha({ tipo: 'story', pranchetas: [{ nome: 'tela-01' }] }, 'tela-01'), 'story');

const DIM = 64;
const fake = async (textos) => textos.map((t) => {
  const v = new Array(DIM).fill(0);
  for (const tk of tokens(t)) v[[...tk].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % DIM, 7)] += 1;
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
});
const root = mkdtempSync(join(tmpdir(), 'lint-'));
const w = (rel, obj) => {
  const f = join(root, ...rel.split('/'));
  mkdirSync(join(f, '..'), { recursive: true });
  writeFileSync(f, JSON.stringify(obj));
};
const branco = { red: 255, green: 255, blue: 255 };
const txt = (nome, fonte, tam, cor = branco, x = 100, y = 300) => ({ tool: 'create_single_line_text_layer', args: { layer_name: nome, text: nome, font_size: tam, postscript_font_name: fonte, text_color: cor, position: { x, y } } });
try {
  w('workspace/clientes/acme/identidade.json', { fontes: { titulo: 'Raleway', corpo: 'Raleway' } });
  w('workspace/pautas/p1/pauta.json', { slug: 'p1', nome: 'P1', cliente: 'acme', saida: join(root, 'saida'), pecas: [
    { id: 'post-01', tipo: 'post', modelo: 'unico', status: 'aprovada', pranchetas: [{ nome: 'folha-01', frame: '0,0,1080,1350', conteudo: '60,60,1020,1290' }] },
  ] });
  const fundo = { tool: 'create_gradient_layer_style', args: { type: 'LINEAR', angle: -90, color_stops: [{ location: 0, color: { red: 14, green: 17, blue: 24 } }] } };
  w('workspace/pautas/p1/etapas/01.json', { name: '01', peca: 'post-01', steps: [fundo, txt('titulo', 'Raleway-ExtraBold', 104), txt('corpo', 'Raleway-Regular', 34)] });
  const est = (layers) => ({ pecas: { 'post-01': { pranchetas: [{ nome: 'folha-01', id: 5 }], layers } } });
  const L = (id, name, b) => ({ id, name, kind: 'text', parentId: 5, bounds: b });

  // peça limpa
  w('workspace/pautas/p1/estado.json', est([L(1, 'titulo', { left: 100, top: 300, right: 900, bottom: 420 }), L(2, 'corpo', { left: 100, top: 500, right: 800, bottom: 560 })]));
  let r = lintar({ slug: 'p1', peca: 'post-01', root });
  assert.equal(r.veredito, 'ok', 'só informativo não bloqueia: ' + JSON.stringify(r.itens));
  assert.ok(r.itens.every((i) => i.nivel === 'info'), 'só informativo');
  assert.equal(r.erros, 0);

  // erros: fonte fora da identidade, contraste, fora da área, sobreposição
  w('workspace/pautas/p1/etapas/02.json', { name: '02', peca: 'post-01', steps: [txt('tag', 'Comic-Sans', 30), txt('apagado', 'Raleway-Regular', 20, { red: 20, green: 24, blue: 30 })] });
  w('workspace/pautas/p1/estado.json', est([L(1, 'titulo', { left: 100, top: 300, right: 900, bottom: 420 }), L(2, 'corpo', { left: 100, top: 400, right: 800, bottom: 560 }), L(3, 'tag', { left: 20, top: 10, right: 200, bottom: 50 })]));
  r = lintar({ slug: 'p1', peca: 'post-01', root });
  assert.equal(r.veredito, 'corrigir');
  const por = (regra) => r.itens.filter((i) => i.regra === regra);
  assert.ok(por('fonte').some((i) => /Comic-Sans/.test(i.mensagem)), 'fonte');
  assert.ok(por('contraste').some((i) => /apagado/.test(i.mensagem) && i.nivel === 'erro'), 'contraste');
  assert.ok(por('area').some((i) => /tag/.test(i.mensagem)), 'fora da área');
  assert.ok(por('sobreposicao').some((i) => /titulo.*corpo/.test(i.mensagem)), 'sobreposição');

  // com padrão: divergência vira aviso
  w('workspace/pautas/p1/etapas/02.json', { name: '02', peca: 'post-01', steps: [] });
  w('workspace/pautas/p1/estado.json', est([L(1, 'titulo', { left: 100, top: 300, right: 900, bottom: 420 })]));
  await promover({ slug: 'p1', peca: 'post-01', tipo: 'unico', fala: 'ficou ótimo', escopoFala: 'vale como padrão da Acme', root, embed: fake });
  r = lintar({ slug: 'p1', peca: 'post-01', root });
  assert.equal(r.veredito, 'ok', JSON.stringify(r.itens));
  w('workspace/pautas/p1/etapas/03.json', { name: '03', peca: 'post-01', steps: [txt('titulo', 'Raleway-ExtraBold', 90)] });
  r = lintar({ slug: 'p1', peca: 'post-01', root });
  assert.ok(r.itens.some((i) => i.regra === 'padrao' && i.nivel === 'aviso' && /tamanho 90/.test(i.mensagem)), JSON.stringify(r.itens));
  assert.equal(r.veredito, 'conferir');

  assert.throws(() => lintar({ slug: 'p1', peca: 'post-01', folha: 'folha-09', root }), /folha inexistente/);
  w('workspace/pautas/p1/etapas/03.json', { name: '03', peca: 'outra', steps: [] });
  console.log('lint: ok');
} finally {
  rmSync(root, { recursive: true, force: true });
}
