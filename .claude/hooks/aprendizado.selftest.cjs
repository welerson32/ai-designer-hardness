const assert = require('node:assert');
const { detecta } = require('./aprendizado.cjs');

for (const p of [
  'já te falei que o logo fica embaixo',
  'você errou a fonte de novo',
  'não é assim, o título vai em caixa alta',
  'não use sombra nesse cliente',
  'sempre deixa 90px de margem',
  'lembra que ela não gosta de fundo escuro',
  'corrigi isso ontem',
]) assert.ok(detecta(p), `devia detectar: ${p}`);

for (const p of ['centraliza o título', 'pode exportar o post 2', 'abre a pauta da Acme', undefined]) {
  assert.ok(!detecta(p), `não devia detectar: ${p}`);
}

const { vaiBuscar } = require('./aprendizado.cjs');
for (const p of ['ok', 'pode seguir', 'exporta o post 2 em png', 'salva e fecha o arquivo agora']) assert.ok(!vaiBuscar(p), `não devia buscar: ${p}`);
for (const p of ['como eu adapto esse carrossel para o story?', 'monta a capa com o título grande e a foto do produto']) assert.ok(vaiBuscar(p), `devia buscar: ${p}`);

const { aprovou, LEMBRETE, lembreteAprovacao, arquivoPendentes } = require('./aprendizado.cjs');
for (const p of ['ficou ótimo, é isso', 'aprovado!', 'gostei desse título', 'perfeito, era isso mesmo']) assert.ok(aprovou(p, false), `devia ser aprovação: ${p}`);
for (const p of ['centraliza o título', 'ok', 'pode seguir', 'exporta o post 2']) assert.ok(!aprovou(p, false), `sem pendência não é aprovação: ${p}`);
for (const p of ['ok', 'pode seguir', 'beleza, isso']) assert.ok(aprovou(p, true), `com correção pendente, é aprovação: ${p}`);
assert.ok(!aprovou('ok, agora muda a fonte do título para algo mais fino e alto', true), 'frase longa não é aprovação curta');

// o escopo nunca é presumido, e "sempre" não é escopo
for (const t of [LEMBRETE, lembreteAprovacao([], 's1')]) {
  assert.match(t, /nunca presuma/i);
  assert.match(t, /Vale só para <cliente> ou para todos os clientes\?/);
  assert.match(t, /--escopo-fala/);
}
assert.match(LEMBRETE, /pendente de acerto/);
assert.match(lembreteAprovacao([{ fala: 'o logo fica embaixo' }], 'sess-1'), /o logo fica embaixo[\s\S]*--sessao sess-1/);

// fluxo pelo hook: correção grava pendência; aprovação a cita
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aprend-'));
try {
  const rodar = (prompt) => spawnSync(process.execPath, [path.join(__dirname, 'aprendizado.cjs')], {
    input: JSON.stringify({ prompt, session_id: 'sess-x', cwd: root }), env: { ...process.env, CLAUDE_PROJECT_DIR: root }, encoding: 'utf8',
  }).stdout;
  assert.match(rodar('não é assim, o logo vai embaixo'), /pendente de acerto/);
  assert.ok(fs.existsSync(arquivoPendentes(root, 'sess-x')), 'correção deixa pendência');
  const out = rodar('ficou bom');
  assert.match(out, /aprovação/);
  assert.match(out, /o logo vai embaixo/);
  assert.equal(rodar('centraliza o título'), '');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

console.log('aprendizado: ok');
