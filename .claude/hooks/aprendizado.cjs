const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SINAIS = [
  /\bj[aá]\s+(te\s+|lhe\s+)?(falei|disse|pedi|corrigi|expliquei|ensinei|avisei)/i,
  /\b(de novo|outra vez|novamente|mais uma vez)\b/i,
  /\berrad[oa]s?\b|\berrou\b|\berrando\b/i,
  /\bn[aã]o\s+(é|e|era|foi)\s+(assim|isso|desse jeito)/i,
  /\bn[aã]o\s+(fa[cç]a|faz|coloque|coloca|use|usa|quero|gosto|pode)\b/i,
  /\b(nunca|sempre)\s+\w+/i,
  /\bcorrig/i,
  /\blembr[ae]\s+(que|de)\b/i,
  /\bprefiro\b|\bdaqui (pra|para) frente\b/i,
];

const ESCOPO = [
  '**Escopo (nunca presuma):** o que serve a um cliente nem sempre serve a outro.',
  '- Designer disse "só para este cliente / só pra ela / nesta marca" → `--escopo cliente:<slug>`.',
  '- Disse "para todos / em todas as peças / de qualquer cliente / guarda para todos" → `--escopo execucao`.',
  '- **Ambíguo (não disse) → pergunte antes de gravar, em uma linha:** "Vale só para <cliente> ou para todos os clientes?". Sem cliente na pauta, pergunte também. "Sempre"/"nunca" fala de frequência, não de escopo: não vale como resposta.',
  '- Passe as palavras dele que definiram o escopo em `--escopo-fala` (o comando recusa sem isso).',
].join('\n');

const LEMBRETE = [
  '# Lembrete do harness (hook aprendizado)',
  'A mensagem do designer parece uma correção ou um ensinamento. Antes de seguir:',
  '1. Já existe na memória (veja "Aprendizados relevantes" abaixo ou o núcleo)? → `node scripts/memoria.mjs reforcar <id> --pauta <slug>` e diga ao designer que errou algo já ensinado.',
  '2. Novo, sobre execução ou cliente → defina o ESCOPO (regras abaixo) e grave: `node scripts/memoria.mjs registrar --escopo execucao|cliente:<slug> --escopo-fala "<palavras dele sobre o escopo>" --tipo regra|conceito|preferencia --texto "<regra operacional>" --fala "<palavras literais do designer>" --termos "<sinônimos>"` (+ `--sempre` se ele disse sempre/nunca). Só desta pauta → Decisões de design do handoff.',
  '3. Aplique o ajuste e confira por números; se o ajuste for visual, faça o checkpoint de correção (`.claude/policies/visao.md`) antes de pedir aprovação.',
  '4. Esta correção fica **pendente de acerto**: quando ele aprovar o ajuste, grave o que foi aprovado (`memoria.mjs acerto`, ver lembrete de aprovação). Se ele recusar o ajuste, registre o que NÃO funcionou.',
  '5. Confirme numa linha ("Anotado, faço assim daqui pra frente.") — só depois de o escopo estar definido.',
  'Não é correção (pedido normal de ajuste) → ignore este lembrete.',
  '',
  ESCOPO,
].join('\n');

function lembreteAprovacao(pendentes, sessao) {
  const lista = pendentes.map((x) => `- "${String(x.fala).slice(0, 160)}"`).join('\n');
  return [
    '# Lembrete do harness (hook aprendizado) — aprovação',
    pendentes.length
      ? `O designer aprovou depois de uma correção. Correção(ões) pendente(s) de acerto:\n${lista}`
      : 'O designer aprovou ou elogiou algo. Se foi uma escolha específica (e não só "ok, seguir"), vale aprender com ela.',
    'Aprenda com a aprovação — o acerto concreto, não só o erro:',
    '1. Levante o que foi aplicado de fato (valores do lote/`expect`, camadas, cores, tamanhos, e o veredito do checkpoint de visão se houve). Nada de resumo vago.',
    '2. Defina o ESCOPO (regras abaixo). Ambíguo → pergunte antes de gravar.',
    `3. Grave: \`node scripts/memoria.mjs acerto --escopo execucao|cliente:<slug> --escopo-fala "<palavras dele sobre o escopo>" --antes "<o que estava errado / a correção dele>" --depois "<o que foi aplicado e aprovado, com valores>" --fala "<palavras de aprovação>" --termos "<sinônimos>" --pauta <slug> --sessao ${sessao || '<ID da sessão>'}\` (+ \`--ref <id>\` se corrige uma regra já registrada).`,
    '4. Sem correção pendente e sem escolha específica → só anote em "Decisões de design" do handoff, sem gravar na memória.',
    '5. Confirme numa linha ("Anotei o que deu certo.").',
    '',
    ESCOPO,
  ].join('\n');
}

const APROVACAO = /\b(ficou\s+(muito\s+)?(bom|bem|[óo]timo|perfeito|certo|legal|lindo|show)|aprovad[oa]|[eé]\s+isso( mesmo)?|isso mesmo|era isso|gostei|adorei|amei|perfeito|exatamente|assim mesmo|t[aá]\s+(bom|[óo]timo|perfeito|lindo))\b/i;
const POSITIVO_CURTO = /^\s*(ok|okay|sim|isso|beleza|blz|certo|pode seguir|segue|seguir|show|boa|valeu)\b/i;

