## Novidades da 5.16.1: ilha bem mais leve, com o mesmo visual

- **Placa de vídeo descansando:** com a ilha parada, a respiração do mascote, o respiro dos dois-pontos e o fio do minuto faziam a placa redesenhar a ilha 60 vezes por segundo. Agora as três animações andam juntas, no mesmo compasso de 0,1 s, e a placa redesenha cerca de 12 vezes por segundo. São uns 75% menos quadros, com cada passo menor que 0,1 pixel: o visual é o mesmo.
- **Nada animando escondido:** as partes da ilha que não estão na tela (painel fechado, tela de "ouvindo"…) ficam com as animações congeladas, e os olhinhos delas param de piscar e de seguir o mouse até aparecerem.
- **Menos programas abertos em segundo plano:**
  - A lista de apps (PowerShell) e de arquivos era refeita a cada 10 e 15 min, o dia todo. Agora só é refeita quando você usa a busca e ela está velha.
  - A lista de jogos do Game Bar só é relida quando aparece em tela cheia um app que a ilha não conhece.
- **Sem corretor ortográfico** carregado na memória.
