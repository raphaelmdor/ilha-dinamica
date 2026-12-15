// Interpreta a frase reconhecida e devolve uma intenção.
// Funciona com texto livre: procura palavras-chave, não frases exatas.

export function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const UNIDADES = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
  catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17,
  dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40,
  cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, meia: 0.5, meio: 0.5,
};

// "vinte e cinco" -> 25, "12" -> 12, "uma e meia" -> 1.5
export function lerNumero(palavras) {
  let total = null;
  for (const p of palavras) {
    if (/^\d+$/.test(p)) { total = (total || 0) + Number(p); continue; }
    if (p === 'e' && total !== null) continue;
    if (p in UNIDADES) { total = (total || 0) + UNIDADES[p]; continue; }
    if (total !== null) break;
  }
  return total;
}

const UNIDADES_TEMPO = [
  { re: /^(segundo|segundos|seg)$/, fator: 1 },
  { re: /^(minuto|minutos|min)$/, fator: 60 },
  { re: /^(hora|horas)$/, fator: 3600 },
];

// "cinco minutos e trinta segundos" -> 330
export function lerDuracao(texto) {
  const palavras = texto.split(' ');
  let total = 0;
  let numero = [];
  let ultimoFator = 0;
  for (const p of palavras) {
    const unidade = UNIDADES_TEMPO.find((u) => u.re.test(p));
    if (unidade) {
      const n = lerNumero(numero);
      total += (n === null ? 1 : n) * unidade.fator;
      ultimoFator = unidade.fator;
      numero = [];
    } else if ((p === 'meia' || p === 'meio') && ultimoFator && numero.every((x) => x === 'e')) {
      total += ultimoFator / 2; // "uma hora e meia"
      ultimoFator = 0;
      numero = [];
    } else if (/^\d+$/.test(p) || p in UNIDADES || p === 'e') {
      numero.push(p);
    } else {
      numero = [];
    }
  }
  return total > 0 ? Math.round(total) : null;
}

const APPS = [
  ['gerenciador de tarefas', 'gerenciador de tarefas'],
  ['bloco de notas', 'bloco de notas'],
  ['calculadora', 'calculadora'],
  ['explorador', 'explorador'],
  ['arquivos', 'arquivos'],
  ['pastas', 'pastas'],
  ['configuracoes', 'configuracoes'],
  ['configuracao', 'configuracoes'],
  ['terminal', 'terminal'],
  ['paint', 'paint'],
  ['spotify', 'spotify'],
  ['whatsapp', 'whatsapp'],
  ['navegador', 'navegador'],
  ['internet', 'navegador'],
  ['google', 'navegador'],
  ['chrome', 'chrome'],
  ['edge', 'edge'],
  ['youtube', 'youtube'],
  ['email', 'email'],
  ['notas', 'notas'],
];

const tem = (t, ...termos) => termos.some((x) => new RegExp(`(^| )${x}( |$)`).test(t));

/**
 * @returns {{tipo: string, [k: string]: any} | null}
 */