// "ok" sozinho só conta como aprovação quando há correção pendente de acerto.
function aprovou(prompt, temPendente) {
  if (typeof prompt !== 'string') return false;
  if (APROVACAO.test(prompt)) return true;
  return Boolean(temPendente) && POSITIVO_CURTO.test(prompt) && prompt.trim().split(/\s+/).length < 8;
}

function detecta(prompt) {
  return typeof prompt === 'string' && SINAIS.some((r) => r.test(prompt));
}

function clienteDaSessao(root, sessionId) {
  try {
    const ws = path.join(root, 'workspace');
    const slug = JSON.parse(fs.readFileSync(path.join(ws, 'sessoes.json'), 'utf8'))[sessionId];
    if (!slug) return '';
    return JSON.parse(fs.readFileSync(path.join(ws, 'pautas', slug, 'pauta.json'), 'utf8')).cliente ?? '';
  } catch {
    return '';
  }
}

const OPERACIONAL = /^\s*(ok|okay|sim|n[aã]o|pode|segue|seguir|continua|beleza|blz|isso|feito|certo|perfeito|valeu|obrigad[oa]|aprovad[oa]|exporta|salva|manda|fecha|abre|desfaz)\b/i;

function vaiBuscar(prompt) {
  const palavras = prompt.trim().split(/\s+/).filter(Boolean);
  if (palavras.length < 5) return false;
  return !(OPERACIONAL.test(prompt) && palavras.length < 10);
}

function nomeSessao(sessionId) {
  return String(sessionId).replace(/[^\w-]/g, '_');
}

function arquivoInjetados(root, sessionId) {
  return path.join(root, 'workspace', 'memoria', 'injetados', `${nomeSessao(sessionId)}.json`);
}

function arquivoPendentes(root, sessionId) {
  return path.join(root, 'workspace', 'memoria', 'pendentes', `${nomeSessao(sessionId)}.json`);
}

function lerInjetados(root, sessionId) {
  try {
    return JSON.parse(fs.readFileSync(arquivoInjetados(root, sessionId), 'utf8'));
  } catch {
    return [];
  }
}

function gravarInjetados(root, sessionId, ids) {
  const f = arquivoInjetados(root, sessionId);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(ids));
}

function lerPendentes(root, sessionId) {
  try {
    const limite = Date.now() - 24 * 3600 * 1000;
    return JSON.parse(fs.readFileSync(arquivoPendentes(root, sessionId), 'utf8')).filter((p) => Date.parse(p.em) >= limite);
  } catch {
    return [];
  }
}

function gravarPendente(root, sessionId, fala) {
  const f = arquivoPendentes(root, sessionId);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const todos = [...lerPendentes(root, sessionId), { fala: String(fala).slice(0, 400), em: new Date().toISOString() }].slice(-5);
  fs.writeFileSync(f, JSON.stringify(todos));
}

function relevantes(root, prompt, cliente, sessionId) {
  if (!fs.existsSync(path.join(root, 'workspace', 'memoria', 'aprendizados.jsonl'))) return '';
  const ja = sessionId ? lerInjetados(root, sessionId) : [];
  const args = [path.join(root, 'scripts', 'memoria.mjs'), 'buscar', prompt.slice(0, 1500), '--sem-nucleo', '--k', '4', '--margem', '0.05', '--minimo', '--hook'];
  if (cliente) args.push('--cliente', cliente);
  if (ja.length) args.push('--excluir', ja.join(','));
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 12000, windowsHide: true });
  const out = r.status === 0 ? (r.stdout ?? '').trim() : '';
  const novos = [...out.matchAll(/^- \[(m-\d+)/gm)].map((m) => m[1]);
  if (sessionId && novos.length) gravarInjetados(root, sessionId, [...ja, ...novos]);
  return out;
}

if (require.main === module) {
  let buf = '';
  process.stdin.on('data', (d) => (buf += d));
  process.stdin.on('end', () => {
    let input = {};
    try {
      input = JSON.parse(buf || '{}');
    } catch {}
    const prompt = typeof input.prompt === 'string' ? input.prompt : '';
    const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const sid = input.session_id;
    const parts = [];
    const correcao = detecta(prompt);
    const pendentes = sid ? lerPendentes(root, sid) : [];
    const aprovacao = !correcao && aprovou(prompt, pendentes.length > 0);
    if (correcao || vaiBuscar(prompt)) {
      const mem = relevantes(root, prompt, clienteDaSessao(root, sid), sid);
      if (mem) parts.push(mem);
    }
    if (correcao) {
      if (sid) gravarPendente(root, sid, prompt);
      parts.push(LEMBRETE);
    } else if (aprovacao) {
      parts.push(lembreteAprovacao(pendentes, sid));
    }
    if (parts.length) process.stdout.write(parts.join('\n\n') + '\n');
  });
}

module.exports = { detecta, vaiBuscar, aprovou, lembreteAprovacao, LEMBRETE, ESCOPO, clienteDaSessao, arquivoInjetados, arquivoPendentes };
