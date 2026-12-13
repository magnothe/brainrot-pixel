# PROMPT — Brainrot Legends (versão web)

> Cole este arquivo inteiro no Claude Code, numa pasta nova, junto com a pasta `brainrot-legends-assets/` (sprites, retratos, `manifest.json` e `roster.json`).
> "Brainrot Legends" é um nome provisório.

---

Você vai criar do zero um jogo web chamado **Brainrot Legends**: um RPG idle/gacha de invocação com batalha automática e personagens pixel art de "Italian brainrot". O jogador invoca personagens, monta um time de 4 e vê o time lutar sozinho contra ondas de inimigos em dois modos: **História** (capítulos com mapas que mudam e enredo) e **Infinito** (farm automático num cenário fixo, com recompensas até offline). O gênero é comum (idle auto-battler gacha); a identidade visual, os nomes, os textos e o layout deste jogo têm que ser **próprios**, seguindo a direção de arte da seção 7. Não imite telas, logos nem textos de nenhum jogo existente.

## 0. Regras do projeto

- **Stack** (igual ao meu outro jogo, DOG WARS): React 19 + Vite 7, JavaScript (ESM), Node ≥ 22. A batalha roda num `<canvas>` com `imageSmoothingEnabled = false`. Menus e UI ficam em React por cima do canvas.
- **Save local primeiro:** na v1, todo o progresso vai para `localStorage`, com schema versionado (`saveVersion`) e migração. Deixe uma camada `storage/` isolada para trocar por Firebase depois.
- **Lógica pura separada da renderização:** toda a regra do jogo (stats, dano, gacha, ondas, recompensas) fica em `src/core/` como funções puras e dados em JSON, sem React nem DOM. Isso vai ser portado para Roblox/Luau depois, então nada de lógica dentro de componentes.
- **Aleatoriedade com seed:** use um RNG com seed injetado em todo lugar que sorteia (gacha, crítico, alvo), para os testes serem reproduzíveis.
- **Sem dinheiro real na v1.** Só moedas do jogo.
- **Git:** os commits saem só no meu nome. Não adicione `Co-Authored-By`, "Generated with Claude Code" nem nenhuma menção a IA em commits, PRs ou merges.
- **Faça por etapas** (seção 9). Ao fim de cada etapa, rode o jogo, confira e só então siga.

## 1. Assets (já prontos)

```
brainrot-legends-assets/
  manifest.json      # dados de animação de cada personagem com sprite
  roster.json        # os 48 personagens: número, id, nome, classe, raridade, status do sprite
  sprites/<id>.webp  # uma folha por personagem (também em .png)
  portraits/<id>.png # retrato para cards e UI (quando existe)
```

Copie para `public/assets/`.

**Formato da folha:** grade uniforme. Cada animação ocupa uma linha; cada quadro, uma célula de `cellW × cellH`. O personagem está centralizado e apoiado no chão da célula (`anchor: bottom-center`) e olha para a **direita**. Para o time inimigo, espelhe horizontalmente.

Exemplo de `manifest.json`:
```json
"tralalero": {
  "name": "Tralalero Tralala", "class": "Assassin",
  "sheet": "sprites/tralalero.webp", "cellW": 266, "cellH": 250,
  "anchor": "bottom-center", "facing": "right",
  "anims": {
    "idle":     {"row":0, "frames":6, "fps":6,  "loop":true},
    "walk":     {"row":1, "frames":6, "fps":10, "loop":true},
    "attack":   {"row":2, "frames":6, "fps":12, "loop":false},
    "ultimate": {"row":3, "frames":8, "fps":12, "loop":false},
    "hurt":     {"row":4, "frames":3, "fps":12, "loop":false},
    "death":    {"row":5, "frames":6, "fps":10, "loop":false},
    "victory":  {"row":6, "frames":2, "fps":6,  "loop":true},
    "summon":   {"row":7, "frames":6, "fps":10, "loop":false},
    "stun":     {"row":8, "frames":4, "fps":8,  "loop":true}
  },
  "missing": [],
  "portrait": "portraits/tralalero.png"
}
```

**Regras do renderizador de sprites:**
- Desenhe sempre com escala que mantenha os pixels nítidos (sem suavização). Na arena, cada personagem fica com uns 140–180 px de altura na tela.
- **Animações que faltam** (lista `missing`, como o `summon` e o `stun` do Bombardiro): use fallback em código. `summon` = idle aparecendo com fade + subida; `stun` = idle balançando para os lados. Nunca quebre por falta de animação.
- **Personagens sem sprite** (`sprites: "pendente"` no roster): mostre um placeholder, que é um card com a silhueta e o nome. Eles aparecem na coleção como "Em breve" e **não saem no gacha** até ganharem sprite. Personagens com `parcial` podem sair.
- **Hurt:** além da animação, pisque o sprite de branco por 1 quadro (flash em código).
- **Ultimate:** escureça levemente a tela, dê um zoom rápido no personagem e mostre o nome da ultimate em texto.

