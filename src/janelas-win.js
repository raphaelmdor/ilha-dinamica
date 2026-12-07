// Descobre como está a janela em primeiro plano no Windows (via koffi, sem compilar nada).
// estadoPrimeiroPlano() -> { modo: 'cheia'|'maximizada'|'normal', exe, protegido, d3d } ou null (manter o estado atual)

let w = null;
let koffiRef = null;
let proprio = 0n; // a própria janela da ilha (ignorada)

// Janelas do próprio Windows que não devem mudar o modo da ilha
const AREA_DE_TRABALHO = new Set(['Progman', 'WorkerW']);
const PASSAGEIRAS = new Set([
  'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'NotifyIconOverflowWindow',
  'TopLevelWindowForOverflowXamlIsland', 'Windows.UI.Core.CoreWindow',
  'XamlExplorerHostIslandWindow', 'ForegroundStaging', 'MultitaskingViewFrame',
  'TaskListThumbnailWnd', '#32768', // menus de contexto
]);

function iniciar(log = () => {}, handlePropria = null) {
  if (process.platform !== 'win32') return false;
  try {
    const koffi = require('koffi');
    koffiRef = koffi;
    if (handlePropria) proprio = handlePropria.readBigUInt64LE(0);
    const user32 = koffi.load('user32.dll');
    const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
    const MONITORINFO = koffi.struct('MONITORINFO', {
      cbSize: 'uint32', rcMonitor: RECT, rcWork: RECT, dwFlags: 'uint32',
    });
    w = {
      MONITORINFO_SIZE: koffi.sizeof(MONITORINFO),
      GetForegroundWindow: user32.func('__stdcall', 'GetForegroundWindow', 'void *', []),
      GetWindowRect: user32.func('__stdcall', 'GetWindowRect', 'bool', ['void *', koffi.out(koffi.pointer(RECT))]),
      MonitorFromWindow: user32.func('__stdcall', 'MonitorFromWindow', 'void *', ['void *', 'uint32']),
      GetMonitorInfoW: user32.func('__stdcall', 'GetMonitorInfoW', 'bool', ['void *', koffi.inout(koffi.pointer(MONITORINFO))]),
      GetClassNameW: user32.func('__stdcall', 'GetClassNameW', 'int', ['void *', 'void *', 'int']),
      GetWindowTextW: user32.func('__stdcall', 'GetWindowTextW', 'int', ['void *', 'void *', 'int']),
      IsZoomed: user32.func('__stdcall', 'IsZoomed', 'bool', ['void *']),
      IsWindowVisible: user32.func('__stdcall', 'IsWindowVisible', 'bool', ['void *']),
      IsIconic: user32.func('__stdcall', 'IsIconic', 'bool', ['void *']),
      GetTopWindow: user32.func('__stdcall', 'GetTopWindow', 'void *', ['void *']),
      GetWindow: user32.func('__stdcall', 'GetWindow', 'void *', ['void *', 'uint32']),
      GetWindowLongW: user32.func('__stdcall', 'GetWindowLongW', 'long', ['void *', 'int']),
    };
    const kernel32 = koffi.load('kernel32.dll');
    const shell32 = koffi.load('shell32.dll');
    w.GetWindowThreadProcessId = user32.func('__stdcall', 'GetWindowThreadProcessId', 'uint32', ['void *', koffi.out(koffi.pointer('uint32'))]);
    w.OpenProcess = kernel32.func('__stdcall', 'OpenProcess', 'void *', ['uint32', 'bool', 'uint32']);
    w.QueryFullProcessImageNameW = kernel32.func('__stdcall', 'QueryFullProcessImageNameW', 'bool', ['void *', 'uint32', 'void *', koffi.inout(koffi.pointer('uint32'))]);
    w.CloseHandle = kernel32.func('__stdcall', 'CloseHandle', 'bool', ['void *']);
    w.GetAsyncKeyState = user32.func('__stdcall', 'GetAsyncKeyState', 'int16', ['int32']);
    w.MapVirtualKeyW = user32.func('__stdcall', 'MapVirtualKeyW', 'uint32', ['uint32', 'uint32']);
    w.GetClipboardSequenceNumber = user32.func('__stdcall', 'GetClipboardSequenceNumber', 'uint32', []);
    // Para trazer uma janela nossa para a frente (o Windows bloqueia apps "de fundo" de pegar o foco)
    w.GetForegroundWindowI = user32.func('__stdcall', 'GetForegroundWindow', 'intptr', []);
    w.GetWindowThreadProcessIdI = user32.func('__stdcall', 'GetWindowThreadProcessId', 'uint32', ['intptr', 'void *']);
    w.AttachThreadInput = user32.func('__stdcall', 'AttachThreadInput', 'bool', ['uint32', 'uint32', 'bool']);
    w.SetForegroundWindowI = user32.func('__stdcall', 'SetForegroundWindow', 'bool', ['intptr']);
    w.BringWindowToTopI = user32.func('__stdcall', 'BringWindowToTop', 'bool', ['intptr']);
    w.GetCurrentThreadId = kernel32.func('__stdcall', 'GetCurrentThreadId', 'uint32', []);
    // 3 = jogo/app DirectX em tela cheia exclusiva
    // memória: ler quanto cada processo usa e devolver ao Windows o que está parado
    try {
      const psapi = koffi.load('psapi.dll');
      const PMC = koffi.struct('PROCESS_MEMORY_COUNTERS_EX', {
        cb: 'uint32', PageFaultCount: 'uint32', PeakWorkingSetSize: 'size_t', WorkingSetSize: 'size_t',
        QuotaPeakPagedPoolUsage: 'size_t', QuotaPagedPoolUsage: 'size_t', QuotaPeakNonPagedPoolUsage: 'size_t',
        QuotaNonPagedPoolUsage: 'size_t', PagefileUsage: 'size_t', PeakPagefileUsage: 'size_t', PrivateUsage: 'size_t',
      });
      w.PMC_SIZE = koffi.sizeof(PMC);
      w.GetProcessMemoryInfo = psapi.func('__stdcall', 'GetProcessMemoryInfo', 'bool', ['void *', koffi.inout(koffi.pointer(PMC)), 'uint32']);
      w.EmptyWorkingSet = psapi.func('__stdcall', 'EmptyWorkingSet', 'bool', ['void *']);
      // para saber se um app usa gráficos 3D (DirectX/Vulkan) — sinal de jogo
      w.EnumProcessModulesEx = psapi.func('__stdcall', 'EnumProcessModulesEx', 'bool', ['void *', 'void *', 'uint32', koffi.out(koffi.pointer('uint32')), 'uint32']);
      w.GetModuleBaseNameW = psapi.func('__stdcall', 'GetModuleBaseNameW', 'uint32', ['void *', 'uint64', 'void *', 'uint32']);
    } catch { /* sem leitura de memória */ }
    w.SHQueryUserNotificationState = shell32.func('__stdcall', 'SHQueryUserNotificationState', 'long', [koffi.out(koffi.pointer('int'))]);
    try {
      const dwm = koffi.load('dwmapi.dll');
      w.DwmGetWindowAttribute = dwm.func('__stdcall', 'DwmGetWindowAttribute', 'long',
        ['void *', 'uint32', koffi.out(koffi.pointer('uint32')), 'uint32']);
    } catch { /* sem DWM: ignora a checagem de janelas "invisíveis" */ }
    log('Detector de janelas (koffi) pronto');
    return true;
  } catch (erro) {
    log('Detector de janelas indisponível:', erro.message);
    w = null;
    return false;
  }
}