export function interpretar(frase) {
  const t = normalizar(frase);
  if (!t) return null;
  let m;

  // "Claude, ..." / "pergunta pro Claude ..." -> abre o app Claude com a pergunta
  const mc = t.match(/^(?:(?:pergunta|pergunte|perguntar|fala|fale|manda|mande|abre o|abrir o) (?:pro|para o|pra o|ao|no|o) )?(?:claude|cloud|clode|claudio|clau) (?:que |se )?(.+)$/);
  if (mc) {
    // devolve o texto original (com acentos), sem as palavras do gatilho
    const n = t.split(' ').length - mc[1].split(' ').length;
    return { tipo: 'claude', texto: String(frase).trim().split(/\s+/).slice(n).join(' ') };
  }

  // Ajuda
  if (tem(t, 'ajuda', 'o que voce faz', 'comandos')) return { tipo: 'ajuda' };

  // Timer
  if (tem(t, 'cancelar timer', 'cancela timer', 'parar timer', 'cancelar temporizador', 'cancelar alarme')) {
    return { tipo: 'timer-cancelar' };
  }
  if (tem(t, 'timer', 'temporizador', 'cronometro', 'alarme', 'me avisa', 'me avise', 'contagem')) {
    const segundos = lerDuracao(t);
    return segundos ? { tipo: 'timer', segundos } : { tipo: 'nao-entendi', dica: 'Diga, por exemplo: "timer de cinco minutos"' };
  }

  // Produtividade
  m = String(frase).trim().match(/^(?:nova tarefa|adicionar tarefa|adiciona tarefa|tarefa|lembrar de|me lembra de)\s+(.+)$/i);
  if (m) return { tipo: 'tarefa', texto: m[1] };
  m = String(frase).trim().match(/^(?:anotar|anota|anote|nota)\s+(?:que\s+)?(.+)$/i);
  if (m) return { tipo: 'nota', texto: m[1] };
  m = String(frase).trim().match(/^(?:marcar|marca|agendar|agenda|compromisso)\s+(?:às\s+|as\s+)?(.+)$/i);
  if (m) {
    let resto = m[1].trim();
    // "quinze horas e trinta reunião" / "15 horas reunião" -> "15:30 reunião"
    const p = resto.split(/\s+/);
    const iHora = p.findIndex((w) => /^horas?$/i.test(w));
    if (iHora > 0) {
      const h = lerNumero(p.slice(0, iHora).map((w) => normalizar(w)));
      let k = iHora + 1;
      let min = 0;
      if (p[k] === 'e') {
        const fim = p.findIndex((w, j) => j > k && !(normalizar(w) in UNIDADES) && w !== 'e' && !/^\d+$/.test(w));
        const n = lerNumero(p.slice(k + 1, fim < 0 ? p.length : fim).map((w) => normalizar(w)));
        if (n !== null) { min = n === 0.5 ? 30 : n; k = fim < 0 ? p.length : fim; }
      }
      if (h !== null && h < 24) resto = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')} ${p.slice(k).join(' ')}`;
    }
    if (/^\d{1,2}([:h]\d{0,2})?\s/.test(resto)) return { tipo: 'evento', texto: resto };
  }
  if (/^(comecar|iniciar|inicia|começa|pausar|parar)? ?(o )?(foco|pomodoro)$/.test(t) || tem(t, 'modo foco', 'comecar foco', 'iniciar pomodoro')) return { tipo: 'foco' };
  const widgetsVoz = { agenda: 'agenda', calendario: 'agenda', tarefas: 'tarefas', clima: 'clima', tempo: 'clima', notas: 'notas', sistema: 'sistema', copiados: 'clipboard', favoritos: 'dock', bandeja: 'bandeja' };
  m = t.match(/^(?:abrir|abre|mostrar|mostra|ver)\s+(?:a |o |as |os )?(agenda|calendario|tarefas|clima|tempo|notas|sistema|copiados|favoritos|bandeja)$/);
  if (m) return { tipo: 'widget', nome: widgetsVoz[m[1]] };

  // Barra de busca
  if (tem(t, 'abrir busca', 'abre a busca', 'buscar no computador', 'procurar no computador')) return { tipo: 'busca' };

  // Pesquisas (texto livre depois do verbo)
  m = t.match(/(?:^| )(?:tocar|toca|toque|colocar|coloca|coloque) (.+?) no youtube$/);
  if (m) return { tipo: 'youtube', termo: m[1] };
  // Abrir apps (antes das pesquisas: "abrir o google chrome" não é pesquisar)
  m = t.match(/^(?:(?:por favor|ilha) )?(?:abrir|abre|abra|abri|iniciar|inicia|inicie|executar|executa|execute) (?:o |a |os |as )?(.+)$/);
  if (m) {
    const resto = m[1];
    const achado = APPS.find(([chave]) => resto.includes(chave));
    // "google chrome", "microsoft edge"...: o nome inteiro do app instalado vale mais que a palavra solta
    if (achado && !/chrome|crome|edge/.test(resto)) return { tipo: 'abrir', app: achado[1] };
    if (/chrome|crome|crom\b/.test(resto)) return { tipo: 'abrir', app: 'chrome' };
    if (/\bedge\b|\bedi\b/.test(resto)) return { tipo: 'abrir', app: 'edge' };
    if (achado) return { tipo: 'abrir', app: achado[1] };
    // qualquer outro: procura entre os apps instalados (com tolerância a erro de pronúncia)
    return { tipo: 'abrir-instalado', nome: resto };
  }

  m = t.match(/(?:^| )(?:pesquisar|pesquisa|pesquise|procurar|procura|procure|buscar|busca|busque|google) (?:por |sobre )?(.+)$/);
  if (m) return { tipo: 'pesquisar', termo: m[1] };

  // Microfone: volume e mudo
  if (/(^| )(microfone|mic)( |$)/.test(t)) {
    if (tem(t, 'desmutar', 'desmuta', 'desmute', 'ligar o microfone', 'liga o microfone', 'ativar o microfone', 'ativa o microfone', 'tirar do mudo', 'tira do mudo')) return { tipo: 'sistema', id: 'micmudo', valor: 'off' };
    if (tem(t, 'mutar', 'muta', 'mute', 'silenciar', 'silencia', 'desligar o microfone', 'desliga o microfone', 'desativar', 'desativa', 'no mudo', 'mudo')) return { tipo: 'sistema', id: 'micmudo', valor: 'on' };
    const n = lerNumero(t.split(' '));
    const desce = tem(t, 'abaixa', 'abaixar', 'abaixe', 'diminui', 'diminuir', 'diminua', 'baixa', 'mais baixo');
    const sobe = tem(t, 'aumenta', 'aumentar', 'aumente', 'sobe', 'subir', 'mais alto');
    if (n !== null && n >= 0 && n <= 100 && !(desce || sobe)) return { tipo: 'sistema', id: 'micvol', valor: Math.round(n) };
    if (desce) return { tipo: 'sistema', id: 'micvol', valor: '-' + (n !== null && n >= 5 && n <= 100 ? Math.round(n) : 15) };
    if (sobe) return { tipo: 'sistema', id: 'micvol', valor: '+' + (n !== null && n >= 5 && n <= 100 ? Math.round(n) : 15) };
  }

  // Volume só da música (o app que está tocando), sem mexer no volume geral do PC
  const falaDaMusica = /(volume|som) d[ao] (musica|spotify|player|youtube)/.test(t)
    || /(abaix|aument|diminu|sobe|subi|desce|baix)\w* (a |o )?(musica|spotify)( |$)/.test(t)
    || /(^| )(musica|spotify) (mais )?(alta|baixa|alto|baixo)( |$)/.test(t)
    || /(^| )musica (em|no|para|a) \w/.test(t);
  if (falaDaMusica) {
    const n = lerNumero(t.split(' '));
    const desce = tem(t, 'abaixa', 'abaixar', 'abaixe', 'diminui', 'diminuir', 'diminua', 'desce', 'descer', 'baixa', 'baixo', 'mais baixa', 'mais baixo');
    const sobe = tem(t, 'aumenta', 'aumentar', 'aumente', 'sobe', 'subir', 'alta', 'alto', 'mais alta', 'mais alto');
    if (n !== null && n >= 0 && n <= 100 && !(desce || sobe)) return { tipo: 'sistema', id: 'volapp', valor: Math.round(n) };
    if (desce) return { tipo: 'sistema', id: 'volapp', valor: '-' + (n !== null && n >= 5 && n <= 100 ? Math.round(n) : 15) };
    if (sobe) return { tipo: 'sistema', id: 'volapp', valor: '+' + (n !== null && n >= 5 && n <= 100 ? Math.round(n) : 15) };
  }

  // Controles do sistema
  m = t.match(/(?:^| )(?:volume|som)(?: (?:em|para|no|a))? (.+)$/);
  if (m && !/(aumenta|abaixa|diminui|sobe|desce|mais|menos)/.test(t)) {
    const n = lerNumero(m[1].split(' '));
    if (n !== null && n >= 0 && n <= 100) return { tipo: 'sistema', id: 'vol', valor: Math.round(n) };
  }
  m = t.match(/(?:^| )brilho(?: (?:em|para|no|a))? (.+)$/);
  if (m) {
    const n = lerNumero(m[1].split(' '));
    if (n !== null && n >= 0 && n <= 100) return { tipo: 'sistema', id: 'brilho', valor: Math.round(n) };
  }
  const liga = /(^| )(ligar|liga|ligue|ativar|ativa|ative|conectar|conecta)( |$)/.test(t);
  const desliga = /(^| )(desligar|desliga|desligue|desativar|desativa|desative|desconectar|desconecta)( |$)/.test(t);
  if (tem(t, 'wifi', 'wi fi', 'internet sem fio') && (liga || desliga)) return { tipo: 'sistema', id: 'wifi', valor: desliga ? 'off' : 'on' };
  if (tem(t, 'bluetooth', 'blutufe', 'blue tooth') && (liga || desliga)) return { tipo: 'sistema', id: 'bt', valor: desliga ? 'off' : 'on' };
  if (tem(t, 'modo escuro', 'tema escuro', 'modo claro', 'tema claro', 'trocar tema', 'mudar tema')) return { tipo: 'sistema', id: 'tema' };

  // Volume
  if (tem(t, 'mudo', 'silenciar', 'silencio', 'desmutar', 'tirar do mudo', 'mutar')) {
    return { tipo: 'midia', cmd: 'mute' };
  }
  if (tem(t, 'volume', 'som', 'mais alto', 'mais baixo', 'aumenta', 'aumentar', 'abaixa', 'abaixar', 'diminui', 'diminuir')) {
    // Cada passo = 2% no Windows. "um pouco" não conta como número.
    const n = lerNumero(t.split(' '));
    const passos = n >= 2 ? Math.min(20, Math.round(n)) : 5;
    // "baixo" vem antes de "mais": senão "mais baixo" viraria aumentar
    if (tem(t, 'abaixa', 'abaixar', 'abaixe', 'diminui', 'diminuir', 'diminua', 'desce', 'descer', 'mais baixo', 'baixo', 'menos')) {
      return { tipo: 'midia', cmd: 'voldown', vezes: passos };
    }
    if (tem(t, 'aumenta', 'aumentar', 'aumente', 'sobe', 'subir', 'mais alto', 'alto', 'mais')) {
      return { tipo: 'midia', cmd: 'volup', vezes: passos };
    }
  }

  // Mídia
  if (tem(t, 'proxima', 'proximo', 'pular', 'pula', 'avancar', 'avanca', 'passar', 'passa')) {
    return { tipo: 'midia', cmd: 'next' };
  }
  if (tem(t, 'anterior', 'voltar musica', 'volta musica', 'musica anterior', 'voltar')) {
    return { tipo: 'midia', cmd: 'prev' };
  }
  if (tem(t, 'pausar', 'pausa', 'pause', 'parar', 'para', 'continuar', 'continua', 'retomar', 'play', 'tocar', 'toca', 'despausar', 'soltar')) {
    return { tipo: 'midia', cmd: 'toggle' };
  }

  // Informações
  if (tem(t, 'que horas', 'horas sao', 'hora e', 'horario')) return { tipo: 'hora' };
  if (tem(t, 'que dia', 'data', 'dia e hoje', 'dia de hoje')) return { tipo: 'data' };
  if (tem(t, 'bateria', 'carga')) return { tipo: 'bateria' };
  if (tem(t, 'o que esta tocando', 'que musica', 'qual musica', 'quem canta')) return { tipo: 'tocando' };

  // Sistema
  if (tem(t, 'bloquear', 'bloqueia', 'bloqueie', 'trancar')) return { tipo: 'bloquear' };
  if (tem(t, 'print', 'captura', 'capturar', 'recortar', 'recorte', 'printar')) return { tipo: 'captura' };
  if (tem(t, 'esconder', 'esconde', 'sumir', 'some')) return { tipo: 'esconder' };
  if (tem(t, 'cancelar', 'cancela', 'nada', 'deixa', 'esquece')) return { tipo: 'cancelar' };

  // Último recurso: palavras "parecidas" com os comandos de mídia ("passarmos", "pulei", "pausei"...)
  const palavras = t.split(' ');
  const comeca = (...raizes) => palavras.some((p) => raizes.some((r) => p.startsWith(r)));
  if (palavras.length <= 4) {
    if (comeca('pass', 'pul', 'avanc', 'proxim', 'seguint', 'skip', 'next')) return { tipo: 'midia', cmd: 'next' };
    if (comeca('anterio', 'previous', 'back') || (comeca('volt') && comeca('music', 'faix'))) return { tipo: 'midia', cmd: 'prev' };
    if (comeca('paus', 'despaus', 'play', 'retom', 'continu', 'resum')) return { tipo: 'midia', cmd: 'toggle' };
    if (comeca('mut', 'silenc')) return { tipo: 'midia', cmd: 'mute' };
  }

  return { tipo: 'nao-entendi' };
}