## 2. Modos de jogo

O jogo tem **dois modos**. O botão **Jogar** abre a escolha entre eles.

### 2.1 Modo Infinito (farm automático, tela principal)

- É a tela que abre ao entrar no jogo. O time luta sozinho contra **ondas infinitas**, cada vez mais fortes, com um **chefe a cada 5 ondas**. Se o time perder, volta 2 ondas e tenta de novo (sem tela de game over).
- **Cenário fixo:** um mapa só, parado no fundo, sem trocar de bioma. Use a **Arena da Piazza**: uma praça italiana à tarde, com fonte, varais de roupa e uma pizzaria ao fundo, com no máximo um parallax leve nas nuvens. Isso deixa o modo leve para rodar horas.
- Cada onda vencida dá ouro, XP e uma pequena chance de item. O recorde ("Melhor onda") fica salvo.
- **Idle:** fora do jogo, o time continua "lutando" na melhor onda e acumula ouro e XP (limite de 8 h). Ao voltar, aparece um baú com o total.
- Os inimigos são brainrots sorteados entre os já desbloqueados na História (mais os iniciais), com nível crescente e uma leve tinta escura. O chefe aparece 1,5× maior, com barra de HP grande no topo.

### 2.2 Modo História (mapas que mudam + enredo)

- **5 capítulos**, um por bioma, cada um com **10 fases** e um **mapa próprio** (fundo com 2–3 camadas de parallax):

| Capítulo | Bioma | Fundo | Chefe do capítulo |
|---|---|---|---|
| 1 | Praia Tralala | Areia, mar, guarda-sóis listrados | Tralalero Tralala |
| 2 | Floresta Sahur | Árvores com rosto, toras, lua | Tung Tung Tung Sahur |
| 3 | Piazza Cappuccino | Cafés, fonte, ruas de pedra | Cappuccino Assassino |
| 4 | Deserto Cacto | Dunas, cactos, sol forte | Il Cacto Hipopotamo |
| 5 | Céu Bombardiro | Nuvens, aviões, ilhas flutuantes | Bombardiro Crocodilo |

  Se algum chefe ainda não tiver sprite, use outro do mesmo bioma que tenha. A tabela fica em `src/core/data/story.json`.
- **Fase:** um número fixo de ondas (3 a 5), definido no JSON; a fase 10 é contra o chefe do capítulo. Vencer dá de 1 a 3 estrelas (3 = ninguém do time caiu). As recompensas da primeira vitória (gemas, pergaminhos, invocação grátis) são maiores que as das repetições.
- **Mapa do capítulo:** caminho ilustrado ligando os nós das 10 fases, com cadeado nas bloqueadas e estrelas nas vencidas. Uma tela de seleção de capítulos mostra o mapa-múndi com os 5 biomas; os ainda bloqueados ficam com névoa.
- **Enredo:** antes da fase 1, depois da fase 5 e depois do chefe, aparece um diálogo curto (3 a 6 falas) com retrato do personagem e caixa de texto que digita letra por letra. Pode pular. Falas em `src/i18n/pt.json`.
- **Premissa (original):** "O Grande Esquecimento". Um vírus chamado **Il Lag** está apagando os memes da internet; os brainrots corrompidos ficam com olhos vermelhos e lutam contra o jogador. A cada capítulo, você derrota o chefe corrompido, ele volta ao normal e entra para o seu lado (ganha o personagem ou fragmentos dele). No capítulo 5, revela-se quem está por trás do Il Lag (deixe um gancho para o capítulo 6).
- **Avançar na História** libera recursos: o capítulo 1 libera o Modo Infinito completo, o 2 libera a Loja, o 3 as Missões diárias, e assim por diante (tabela em `story.json`).
- **Inimigos corrompidos:** o mesmo sprite com uma camada de tinta roxa escura e olhos vermelhos piscando, feitos em código (shader de canvas ou composição), sem precisar de sprites novos.

### 2.3 Começo do jogo

O jogador começa com 3 invocações grátis e o Tung Tung Tung Sahur garantido. O tutorial é a fase 1-1 da História (com setas indicando Invocar e Time); depois disso o Modo Infinito fica rodando na tela principal.