const vazio = () => ({ left: 0, top: 0, right: 0, bottom: 0 });

const WS_EX_TRANSPARENT = 0x20;
const WS_EX_TOOLWINDOW = 0x80;
const WS_EX_NOACTIVATE = 0x08000000;

function classe(h) {
  const buf = Buffer.alloc(512);
  const n = w.GetClassNameW(h, buf, 256);
  return buf.toString('utf16le', 0, Math.max(0, n) * 2);
}

// Título da janela (ex.: "WhatsApp - Google Chrome"), para exceções do modo discreto
function titulo(h) {
  try {
    const buf = Buffer.alloc(1024);
    const n = w.GetWindowTextW(h, buf, 512);
    return buf.toString('utf16le', 0, Math.max(0, n) * 2);
  } catch { return ''; }
}

function ehPropria(h) {
  return proprio && koffiRef.address(h) === proprio;
}

// Janela de app "de verdade", visível e não minimizada
function ehAppVisivel(h) {
  if (!h || ehPropria(h) || !w.IsWindowVisible(h) || w.IsIconic(h)) return false;
  const c = classe(h);
  if (PASSAGEIRAS.has(c) || AREA_DE_TRABALHO.has(c)) return false;
  const ex = w.GetWindowLongW(h, -20) >>> 0; // GWL_EXSTYLE
  if (ex & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT)) return false; // overlays, widgets
  if (w.DwmGetWindowAttribute) {
    const oculta = [0];
    if (w.DwmGetWindowAttribute(h, 14, oculta, 4) === 0 && oculta[0]) return false; // "cloaked" (apps da Store suspensos, outras áreas de trabalho)
  }
  const r = vazio();
  if (!w.GetWindowRect(h, r)) return false;
  return r.right - r.left > 50 && r.bottom - r.top > 50;
}

