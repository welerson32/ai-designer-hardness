import assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extrair, promover, comparar, carregarPadrao, linhasPadrao } from './padrao.mjs';
import { refrescar } from './refrescar.mjs';
import { carregar, tokens } from './memoria.mjs';

const DIM = 64;
const fake = async (textos) => textos.map((t) => {
  const v = new Array(DIM).fill(0);
  for (const tk of tokens(t)) v[[...tk].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % DIM, 7)] += 1;
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
});

const root = mkdtempSync(join(tmpdir(), 'padrao-'));
const w = (rel, obj) => {
  const f = join(root, ...rel.split('/'));
  mkdirSync(join(f, '..'), { recursive: true });
  writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj));
};
const txt = (nome, fonte, tam, x, y, cor = { red: 255, green: 255, blue: 255 }) => ({ tool: 'create_single_line_text_layer', args: { layer_name: nome, text: `texto ${nome}`, font_size: tam, postscript_font_name: fonte, text_color: cor, position: { x, y } } });
try {
  w('workspace/pautas/p1/pauta.json', {
    slug: 'p1', nome: 'P1', cliente: 'acme', criadaEm: '2026-12-01', saida: join(root, 'saida'),
    pecas: [
      { id: 'post-01', tipo: 'post', modelo: 'carrossel', W: 1080, H: 1350, status: 'aprovada', pranchetas: [
        { nome: 'folha-01', frame: '0,0,1080,1350', conteudo: '60,60,1020,1290' },
        { nome: 'folha-02', frame: '1180,0,2260,1350', conteudo: '1240,60,2200,1290' }] },
      { id: 'post-02', tipo: 'post', modelo: 'unico', W: 1080, H: 1350, status: 'montando', pranchetas: [{ nome: 'folha-01', frame: '0,0,1080,1350' }] },
    ],
  });
  w('workspace/pautas/p1/handoff.md', '');
  w('workspace/pautas/p1/etapas/01-textos.json', { name: '01-textos', peca: 'post-01', steps: [
    txt('titulo', 'Raleway-ExtraBold', 104, 100, 600),
    txt('titulo', 'Raleway-ExtraBold', 90, 1280, 520), // folha-02
    txt('corpo', 'Raleway-Regular', 34, 1280, 700),
    { tool: 'create_gradient_layer_style', args: { type: 'LINEAR', angle: -90, color_stops: [{ location: 0, color: { red: 30, green: 35, blue: 46 } }] } },
  ] });
  w('workspace/pautas/p1/etapas/02-outra.json', { name: '02-outra', peca: 'post-02', steps: [txt('lixo', 'Arial', 10, 0, 0)] });
  w('workspace/pautas/p1/etapas/03-legado.json', { name: '03-legado', steps: [txt('legado', 'Arial', 11, 0, 0)] });

  // extração por folha: posição relativa à folha, sem texto de outra folha, sem lote de outra peça
  const f2 = extrair({ slug: 'p1', peca: 'post-01', folha: 'folha-02', root });
  assert.deepEqual(f2.textos.map((t) => [t.papel, t.tam]), [['titulo', 90], ['corpo', 34]]);
  assert.deepEqual(f2.textos[0].pos, { x: 100, y: 520 }, 'posição relativa à folha');
  const f1 = extrair({ slug: 'p1', peca: 'post-01', folha: 'folha-01', root });
  assert.deepEqual(f1.textos.map((t) => [t.papel, t.tam]), [['titulo', 104]]);
  assert.ok(![...f1.textos, ...f2.textos].some((t) => ['lixo', 'legado'].includes(t.papel)), 'outra peça e legado ficam de fora (pauta com 2 posts)');
  assert.throws(() => extrair({ slug: 'p1', peca: 'post-02', folha: 'folha-09', root }), /folha inexistente/);
  assert.throws(() => extrair({ slug: 'p1', peca: 'post-01', root: root + 'x' }), /./);

  // promoção: aprovação e palavras dela obrigatórias; peça precisa estar aprovada
  const base = { slug: 'p1', peca: 'post-01', folha: 'folha-02', tipo: 'carrossel:miolo', root, embed: fake };
  await assert.rejects(promover({ ...base, fala: '', escopoFala: 'x' }), /--fala/);
  await assert.rejects(promover({ ...base, fala: 'ficou ótimo', escopoFala: '' }), /--escopo-fala/);
  await assert.rejects(promover({ ...base, tipo: 'Tipo Ruim', fala: 'a', escopoFala: 'b' }), /--tipo inválido/);
  await assert.rejects(promover({ ...base, peca: 'post-02', folha: undefined, fala: 'a', escopoFala: 'b' }), /só promove padrão de peça aprovada|nenhum lote/);

  const r1 = await promover({ ...base, fala: 'ficou ótimo, é isso', escopoFala: 'pode ser o padrão da Acme' });
  assert.equal(r1.versao, 1);
  assert.equal(r1.memoria, 'registrado', 'entra na memória (busca)');
  assert.ok(carregar(root).itens.some((i) => i.tipo === 'acerto' && i.escopo === 'cliente:acme' && /carrossel:miolo v1/.test(i.texto)));
  const p = carregarPadrao(root, 'acme');
  assert.equal(p.tipos['carrossel:miolo'].textos.length, 2);
  assert.match(p.tipos['carrossel:miolo'].aprovacao.escopoFala, /padrão da Acme/);

  // comparação: divergência vira pergunta; igual não diz nada
  assert.deepEqual(comparar({ slug: 'p1', peca: 'post-01', folha: 'folha-02', tipo: 'carrossel:miolo', root }).divergencias, []);
  const dv = comparar({ slug: 'p1', peca: 'post-01', folha: 'folha-01', tipo: 'carrossel:miolo', root }).divergencias;
  assert.ok(dv.some((d) => /titulo.*tamanho 104/.test(d)) && dv.some((d) => /falta o texto "corpo"/.test(d)), dv.join(' | '));
  assert.equal(comparar({ slug: 'p1', peca: 'post-01', folha: 'folha-01', tipo: 'nao-existe', root }).padrao, 'inexistente');

  // nova versão guarda a anterior
  const r2 = await promover({ ...base, folha: 'folha-01', fala: 'gostei', escopoFala: 'vale como padrão da Acme' });
  assert.equal(r2.versao, 2);
  assert.equal(r2.substituiu, true);
  const p2 = carregarPadrao(root, 'acme');
  assert.equal(p2.historico.length, 1);
  assert.equal(p2.historico[0].versao, 1, 'versão anterior preservada');

  // refresco mostra o padrão consolidado
  w('workspace/sessoes.json', { S1: 'p1' });
  const out = await refrescar({ root, sessao: 'S1', consulta: 'miolo do carrossel', embed: fake });
  assert.match(out, /Padrão consolidado/);
  assert.match(out, /carrossel:miolo \(v2/);
  assert.match(linhasPadrao(p2)[0], /Raleway-ExtraBold 104px/);
  console.log('padrao: ok');
} finally {
  rmSync(root, { recursive: true, force: true });
}