Os fundos ficam em `public/assets/bg/<id>/` (camadas `sky.png`, `back.png`, `ground.png`; o Infinito usa `bg/piazza_arena/`) e o mapa-múndi em `public/assets/bg/worldmap.png`. **Se o arquivo não existir, use um fundo procedural feito em código.** Assim eu troco pelas artes finais depois sem mexer no código.

## 3. Personagens e stats

### 3.1 Classes (stats base no nível 1, raridade Comum)

| Classe | HP | ATK | DEF | VEL | Alcance | Comportamento |
|---|---|---|---|---|---|---|
| Tank | 1400 | 60 | 90 | 80 | corpo a corpo | Fica na frente; 20% de chance de provocar (atrai alvos por 2 s) |
| Bruiser | 1100 | 95 | 60 | 95 | corpo a corpo | Dano e vida equilibrados |
| Melee | 950 | 105 | 45 | 100 | corpo a corpo | Dano constante |
| Assassin | 750 | 135 | 30 | 125 | corpo a corpo | Ataca primeiro a linha de trás; 25% de crítico |
| Ranged | 700 | 115 | 30 | 105 | à distância | Projétil; ataca o inimigo mais próximo |
| Caster | 650 | 125 | 25 | 95 | à distância | Ataque em área (alvo + vizinho) |
| Support | 750 | 60 | 40 | 100 | à distância | Cura o aliado com menos vida; a ultimate dá escudo ao time |

- **Multiplicador de raridade** sobre HP/ATK/DEF: Comum 1.0 · Raro 1.25 · Épico 1.55 · Lendário 1.95 · Mítico 2.5
- **Nível** (máximo 60): +6% em HP/ATK/DEF por nível. Custo: `100 × nível^1.6` de ouro + Pergaminhos de XP.
- **Selos** (repetidos, de +0 a +5): +6% de HP/ATK por Selo (seção 3.4).
- **Poder** (número mostrado nos cards): `HP/10 + ATK×2 + DEF + VEL`; Poder do Time = soma dos 4.
- **Dano:** `ATK × (100 / (100 + DEF)) × variação aleatória (0.9–1.1)`. Crítico ×1.5
- Coloque tudo isso em `src/core/data/balance.json`, para eu poder ajustar sem mexer no código.

### 3.2 Energia e ultimate

A barra de energia vai de 0 a 100: ganha +20 por ataque e +10 por golpe recebido. Em 100, o personagem usa a ultimate (animação `ultimate`): 3× ATK no alvo, ou o efeito da classe (área do Caster, escudo do Support). Ultimates específicas por personagem ficam para depois; por enquanto o efeito é por classe.

### 3.3 Raridades do roster

O `roster.json` já traz a raridade de cada um (4 Míticos, 8 Lendários, 12 Épicos, 14 Raros, 10 Comuns). Use esse arquivo como fonte única da verdade.

Cada personagem tem um **Passivo** e um **Especial** (a ultimate), com nome próprio. Na v1, gere nomes divertidos em português no estilo brainrot (ex.: Tralalero: Especial "Tornado de Tênis"; Tung Tung: Especial "Tung Tung Tung!"; Bombardiro: Especial "Bombardeio Crocodilo") e guarde em `src/core/data/skills.json`.

### 3.4 Evolução

- **Nível:** sobe com Pergaminhos de XP (item) + ouro.
- **Repetidos:** cada cópia repetida vira **+1 Selo** (máximo +5; cada Selo dá +6% de HP/ATK). Depois do +5, a cópia vira Moedas de Brainrot (usadas na loja).
- **Despertar:** no nível 60, gasta gemas e materiais para desbloquear o nível 80 e trocar a moldura do card. Planejar o dado agora; implementar depois.

## 4. Invocação (gacha)

Abre como janela sobre a batalha (a luta continua por trás). Tem 3 abas:

1. **Destaque** — banner temporário com 2 personagens Lendários/Míticos em evidência, arte grande, contagem regressiva e chance aumentada para eles.
2. **Padrão** — todos os personagens com sprite pronto.
3. **Lista completa** — grade de cards de todos que podem sair, com as chances por raridade embaixo.

**Custos:** ×1 = 100 gemas · ×10 = 950 gemas (pelo menos 1 Épico garantido) · ×50 = 4.500 gemas.

**Chances:** Comum 55% · Raro 30% · Épico 11% · Lendário 3,5% · Mítico 0,5%. Botão "Ver chances" com a tabela completa.

**Garantia (pity):** barra "Mítico garantido em 150" que avança a cada invocação e zera quando sai um Mítico. Mais: Lendário ou melhor garantido a cada 50. O contador é compartilhado entre as abas.