// Classifica uma janela: 'cheia' | 'maximizada' | 'normal' | 'outro-monitor'
function classificar(h) {
  const r = vazio();
  if (!w.GetWindowRect(h, r)) return 'normal';
  const mi = { cbSize: w.MONITORINFO_SIZE, rcMonitor: vazio(), rcWork: vazio(), dwFlags: 0 };
  if (!w.GetMonitorInfoW(w.MonitorFromWindow(h, 2), mi)) return 'normal';
  if ((mi.dwFlags & 1) === 0) return 'outro-monitor'; // a ilha fica no monitor principal
  const m = mi.rcMonitor;
  const t = mi.rcWork;
  if (r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom) return 'cheia';
  if (w.IsZoomed(h)) return 'maximizada';
  // Apps sem moldura que ocupam a área de trabalho inteira contam como maximizados
  const folga = 4;
  if (r.left <= t.left + folga && r.top <= t.top + folga && r.right >= t.right - folga && r.bottom >= t.bottom - folga) {
    return 'maximizada';
  }
  return 'normal';
}

// Caminho do .exe dono da janela. protegido = o processo não deixa nem ler o nome (anti-cheat).
const cacheExe = new Map();
function infoProcesso(h) {
  const chave = String(koffiRef.address(h));
  if (cacheExe.has(chave)) return cacheExe.get(chave);
  let info = { exe: '', protegido: false };
  try {
    const pid = [0];
    w.GetWindowThreadProcessId(h, pid);
    info.pid = pid[0] || 0;
    const proc = pid[0] ? w.OpenProcess(0x1000, false, pid[0]) : null; // PROCESS_QUERY_LIMITED_INFORMATION
    if (!proc) {
      info.protegido = true;
    } else {
      const buf = Buffer.alloc(2048);
      const tam = [1024];
      if (w.QueryFullProcessImageNameW(proc, 0, buf, tam)) info.exe = buf.toString('utf16le', 0, tam[0] * 2);
      w.CloseHandle(proc);
    }
  } catch { /* sem informação */ }
  if (cacheExe.size > 300) cacheExe.clear();
  cacheExe.set(chave, info);
  return info;
}

