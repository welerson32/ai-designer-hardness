import assert from 'node:assert';
import { precisaReiniciar } from './atualizar.mjs';

assert.equal(precisaReiniciar(['README.md', 'docs/manutencao.md']), false);
assert.equal(precisaReiniciar(['scripts/geo.mjs', 'scripts/recipes/fit-on-screen.json']), false);
assert.equal(precisaReiniciar(['.mcp.json']), true);
assert.equal(precisaReiniciar(['CLAUDE.md', '.claude/settings.json']), true);
assert.equal(precisaReiniciar(['.claude/agents/ps-art-director.md']), true);
assert.equal(precisaReiniciar(['scripts/visao/servidor.mjs']), true);
assert.equal(precisaReiniciar(['.claude\\hooks\\aprendizado.cjs']), true);
console.log('atualizar: ok');
