# Dust Siege

FPS single-player de sobrevivência por ondas que roda direto no navegador (Three.js r147, sem build).
Cinco fases, do deserto inspirado em Dust II a uma base no Ártico, cada uma com chefe e inimigo especial próprios.

▶ **Jogar online:** `https://evandromassini.github.io/dust-siege/` (publicado automaticamente pelo GitHub Pages a cada push na branch `main`)

## Recursos

- Mapa com física própria (colisão AABB, rampas, degraus, plataformas) e iluminação/sombras em tempo real
- Texturas PBR (normal map), props e armas 3D
- 6 armas: pistola, SMG, fuzil, escopeta, sniper (com luneta) e lançador de foguetes; mira com botão direito
- Inimigos com IA: patrulha, investigação, combate, cobertura, flanco, percepção por visão e audição, pathfinding A*
- Dinheiro por abate, loja entre ondas (armas, melhorias, colete, granadas) e escolha de 1 entre 3 vantagens por onda
- Ondas em esquadrões de 3 a 5 inimigos, com tamanho e ritmo definidos pela dificuldade; parte da vida se recupera após alguns segundos sem dano
- Drops de vida e munição, corrida e granadas
- Objetivos opcionais nas ondas (defender ponto, acionar painéis, caçar alvo, buscar suprimentos) e sequência de abates com multiplicador
- Perfil com nível, 16 conquistas, equipamentos iniciais e visuais de arma; desafio do dia com regras sorteadas pela data (tudo salvo no navegador)
- Áudio posicional 3D (HRTF), reverb e sons de passos, recarga, dor e morte
- Música gerada por código que cresce com o combate e falas dos inimigos na voz em português do sistema
- Barris explosivos com reação em cadeia, fogo, fumaça e brilho (bloom); opção de gráficos baixos na tela inicial
- 4 dificuldades (Fácil, Normal, Difícil, Deus), recorde por dificuldade, pausa automática

## Fases

Cada fase tem cenário, recordes, inimigo especial e chefe próprios. O chefe aparece a cada 5 ondas.

| Fase | Inimigo especial | Chefe | Código |
|---|---|---|---|
| Cerco no Deserto | Sapador | Juggernaut | `js/map.js` |
| Porto Noturno | Escudeiro | Aríete | `js/harbor.js` |
| Metrô Abandonado | Detonador | Foguista | `js/metro.js` |
| Base no Ártico | Espectro | Nevasca | `js/arctic.js` |
| Refinaria | Incendiário | Incinerador | `js/refinery.js` |

## Inimigos

- **Soldado:** colete, mochila e rádio, com três variações de cabeça
- **Rusher:** jaqueta vermelha com capuz e máscara de caveira; avança para perto
- **Sniper:** camuflagem de folhagem; tiro longo e letal
- **Pesado:** armadura, foguetes e muita vida
- **Drone:** voa e metralha, a partir da onda 4
- **Cão-robô:** corre, salta e morde, a partir da onda 6

As roupas, armaduras e robôs são gerados por código no Blender e vestidos no corpo comum em tempo de execução (`js/gear.js`). Para refazer `assets/soldiers/gear.glb`:

```bash
blender --factory-startup -b --python-exit-code 3 --python tools/build_enemies.py
```

## Novidades desta versão

**Funcionalidades**

- Quatro fases novas, cinco chefes e cinco inimigos especiais
- Loja, vantagens, objetivos, sequência de abates, perfil com conquistas e desafio do dia
- Todos os inimigos remodelados; drone e cão-robô inéditos
- Ondas em esquadrões: no Normal, um esquadrão persegue por vez no começo (dois a partir da onda 8) e os outros cercam de longe
- Recuperação de vida: até 60% no Fácil, 50% no Normal e 35% no Difícil
- Brilho, fumaça, fogo, barris explosivos, música e vozes

**Correções**

- As ondas não chegam mais inteiras de uma vez, e um tiro não atrai mais todos os inimigos do mapa
- A câmera só treme com explosões a menos de 18 m, com menos força e sem saltos
- A área de acerto na cabeça agora coincide com a cabeça do inimigo
- Os inimigos seguram a arma na direção certa e com as duas mãos
- O inimigo vermelho não deforma mais ao se mover
- Os corpos não ficam mais alaranjados depois da morte

## Controles

WASD mover • Mouse mirar • Clique atirar • Botão direito mirar/luneta • R recarregar • Espaço pular •
Shift correr • C agachar • G granada • F acionar painel • Enter abrir a loja sem esperar o objetivo • M música •
1–6, Q e roda do mouse para trocar de arma • Esc libera o mouse (pausa).

## Como rodar localmente

O jogo precisa ser servido por HTTP (não abre direto por `file://`):

```bash
python -m http.server 8000     # na pasta do projeto
# abra http://localhost:8000/
```

Ou coloque a pasta no `htdocs` do XAMPP.

### Ambiente na nuvem (sem instalar nada)

- **GitHub Pages:** o workflow `.github/workflows/pages.yml` publica o jogo automaticamente. Na primeira vez, em _Settings → Pages_, escolha **Source: GitHub Actions** (se ainda não estiver).
- **GitHub Codespaces:** _Code → Codespaces → Create codespace_. O ambiente (`.devcontainer/`) sobe um servidor local e abre o jogo na porta 8000.

## Como foi feito

Projeto desenvolvido com apoio de modelos de IA:

- **qwen3.8:27b** (local, via agente OllamaPilot)
- **Grok 4.7**
- **Claude Sonnet 5.5**
- **Claude Opus 5.6** (via Claude Code): fases, inimigos, efeitos, progressão, ondas e correções desta versão
- **Qwen4 56B** (local, via OpenCode)

## Créditos e licenças

Veja [CREDITOS.md](CREDITOS.md). Os assets têm licenças próprias (CC0 / CC-BY 3.0 / CC-BY 4.0); respeite-as ao redistribuir.