// O app carrega bibliotecas de jogo? DirectX 12/9 ou Vulkan já bastam; DirectX 11 é usado por muito
// programa comum, então só conta junto com leitura de controle (XInput/DirectInput/GameInput).
// Lê a lista de bibliotecas do processo uma vez (e de novo a cada 5 s enquanto der "não", porque o jogo
// abre a janela antes de carregar os gráficos). Só é chamado para app em tela cheia que ninguém reconheceu.
const DLL_3D_FORTE = new Set(['d3d12.dll', 'd3d9.dll', 'vulkan-1.dll']);
const DLL_CONTROLE = new Set(['xinput1_4.dll', 'xinput1_3.dll', 'xinput9_1_0.dll', 'dinput8.dll', 'gameinput.dll']);
const cache3D = new Map();
function usaGraficos3D(pid) {
  if (!w || !w.EnumProcessModulesEx || !pid) return false;
  const agora = Date.now();
  const c = cache3D.get(pid);
  if (c && (c.sim || agora - c.quando < 5000)) return c.sim;
  let sim = false;
  try {
    const proc = w.OpenProcess(0x0410, false, pid); // PROCESS_QUERY_INFORMATION | PROCESS_VM_READ
    if (proc) {
      const mods = Buffer.alloc(8 * 2048);
      const precisa = [0];
      if (w.EnumProcessModulesEx(proc, mods, mods.length, precisa, 3)) { // LIST_MODULES_ALL
        const n = Math.min(2048, Math.floor(precisa[0] / 8));
        const nome = Buffer.alloc(520);
        let d3d11 = false, controle = false;
        for (let i = 0; i < n && !sim; i++) {
          const len = w.GetModuleBaseNameW(proc, mods.readBigUInt64LE(i * 8), nome, 260);
          if (!len) continue;
          const nm = nome.toString('utf16le', 0, len * 2).toLowerCase();
          if (DLL_3D_FORTE.has(nm)) sim = true;
          else if (nm === 'd3d11.dll') d3d11 = true;
          else if (DLL_CONTROLE.has(nm)) controle = true;
          if (d3d11 && controle) sim = true;
        }
      }
      w.CloseHandle(proc);
    }
  } catch { /* sem acesso (anti-cheat): fica com as outras regras */ }
  if (cache3D.size > 200) cache3D.clear();
  cache3D.set(pid, { sim, quando: agora });
  return sim;
}

function telaCheiaExclusiva() {
  try {
    const estado = [0];
    if (w.SHQueryUserNotificationState(estado) === 0) return estado[0] === 3; // QUNS_RUNNING_D3D_FULL_SCREEN
  } catch { /* ignora */ }
  return false;
}

function resultado(modo, h) {
  const r = { modo, exe: '', protegido: false, d3d: telaCheiaExclusiva() };
  if (h && modo !== 'normal') Object.assign(r, infoProcesso(h), { titulo: titulo(h) });
  return r;
}

function estadoPrimeiroPlano() {
  if (!w) return { modo: 'normal', exe: '', protegido: false, d3d: false };

  // 1) Caso comum: o app em foco
  const fg = w.GetForegroundWindow();
  if (fg && AREA_DE_TRABALHO.has(classe(fg))) return resultado('normal');
  if (ehAppVisivel(fg)) {
    const estado = classificar(fg);
    if (estado !== 'outro-monitor') return resultado(estado, fg);
  }
  // Em tela cheia exclusiva, a janela do jogo às vezes nem aparece como "visível" para o Windows
  if (telaCheiaExclusiva()) return { modo: 'cheia', exe: '', protegido: false, d3d: true };

  // 2) Foco na barra de tarefas, menu Iniciar, janela minimizada...:
  //    percorre as janelas de cima para baixo e usa o primeiro app visível no monitor principal
  let h = w.GetTopWindow(null);
  for (let i = 0; h && i < 600; i++) {
    if (AREA_DE_TRABALHO.has(classe(h))) return resultado('normal');
    if (ehAppVisivel(h)) {
      const estado = classificar(h);
      if (estado !== 'outro-monitor') return resultado(estado, h);
    }
    h = w.GetWindow(h, 2); // GW_HWNDNEXT
  }
  return resultado('normal');
}

// Botão esquerdo do mouse apertado? (para não abrir a ilha enquanto você arrasta uma aba)
// Posição física da tecla (KeyboardEvent.code) -> código de varredura -> tecla virtual no layout atual
// (assim o "\|" ao lado do Shift do teclado ABNT2 funciona, mesmo o Electron não conhecendo)
const VARREDURA = {
  Backquote: 0x29, Minus: 0x0C, Equal: 0x0D, BracketLeft: 0x1A, BracketRight: 0x1B, Backslash: 0x2B,
  Semicolon: 0x27, Quote: 0x28, Comma: 0x33, Period: 0x34, Slash: 0x35, IntlBackslash: 0x56, IntlRo: 0x73,
  NumpadDecimal: 0x53, NumpadComma: 0x7E,
};
const posicaoConhecida = (codigo) => !!VARREDURA[codigo];
function vkDaPosicao(codigo) {
  const sc = VARREDURA[codigo];
  if (!w || !sc) return 0;
  try { return w.MapVirtualKeyW(sc, 1) || 0; } catch { return 0; } // 1 = MAPVK_VSC_TO_VK
}
// Número que o Windows aumenta a cada cópia: só lê a área de transferência quando ele muda (-1 = não sei)
function seqAreaTransferencia() {
  try { return w ? Number(w.GetClipboardSequenceNumber()) : -1; } catch { return -1; }
}
function teclaApertada(vk) {
  try { return !!w && (w.GetAsyncKeyState(vk) & 0x8000) !== 0; } catch { return false; }
}

