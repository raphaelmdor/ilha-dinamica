// Ponte segura entre a interface e o processo principal
const { contextBridge, ipcRenderer, webUtils, webFrame } = require('electron');

const CANAIS = ['toque', 'sons', 'volapp', 'dispositivos', 'janela:reexibida', 'jogo:interagir', 'whisper:status', 'nivel', 'config', 'tela', 'midia', 'modelo:status', 'voz:ativar', 'cursor', 'modoApp', 'sistema', 'lancador:abrir', 'lancador:fechar', 'copiados', 'teclado:fim', 'painel:alternar',
  'osd', 'saida', 'download', 'privacidade', 'agendas:recarregar', 'atualizacao', 'atualizado', 'aviso:mostrar', 'janela:pausar', 'memoria:liberar'];

// Qualquer erro da interface vai para o ilha-log.txt
window.addEventListener('error', (e) => ipcRenderer.send('erro-interface', `${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => ipcRenderer.send('erro-interface', `Promessa: ${e.reason?.stack || e.reason}`));

contextBridge.exposeInMainWorld('ilhaAPI', {
  on(canal, callback) {
    if (!CANAIS.includes(canal)) return;
    ipcRenderer.on(canal, (_evento, dados) => callback(dados));
  },
  interativo: (sim) => ipcRenderer.send('interativo', !!sim),
  acao: (acao) => ipcRenderer.invoke('acao', acao),
  lerConfig: () => ipcRenderer.invoke('config:ler'),
  garantirModelo: () => ipcRenderer.invoke('modelo:garantir'),
  garantirWhisper: () => ipcRenderer.invoke('whisper:garantir'),
  sairDoJogo: () => ipcRenderer.send('jogo:sair'),
  listarAudio: () => ipcRenderer.send('audio:listar'),
  consultarSons: () => ipcRenderer.send('audio:sons'),
  diagChamada: (msg) => ipcRenderer.send('erro-interface', 'Chamada-diag: ' + String(msg)),
  definirAudio: (id) => ipcRenderer.send('audio:padrao', String(id)),
  diagClique: (msg) => ipcRenderer.send('diag:clique', String(msg)),
  diagSempre: (msg) => ipcRenderer.send('diag:sempre', String(msg)),
  // vigia de cliques: avisa o processo principal que um clique de verdade chegou, e onde a ilha está
  cliqueRecebido: () => ipcRenderer.send('clique:recebido'),
  logAbertura: (msg) => ipcRenderer.send('diag:abertura', String(msg)),
  areaIlha: (r) => ipcRenderer.send('ilha:area', r),
  prepararWhisper: () => ipcRenderer.send('whisper:preparar'),
  logVoz: (msg) => ipcRenderer.send('voz:log', String(msg)),
  // solta da memória o que a tela não usa mais (ex.: capas de músicas anteriores)
  liberarMemoria: () => { try { webFrame.clearCache(); } catch { /* ignora */ } },
  transcrever: (wav) => ipcRenderer.invoke('voz:transcrever', wav),
  vozFim: () => ipcRenderer.send('voz:fim'),
  buscar: (texto) => ipcRenderer.invoke('lancador:buscar', texto),
  executarBusca: (id) => ipcRenderer.invoke('lancador:executar', id),
  iconeArquivo: (caminho) => ipcRenderer.invoke('lancador:icone', caminho),
  fecharBusca: () => ipcRenderer.send('lancador:fechar'),
  sistema: (cmd) => ipcRenderer.send('sistema', cmd),
  alternarTema: () => ipcRenderer.invoke('tema:alternar'),
  teclado: (sim) => ipcRenderer.send('teclado', !!sim),
  lerDados: () => ipcRenderer.invoke('dados:ler'),
  salvarDados: (chave, valor) => ipcRenderer.invoke('dados:salvar', chave, valor),
  clima: () => ipcRenderer.invoke('clima'),
  recursos: () => ipcRenderer.invoke('recursos'),
  copiar: (texto) => ipcRenderer.send('copiar', texto),
  limparCopiados: () => ipcRenderer.send('copiados:limpar'),
  abrirConfiguracoes: () => ipcRenderer.send('configuracoes:abrir'),
  salvarConfig: (parcial) => ipcRenderer.invoke('config:salvar', parcial),
  configPadrao: () => ipcRenderer.invoke('config:padrao'),
  agendas: () => ipcRenderer.invoke('agendas'),
  listarApps: () => ipcRenderer.invoke('apps:listar'),
  silenciarFoco: (sim) => ipcRenderer.send('foco:silenciar', !!sim),
  atualizarAgora: () => ipcRenderer.send('atualizar:agora'),
  arrastar: (caminho) => ipcRenderer.send('arrastar', caminho),
  // caminho real de um arquivo solto na ilha (arrastado do Explorador)
  caminhoDoArquivo: (arquivo) => { try { return webUtils.getPathForFile(arquivo); } catch { return ''; } },
});