/** A frase de comando conhecida mais parecida (pelo som) com o que foi ouvido, ou null */
export function fraseMaisParecida(texto, frases, minimo = 0.78) {
  const alvo = soar(texto);
  if (alvo.length < 3) return null;
  let melhor = null;
  for (const f of frases || []) {
    const s = soar(f);
    if (Math.abs(s.length - alvo.length) > Math.max(4, alvo.length * 0.5)) continue;
    const nota = parecido(alvo, s);
    if (!melhor || nota > melhor.nota) melhor = { frase: f, nota };
  }
  return melhor && melhor.nota >= minimo ? melhor.frase : null;
}

/** Os dois reconhecedores entenderam o mesmo comando? (aí dá para executar na hora, sem esperar o Whisper) */
const FECHADOS = new Set(['midia', 'sistema', 'abrir', 'abrir-instalado', 'widget', 'hora', 'data', 'bateria', 'tocando',
  'bloquear', 'captura', 'esconder', 'cancelar', 'foco', 'timer-cancelar', 'busca', 'ajuda']);
export function mesmoComando(a, b) {
  if (!a || !b || a.tipo !== b.tipo || !FECHADOS.has(a.tipo)) return false;
  const chave = (x) => JSON.stringify({ ...x, nome: x.nome ? normalizar(x.nome) : undefined, vezes: undefined });
  return chave(a) === chave(b);
}