**Invocação automática:** liga/desliga; continua invocando ×10 enquanto houver gemas e para quando sai Lendário ou melhor.

**Revelação:** cai uma **caixa de pizza** (ou um saco de café, um item temático, nunca um ovo nem um orbe), que treme e brilha na cor da raridade. Ao abrir, mostra um card grande com o sprite tocando `summon` e depois `idle`, o nome, as estrelas, o Especial e, se for repetido, "REPETIDO! +1 Selo". "Toque para continuar"; no ×10, um resumo final em grade. Botão de pular animação liberado desde o começo (não é item pago).

## 5. Batalha automática

- **Arena** (canvas 16:9): time do jogador à esquerda em 2 colunas (frente mais perto do centro, trás mais atrás), inimigos espelhados à direita. Fundo: no Infinito, a Arena da Piazza fixa; na História, o bioma do capítulo com parallax.
- Cada unidade age quando sua barra de ação enche (proporcional à VEL). Corpo a corpo anda até o alvo (`walk`), ataca (`attack`) e volta. À distância dispara um projétil em pixel art desenhado em código (cor por classe).
- **Alvo:** a frente inimiga primeiro; quando ela cai, a linha de trás. Assassinos vão direto na linha de trás.
- **Acima de cada unidade:** uma barra de HP fina e um número de HP pequeno. Números de dano saltam do alvo (normal branco, crítico amarelo maior, cura verde com "+").
- **Controles** (canto superior, ver seção 7): Pausar, velocidade 1×/2×/3× (cicla) e Ultimate automática liga/desliga. Com a automática desligada, a ultimate é ativada tocando no card do herói quando a energia está cheia.
- **Testes:** a simulação (`core/battle.js`) roda sem canvas, quadro a quadro, com testes no Vitest; o mesmo seed dá o mesmo resultado.

## 6. Itens e inventário (v1 enxuta)

- **Moedas:** Ouro, Gemas e Moedas de Brainrot (da troca de repetidos).
- **Itens v1:** Pergaminho de XP (P/M/G), Fatia de Pizza (cura instantânea fora de batalha, cosmético na v1) e Chave de Raid (para a v2).
- **Tela de Inventário:** abas Tudo / Consumíveis / Materiais, grade de itens com quantidade, e painel de detalhes à direita (ícone grande, raridade, descrição, "Onde conseguir").
- Pets, guilda e PvP ficam fora da v1; deixe os botões com cadeado ("Em breve").

## 7. Direção de arte e UI (identidade própria)

**Tema:** "Itália pixel art de desenho animado". Nada de painel roxo/azul-marinho com título dourado. O visual é quente e italiano:
- **Painéis:** cor de pergaminho/creme (`#F3E3C3`) com borda grossa **terracota** (`#B5532D`) de 3 px, sombra pixel dura embaixo e cantos chanfrados de 2 px.
- **Faixa de título das janelas:** listras verde-branco-vermelho (bandeira italiana) com texto branco de contorno preto.
- **Botões:** principal verde-manjericão (`#4E9A3F`), perigo vermelho-tomate (`#D8402F`), neutro azul-água (`#3F8FB5`); estado pressionado desce 2 px.
- **Fundo das telas cheias:** toalha xadrez vermelha e branca bem escurecida, para destacar o painel.
- **Cores de raridade:** Comum cinza-pedra, Raro azul-água, Épico roxo-uva, Lendário dourado-limoncello, Mítico arco-íris animado (gradiente pixelado andando).
- **Raridade em estrelas:** Comum 1★, Raro 2★, Épico 3★, Lendário 4★, Mítico 5★ arco-íris.
- **Fonte:** uma pixel gratuita e legível ("Pixelify Sans" para títulos e "Silkscreen" ou "VT323" para números). Tudo em pt-BR, com textos em `src/i18n/pt.json` para traduzir depois.
- **Ícones:** desenhados em pixel art próprios (SVG ou canvas): fatia de pizza, xícara de café, tomate, chave, pergaminho. Nada de emoji.

### 7.1 Layout da tela principal (batalha)

