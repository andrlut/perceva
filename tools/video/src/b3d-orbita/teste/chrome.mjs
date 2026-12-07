// Cópia de b3d-app/teste/cdp.mjs com opções extras (a bancada compara texturas com o canvas 2D sem placa:
// na placa, um degradê grande sai com ruído e a MESMA textura muda de uma vez pra outra).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);

/**
 * Desenha tudo no processador (texturas e 3D), pra comparar pixel a pixel: na placa, o mesmo boneco do
 * mesmo motor muda 1 nível em alguns pixels de um quadro pro outro (o driver troca o shader por uma versão
 * otimizada depois do primeiro uso), e os degradês grandes do canvas 2D saem com ruído.
 */
export const SEM_PLACA = ['--disable-accelerated-2d-canvas', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const NUCLEOS = Number(process.env.NUCLEOS ?? 0);

export async function abreChrome(porta = 9333, extra = []) {
  const perfil = mkdtempSync(join(tmpdir(), 'chrome-troca-'));
  const p = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--disable-features=UseEcoQoSForBackgroundProcess,CalculateNativeWinOcclusion', '--window-size=420,900', '--ignore-gpu-blocklist', ...extra, 'about:blank'], { stdio: 'ignore' });
  let alvo;
  for (let i = 0; i < 60 && !alvo; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      alvo = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()).find((x) => x.type === 'page');
    } catch {}
  }
  if (!alvo) throw new Error('o Chrome não abriu');
  // sem janela, o Windows joga o Chrome pros núcleos econômicos e o tempo varia até 2×: prioridade alta e,
  // se NUCLEOS vier (máscara), só nos núcleos rápidos (neste PC, 0xFFFF = os 8 rápidos)
  if (process.env.RAPIDO) execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${basename(perfil)}*' } | ForEach-Object { try { $q = Get-Process -Id $_.ProcessId; $q.PriorityClass = 'High'; if (${NUCLEOS}) { $q.ProcessorAffinity = ${NUCLEOS} } } catch {} }`]);
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r, f) => ((ws.onopen = r), (ws.onerror = f)));
  let id = 0;
  const esperas = new Map();
  const erros = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const { ok, falha } = esperas.get(m.id);
      esperas.delete(m.id);
      if (m.error) falha(new Error(m.error.message));
      else ok(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') erros.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const cdp = (method, params = {}) => new Promise((ok, falha) => (esperas.set(++id, { ok, falha }), ws.send(JSON.stringify({ id, method, params }))));
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  const js = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const fecha = async () => {
    try {
      await cdp('Browser.close');
    } catch {}
    await new Promise((r) => setTimeout(r, 800));
    p.kill();
    try {
      rmSync(perfil, { recursive: true, force: true });
    } catch {}
  };
  return { cdp, js, erros, fecha };
}