/** Memória de um processo (MB): o que o Gerenciador de Tarefas mostra (conjunto de trabalho) e o privado */
function memoriaDoProcesso(pid) {
  if (!w?.GetProcessMemoryInfo || !pid) return null;
  const h = w.OpenProcess(0x1000 | 0x0010, false, pid); // QUERY_LIMITED_INFORMATION | VM_READ
  if (!h) return null;
  try {
    const c = { cb: w.PMC_SIZE };
    if (!w.GetProcessMemoryInfo(h, c, w.PMC_SIZE)) return null;
    return { ws: Math.round(Number(c.WorkingSetSize) / 1048576), privado: Math.round(Number(c.PrivateUsage) / 1048576) };
  } catch { return null; } finally { w.CloseHandle(h); }
}
/** Devolve ao Windows a memória parada dos processos (volta sozinha se for usada de novo) */
function aliviarMemoria(pids) {
  if (!w?.EmptyWorkingSet) return 0;
  let n = 0;
  for (const pid of pids) {
    const h = w.OpenProcess(0x0100 | 0x0400, false, pid); // SET_QUOTA | QUERY_INFORMATION
    if (!h) continue;
    try { if (w.EmptyWorkingSet(h)) n++; } catch { /* ignora */ } finally { w.CloseHandle(h); }
  }
  return n;
}

function botaoMouseApertado() {
  try { return !!w && (w.GetAsyncKeyState(0x01) & 0x8000) !== 0; } catch { return false; }
}

// Joga uma janela nossa para a frente com foco de teclado, mesmo com outro app em primeiro plano
// (liga por um instante a fila de entrada da nossa thread com a do app da frente).
function trazerParaFrente(handle) {
  if (!w || !w.SetForegroundWindowI || !handle) return false;
  try {
    const alvo = Number(handle.length >= 8 ? handle.readBigInt64LE(0) : handle.readInt32LE(0));
    const frente = w.GetForegroundWindowI();
    if (Number(frente) === alvo) return true;
    const nossa = w.GetCurrentThreadId();
    const dela = frente ? w.GetWindowThreadProcessIdI(frente, null) : 0;
    const ligou = dela && dela !== nossa ? w.AttachThreadInput(nossa, dela, true) : false;
    w.BringWindowToTopI(alvo);
    const ok = w.SetForegroundWindowI(alvo);
    if (ligou) w.AttachThreadInput(nossa, dela, false);
    return ok;
  } catch { return false; }
}

// Janela da frente agora (para devolver o foco ao jogo depois)
function janelaDaFrente() {
  try { return w?.GetForegroundWindowI ? Number(w.GetForegroundWindowI()) : 0; } catch { return 0; }
}
// Devolve o foco para uma janela (ex.: o jogo), do mesmo jeito que trazerParaFrente
function focarJanela(hwnd) {
  if (!w || !hwnd) return false;
  try {
    const frente = w.GetForegroundWindowI();
    const nossa = w.GetCurrentThreadId();
    const dela = frente ? w.GetWindowThreadProcessIdI(frente, null) : 0;
    const ligou = dela && dela !== nossa ? w.AttachThreadInput(nossa, dela, true) : false;
    const ok = w.SetForegroundWindowI(hwnd);
    if (ligou) w.AttachThreadInput(nossa, dela, false);
    return ok;
  } catch { return false; }
}

module.exports = {
  usaGraficos3D, iniciar, estadoPrimeiroPlano, telaCheiaExclusiva, memoriaDoProcesso, aliviarMemoria, botaoMouseApertado, vkDaPosicao, posicaoConhecida, teclaApertada, seqAreaTransferencia, trazerParaFrente, janelaDaFrente, focarJanela };
