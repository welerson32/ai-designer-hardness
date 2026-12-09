// PreToolUse (Bash): só deixa aplicar um lote no Photoshop se a memória foi refrescada nesta sessão há pouco.
// Motivo: o harness aprendia num dia e "esquecia" no outro porque consultar a memória era opcional.
const fs = require('node:fs');
const path = require('node:path');

const TTL_MIN = 45;
// só quando o comando EXECUTA aplicar.mjs com um lote .json (início do comando ou após && ; |), não quando o texto aparece em heredoc/argumento
const LOTE = /(?:^|&&|;|\|\|?)\s*node\s+(?:\.[\\/])?scripts[\\/]aplicar\.mjs\s+(?:"([^"]+\.json)"|'([^']+\.json)'|([^\s"'-][^\s"']*\.json))/;

const nomeSessao = (s) => String(s).replace(/[^\w-]/g, '_');
const arquivo = (root, sid) => path.join(root, 'workspace', 'memoria', 'refrescos', `${nomeSessao(sid)}.json`);

function ehLote(cmd) {
  const m = LOTE.exec(String(cmd ?? ''));
  if (!m) return null;
  const alvo = m[1] ?? m[2] ?? m[3];
  return /exportar/i.test(path.basename(alvo)) ? null : alvo;
}

function refrescado(root, sid, agora = Date.now()) {
  try {
    const m = JSON.parse(fs.readFileSync(arquivo(root, sid), 'utf8'));
    return agora - Date.parse(m.em) <= TTL_MIN * 60 * 1000;
  } catch {
    return false;
  }
}

function avaliar(root, input) {
  const alvo = ehLote(input?.tool_input?.command);
  if (!alvo) return null;
  const sid = input.session_id;
  if (sid && refrescado(root, sid)) return null;
  return `Antes de aplicar "${path.basename(alvo)}", refresque a memória: \`node scripts/refrescar.mjs --sessao ${sid ?? '<ID da sessão>'} --consulta "<peça + etapa + elementos>"\`. Leia o resultado (regras, aprendizados e o padrão dos posts já feitos do cliente), ajuste o lote ao padrão e só então aplique. Vale por ${TTL_MIN} min e por sessão.`;
}

if (require.main === module) {
  let buf = '';
  process.stdin.on('data', (d) => (buf += d));
  process.stdin.on('end', () => {
    let input = {};
    try { input = JSON.parse(buf || '{}'); } catch { return; }
    const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const motivo = avaliar(root, input);
    if (motivo) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: motivo } }));
    }
  });
}

module.exports = { ehLote, refrescado, avaliar, arquivo };
