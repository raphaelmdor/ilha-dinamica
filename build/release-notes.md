## Novidades da 5.15.5: vigia de cliques

- **A ilha se destrava sozinha:** às vezes, depois de entrar e sair de jogos, o Windows parava de entregar os cliques à ilha e só reiniciá-la resolvia. Agora o programa principal confere cada clique feito em cima da ilha:
  - Se 2 cliques seguidos não chegarem, ele refaz o modo de clique da janela na hora.
  - Se ainda assim continuar travada, ele recarrega a interface da ilha, o mesmo que reiniciar, só que sozinho e em menos de 1 segundo.
- Cada destravada fica registrada no log, para encontrarmos a causa de vez.