export const LISTA_AJUDA = [
  'pausar / continuar / próxima / anterior',
  'aumentar volume · abaixar volume · mudo',
  'timer de cinco minutos · cancelar timer',
  'que horas são · que dia é hoje · bateria',
  'abrir calculadora / navegador / spotify…',
  'pesquisar receita de bolo',
  'tocar lo-fi no youtube',
  'bloquear computador · tirar print',
  'volume em cinquenta · brilho setenta',
  'volume da música trinta · abaixa a música',
  'microfone em setenta · silenciar o microfone',
  'ligar wi-fi · desligar bluetooth · modo escuro',
  'nova tarefa comprar pão · anotar ligar pro João',
  'marcar 14:30 dentista · começar foco · abrir agenda',
  'Claude, como fazer arroz soltinho',
];

// ---------------------------------------------------------------------------
// Ajuda ao reconhecimento: frases que o 2º reconhecedor (limitado) conhece
// ---------------------------------------------------------------------------
const NUMEROS_FALADOS = ['zero', 'dez', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa', 'cem',
  'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'quinze', 'vinte e cinco', 'setenta e cinco'];
const COMANDOS_FIXOS = [
  'pausar', 'pausa', 'continuar', 'tocar', 'proxima', 'proxima musica', 'pular', 'anterior', 'musica anterior', 'voltar musica',
  'abaixar a musica', 'abaixa a musica', 'aumentar a musica', 'aumenta a musica', 'volume da musica',
  'mutar o microfone', 'desmutar o microfone', 'volume do microfone', 'aumentar o microfone', 'abaixar o microfone',
  'aumentar volume', 'aumenta o volume', 'abaixar volume', 'abaixa o volume', 'diminuir volume', 'diminui o volume', 'mudo', 'silenciar', 'tirar do mudo',
  'ligar wifi', 'desligar wifi', 'ligar o wifi', 'desligar o wifi', 'ligar bluetooth', 'desligar bluetooth', 'ligar o bluetooth', 'desligar o bluetooth',
  'modo escuro', 'modo claro', 'trocar tema', 'que horas sao', 'que dia e hoje', 'bateria', 'o que esta tocando',
  'bloquear computador', 'bloquear o computador', 'tirar print', 'esconder', 'cancelar', 'ajuda', 'cancelar timer',
  'comecar foco', 'iniciar foco', 'parar foco', 'iniciar pomodoro', 'abrir busca',
  ...['agenda', 'calendario', 'tarefas', 'clima', 'tempo', 'notas', 'sistema', 'copiados', 'favoritos', 'bandeja']
    .flatMap((w) => [`abrir ${w}`, `abrir a ${w}`, `abrir o ${w}`, `mostrar ${w}`]),
];
const VERBOS_ABRIR = ['abrir', 'abrir o', 'abrir a', 'abre o', 'abre a', 'abre', 'abra o', 'abra'];

/** Frases de comando + "abrir <app>" para cada app conhecido/instalado */
export function frasesDeComando(nomesApps = []) {
  const nomes = new Set(APPS.map(([chave]) => chave).concat('google chrome', 'microsoft edge'));
  for (const bruto of nomesApps) {
    const n = normalizar(bruto).replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
    if (n.length >= 2 && n.split(' ').length <= 4) nomes.add(n);
  }
  const frases = [...COMANDOS_FIXOS];
  for (const n of nomes) for (const v of VERBOS_ABRIR) frases.push(`${v} ${n}`);
  for (const pre of ['volume', 'volume em', 'brilho', 'brilho em', 'volume da musica']) for (const n of NUMEROS_FALADOS) frases.push(`${pre} ${n}`);
  for (const n of ['um', 'dois', 'tres', 'cinco', 'dez', 'quinze', 'vinte', 'trinta']) frases.push(`timer de ${n} minutos`, `timer de ${n} minuto`);
  return frases;
}

// Simplifica a "pronúncia" para comparar nomes ouvidos errado ("gugou crome" ~ "google chrome")
function soar(texto) {
  return normalizar(texto)
    // jeito brasileiro de falar nomes em inglês: "istim" = steam, "discordi" = discord, "aipad" = ipad
    .split(' ').map((p) => p.replace(/^[ie]s(?=[bcdfgkmnpqrtv])/, 's').replace(/([bcdfgkmnprt])i$/, '$1')).join(' ')
    .replace(/ea|ee/g, 'i')
    .replace(/ch|sh/g, 'x').replace(/ph/g, 'f').replace(/qu|k/g, 'c').replace(/w/g, 'u').replace(/y/g, 'i')
    .replace(/z/g, 's').replace(/h/g, '').replace(/ou/g, 'o').replace(/oo/g, 'u').replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, '');
}
function bigramas(s) {
  const b = new Map();
  for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); b.set(k, (b.get(k) || 0) + 1); }
  return b;
}
function parecido(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = bigramas(a); const B = bigramas(b);
  let comum = 0;
  for (const [k, n] of A) comum += Math.min(n, B.get(k) || 0);
  return (2 * comum) / (Math.max(1, a.length - 1) + Math.max(1, b.length - 1));
}