```
┌──────────────────────────────────────────────────────────────────┐
│ [Nv 8 ███░ XP]   ┌───── ONDA 37 ─────┐   [🪙 12.400] [💎 860 +] │
│                  │ Recorde 36 · Chefe em 3 │                        │
│ [⏸] [2×] [AUTO]  └─────────────────┘                  [⚙]      │
│                                                                  │
│      (arena: time à esquerda × inimigos à direita)        [MENU]│
│                                                           [Heróis]│
│                                                           [Bolsa]│
│                                                           [Jogar]│
│                                                           [Loja] │
│ [baú idle]                                                       │
│ ┌────────┐┌────────┐┌────────┐┌────────┐          ┌──────────┐   │
│ │retrato │ │retrato │ │retrato │ │retrato │         │ INVOCAR  │  │
│ │HP ████ │ │HP ███  │ │HP ████ │ │HP █    │         │(caixa de │  │
│ │EN ██   │ │EN ████ │ │EN █    │ │EN ███  │         │  pizza)  │  │
│ └────────┘└────────┘└────────┘└────────┘          └──────────┘   │
└──────────────────────────────────────────────────────────────────┘
```

Diferenças propositais em relação ao padrão do gênero: **menu lateral na DIREITA**, contador de onda num cartaz de madeira pendurado (não numa caixa), controles de velocidade num "rádio" pequeno à esquerda, e cards dos heróis embaixo com a **barra de energia em forma de fatia de pizza** que vai se completando (a ultimate acende quando a pizza fecha). O botão Invocar é uma caixa de pizza que pisca quando há invocação grátis.

### 7.2 Outras telas

1. **Heróis:** à esquerda, as 4 vagas do time (Frente Esq., Frente Dir., Trás Esq., Trás Dir.) e o **Poder do Time**; embaixo, a grade de todos os heróis (busca, filtro de classe e raridade, ordenação), arrastar para a vaga. À direita, o detalhe: sprite animado (botões para ver cada animação), nível/60, classe, HP, ATK, DEF, VEL, Poder, Passivo, Especial, Selos (+0 a +5), botões Remover / Evoluir / Detalhes. 3 times salvos (abas 1/2/3).
2. **Coleção (aba dentro de Heróis):** os 48 em grade; os que você não tem aparecem como silhueta, e os pendentes como "Em breve".
3. **Invocar:** seção 4.
4. **Bolsa (inventário):** seção 6.
5. **Jogar:** escolha entre Infinito e História; a História abre o mapa-múndi e os mapas de capítulo (seção 2.2).
6. **Loja:** troca Moedas de Brainrot por Pergaminhos e por Selos de um herói em destaque do dia; gemas grátis diárias. Sem dinheiro real.
7. **Missões diárias:** 5 tarefas (vencer 20 ondas, invocar 1 vez, evoluir 1 herói...) que dão gemas.
8. **Configurações:** volume, idioma, qualidade (desliga parallax) e resetar o save.

Funciona em celular deitado (toque) e no PC (mouse). Base 1280×720 escalando com `min(scaleX, scaleY)` e fundo de toalha xadrez preenchendo as sobras.

## 8. Economia inicial

- **Começo:** 3 invocações grátis, 500 gemas e 1000 de ouro, com o Tung Tung garantido.
- **Onda vencida:** ouro `20 + 4 × onda`, XP do time `10 + 2 × onda`; chefe = 25 gemas + Pergaminho M.
- **Novo recorde de onda:** +5 gemas por onda nova.
- **Idle:** ouro/min = `3 × melhor onda`, com limite de 8 h.
- **História:** primeira vitória da fase = 30 gemas (chefe = 150 gemas + 1 invocação grátis); repetição = só ouro e XP.
- **Missões diárias:** ~150 gemas por dia ao todo.
- Todos esses números em `balance.json`.

## 9. Ordem de implementação

1. **Base:** projeto Vite + React, pastas (`src/core`, `src/render`, `src/ui`, `src/storage`, `src/i18n`), carregamento do `manifest.json` e do `roster.json`, e uma tela `/debug` que mostra cada personagem tocando cada animação (inclusive os fallbacks do Bombardiro).
2. **Kit de UI:** painel, faixa de título tricolor, botões, cards de herói com moldura por raridade e barra de pizza. Uma página `/ui-kit` mostrando todos.
3. **Batalha:** `core/battle.js` com testes, renderizador no canvas e ondas infinitas com chefe a cada 5. Time inicial: Tralalero + Tung Tung + Bombardiro.
4. **HUD da tela principal** (seção 7.1) e save local.
5. **Invocação:** `core/gacha.js` com testes de distribuição (100 mil sorteios batem com as chances) e de pity, mais a revelação com a caixa de pizza.
6. **Heróis, coleção e evolução.**
7. **Modo História:** `story.json`, mapa-múndi, mapa de capítulo, diálogos e inimigos corrompidos.
8. **Bolsa, loja, missões e idle.**
9. **Polimento:** sons em código (WebAudio), tremida de tela nos críticos e no chefe, partículas simples, e teste no celular.

Ao final de cada etapa, me diga o que testar e como rodar (`npm run dev`).
