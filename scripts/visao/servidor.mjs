#!/usr/bin/env node
// MCP "visao" (stdio, sem dependências): captura só a janela do Photoshop, JPEG reduzido.
// Ferramentas: capturar_photoshop, limpar_capturas. Nada fica em disco depois da resposta.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdirSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';

const AQUI = dirname(fileURLToPath(import.meta.url));
const PS1 = join(AQUI, 'capturar.ps1');
export const PASTA = join(tmpdir(), 'ai-designer-visao');
const LIMITES = { larguraMax: [480, 1600], qualidade: [30, 85] };

const clamp = (v, [min, max], padrao) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : padrao;
};

export function limparCapturas() {
  if (!existsSync(PASTA)) return 0;
  let n = 0;
  for (const f of readdirSync(PASTA)) {
    try { rmSync(join(PASTA, f), { force: true }); n++; } catch { /* em uso */ }
  }
  return n;
}

export function capturar({ larguraMax, qualidade } = {}) {
  mkdirSync(PASTA, { recursive: true });
  const arquivo = join(PASTA, `ps-${randomUUID()}.jpg`);
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', PS1,
    '-Saida', arquivo,
    '-LarguraMax', String(clamp(larguraMax, LIMITES.larguraMax, 1280)),
    '-Qualidade', String(clamp(qualidade, LIMITES.qualidade, 60))];
  return new Promise((resolve) => {
    const p = spawn('powershell.exe', args, { windowsHide: true });
    let out = '';
    const timer = setTimeout(() => p.kill(), 20000);
    p.stdout.on('data', (d) => (out += d));
    p.on('error', (e) => resolve({ ok: false, erro: `powershell indisponível: ${e.message}` }));
    p.on('close', () => {
      clearTimeout(timer);
      let info;
      try { info = JSON.parse(out.trim().split('\n').pop()); } catch { info = { ok: false, erro: 'resposta ilegível da captura' }; }
      if (!info.ok) return resolve(info);
      try {
        const data = readFileSync(arquivo).toString('base64');
        resolve({ ...info, data });
      } catch (e) {
        resolve({ ok: false, erro: `captura sem arquivo: ${e.message}` });
      } finally {
        rmSync(arquivo, { force: true }); // nada fica em disco
      }
    });
  });
}

const TOOLS = [
  {
    name: 'capturar_photoshop',
    description: 'Captura somente a janela do Photoshop (JPEG reduzido). Use só em checkpoints (meio e fim da peça), de dentro do subagente de validação. Não grava nada em disco.',
    inputSchema: {
      type: 'object',
      properties: {
        largura_max: { type: 'integer', description: 'largura máxima em px (480-1600, padrão 1280)' },
        qualidade: { type: 'integer', description: 'qualidade JPEG (30-85, padrão 60)' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'limpar_capturas',
    description: 'Apaga qualquer captura temporária que tenha sobrado em disco. Chamar ao fim da validação.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

async function chamar(nome, args = {}) {
  if (nome === 'capturar_photoshop') {
    const r = await capturar({ larguraMax: args.largura_max, qualidade: args.qualidade });
    if (!r.ok) return { isError: true, content: [{ type: 'text', text: r.erro }] };
    return {
      content: [
        { type: 'image', data: r.data, mimeType: 'image/jpeg' },
        { type: 'text', text: `janela do Photoshop ${r.origW}x${r.origH} → ${r.w}x${r.h}px` },
      ],
    };
  }
  if (nome === 'limpar_capturas') {
    return { content: [{ type: 'text', text: `${limparCapturas()} arquivo(s) removido(s)` }] };
  }
  return { isError: true, content: [{ type: 'text', text: `ferramenta desconhecida: ${nome}` }] };
}

export async function tratar(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return null; // notificação
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const erro = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  switch (method) {
    case 'initialize':
      return ok({
        protocolVersion: params?.protocolVersion ?? '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'visao', version: '1.0.0' },
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call': return ok(await chamar(params?.name, params?.arguments));
    default: return erro(-32601, `método não suportado: ${method}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  limparCapturas();
  process.on('exit', limparCapturas);
  const rl = createInterface({ input: process.stdin });
  const pendentes = new Set();
  rl.on('line', (linha) => {
    const t = tratarLinha(linha).finally(() => pendentes.delete(t));
    pendentes.add(t);
  });
  async function tratarLinha(linha) {
    if (!linha.trim()) return;
    let msg;
    try { msg = JSON.parse(linha); } catch { return; }
    const resp = await tratar(msg);
    if (resp) process.stdout.write(JSON.stringify(resp) + '\n');
  }
  rl.on('close', () => Promise.allSettled([...pendentes]).then(() => process.exit(0)));
}
