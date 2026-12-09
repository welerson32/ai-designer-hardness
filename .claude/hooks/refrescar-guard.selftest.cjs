const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ehLote, avaliar, arquivo } = require('./refrescar-guard.cjs');

assert.ok(ehLote('node scripts/aplicar.mjs workspace/pautas/p/etapas/05-fundo.json'));
assert.ok(ehLote('node scripts/aplicar.mjs "workspace/pautas/p/etapas/05 fundo.json"'));
assert.ok(ehLote('cd /c/projeto && node scripts/aplicar.mjs etapas/01-a.json'));
for (const c of [
  'node scripts/aplicar.mjs --camadas nome=x',
  "node scripts/aplicar.mjs --tool get_document_info '{}'",
  'node scripts/aplicar.mjs --receita active-layers',
  'node scripts/aplicar.mjs etapas/90-exportar-post-01.json',
  "cat > t.mjs <<'EOF'\nassert.ok(ehLote('node scripts/aplicar.mjs etapas/01-a.json'))\nEOF",
  'echo "node scripts/aplicar.mjs etapas/01-a.json"',
  'ls',
  undefined,
]) {
  assert.equal(ehLote(c), null, `não é lote: ${c}`);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
try {
  const input = { session_id: 'S1', tool_input: { command: 'node scripts/aplicar.mjs etapas/01-a.json' } };
  assert.match(avaliar(root, input), /refrescar\.mjs --sessao S1/, 'sem refresco → nega');
  fs.mkdirSync(path.dirname(arquivo(root, 'S1')), { recursive: true });
  fs.writeFileSync(arquivo(root, 'S1'), JSON.stringify({ em: new Date().toISOString() }));
  assert.equal(avaliar(root, input), null, 'com refresco → libera');
  assert.match(avaliar(root, { ...input, session_id: 'S2' }), /refrescar/, 'outra sessão → nega');
  fs.writeFileSync(arquivo(root, 'S1'), JSON.stringify({ em: new Date(Date.now() - 60 * 60000).toISOString() }));
  assert.match(avaliar(root, input), /refrescar/, 'refresco velho → nega');
  assert.equal(avaliar(root, { session_id: 'S9', tool_input: { command: 'git status' } }), null);
  console.log('refrescar-guard: ok');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
