import assert from 'node:assert';
import { existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tratar, limparCapturas, PASTA } from './servidor.mjs';

const init = await tratar({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
assert.equal(init.result.protocolVersion, '2025-03-26');
assert.equal(init.result.serverInfo.name, 'visao');

assert.equal(await tratar({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);

const lista = await tratar({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
assert.deepStrictEqual(lista.result.tools.map((t) => t.name), ['capturar_photoshop', 'limpar_capturas']);

const desconhecido = await tratar({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'x' } });
assert.equal(desconhecido.result.isError, true);

assert.equal((await tratar({ jsonrpc: '2.0', id: 4, method: 'foo' })).error.code, -32601);

// limpeza apaga sobras
mkdirSync(PASTA, { recursive: true });
writeFileSync(join(PASTA, 'sobra.jpg'), 'x');
assert.ok(limparCapturas() >= 1);
assert.equal(readdirSync(PASTA).length, 0);
assert.ok(existsSync(PASTA));

console.log('visao: ok');