/** Acha o app instalado mais parecido com o nome falado (ou null) */
// Apelidos e jeitos de falar o nome dos apps
const APELIDOS = {
  zap: 'whatsapp', zapzap: 'whatsapp', 'zap zap': 'whatsapp', uatsap: 'whatsapp', wpp: 'whatsapp',
  insta: 'instagram', face: 'facebook', yt: 'youtube', 'you tube': 'youtube', iutubi: 'youtube',
  vscode: 'visual studio code', 'vs code': 'visual studio code', code: 'visual studio code',
  'gerenciador': 'gerenciador de tarefas', 'bloco': 'bloco de notas', 'explorer': 'explorador',
  'pubg': 'pubg', 'pub g': 'pubg', 'pubi g': 'pubg', 'pubiji': 'pubg', 'pabg': 'pubg',
};
export function acharApp(nomeFalado, apps) {
  const apelido = APELIDOS[normalizar(nomeFalado)];
  if (apelido) nomeFalado = apelido;
  const alvo = normalizar(nomeFalado);
  const som = soar(nomeFalado);
  let melhor = null;
  for (const a of apps || []) {
    const n = normalizar(a.nome);
    let nota = 0;
    if (n === alvo) nota = 2;
    else if (n.startsWith(alvo) || n.split(' ').some((p) => p === alvo)) nota = 1.5 - n.length / 200;
    else if (n.includes(alvo) && alvo.length >= 3) nota = 1.2 - n.length / 200;
    else nota = Math.max(parecido(som, soar(a.nome)), ...n.split(' ').filter((p) => p.length >= 4).map((p) => parecido(som, soar(p)) * 0.9));
    if (!melhor || nota > melhor.nota) melhor = { app: a, nota };
  }
  return melhor && melhor.nota >= 0.62 ? melhor.app : null;
}

/** Escolhe a melhor leitura entre o texto livre e o reconhecedor de comandos */
export function escolherIntencao(texto, alternativa) {
  const livre = interpretar(texto);
  const TEXTO_LIVRE = ['tarefa', 'nota', 'evento', 'pesquisar', 'youtube', 'claude', 'timer'];
  if (livre && TEXTO_LIVRE.includes(livre.tipo)) return { intencao: livre, frase: texto };
  const cmd = alternativa ? interpretar(alternativa) : null;
  if (cmd && cmd.tipo !== 'nao-entendi') return { intencao: cmd, frase: alternativa };
  return { intencao: livre, frase: texto };
}
