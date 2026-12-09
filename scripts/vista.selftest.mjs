import assert from 'node:assert';
import { planoVista, zoomMinimo, MAX_FOLHAS } from './vista.mjs';

const peca = (n) => ({
  id: 'post-01',
  pranchetas: Array.from({ length: n }, (_, i) => ({ nome: `folha-${String(i + 1).padStart(2, '0')}`, frame: `${i * 1180},0,${i * 1180 + 1080},1350`, conteudo: '60,60,1020,1290' })),
});
const estado = (n) => ({ pranchetas: Array.from({ length: n }, (_, i) => ({ nome: `folha-${String(i + 1).padStart(2, '0')}`, id: 10 + i })) });

assert.equal(zoomMinimo(16), 57);
assert.equal(zoomMinimo(9), 100);
assert.equal(zoomMinimo(4), 100, 'limitado a 100%');
assert.throws(() => zoomMinimo(0), /> 0/);

const p = planoVista({ peca: peca(3), estadoPeca: estado(3) });
assert.equal(p.folhas.length, 3);
assert.deepEqual(p.folhas.map((f) => f.prancheta), [10, 11, 12]);
assert.equal(p.zoomMinimoPct, 57);

assert.deepEqual(planoVista({ peca: peca(3), estadoPeca: estado(3), folhas: ['folha-02'] }).folhas.map((f) => f.nome), ['folha-02']);
assert.throws(() => planoVista({ peca: peca(3), estadoPeca: estado(3), folhas: ['folha-09'] }), /folha inexistente/);
assert.throws(() => planoVista({ peca: peca(3), estadoPeca: estado(2) }), /sem ID de prancheta/);
assert.throws(() => planoVista({ peca: peca(MAX_FOLHAS + 1), estadoPeca: estado(MAX_FOLHAS + 1) }), /no máximo/);
assert.equal(planoVista({ peca: peca(MAX_FOLHAS + 1), estadoPeca: estado(MAX_FOLHAS + 1), folhas: ['folha-01', 'folha-02'] }).folhas.length, 2);

console.log('vista: ok');
