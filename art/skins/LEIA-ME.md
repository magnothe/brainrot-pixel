# Skins

São 6, só no Roblox e só visuais. Cada uma aparece como "Em breve" na loja até a arte dela estar pronta.

| Pasta | Brainrot | Skin | Fundo |
|---|---|---|---|
| `skin_tralalero` | `tralalero` | Tralalero Imperador Abissal | verde #00FF00 |
| `skin_tungtung` | `tungtung` | Tung Tung Samurai das Trevas | verde #00FF00 |
| `skin_bombardiro` | `bombardiro` | Bombardiro Dragão de Guerra | verde #00FF00 |
| `skin_cappuccino` | `cappuccino08` | Cappuccino Ninja Espectral | verde #00FF00 |
| `skin_ballerina` | `ballerina07` | Ballerina Rainha de Cristal | verde #00FF00 |
| `skin_brr` | `brr06` | Brr Brr Guardião Ancestral | magenta #FF00FF |

## Como fazer uma

1. Abra uma conversa nova no Gemini e anexe `art/sprites/<brainrot>.png` (a folha do original).
2. Mande o **prompt 1** com a descrição da skin. Repita até gostar: todas as outras imagens seguem esta.
3. Na mesma conversa, mande os prompts 2 a 6, um por vez.
4. Salve as imagens dos prompts 2 a 6 em `art/skins/<pasta>/` com estes nomes: `move.png`, `fight.png`, `react.png`,
   `spawn.png`, `retrato.png`.
5. Monte e envie:

       python tools/roblox/skin_art.py
       python tools/roblox/slice_art.py
       python tools/roblox/extra_art.py
       node tools/roblox/icons.mjs
       python tools/roblox/weapons_art.py      (só se já existir art/armas/folha.png)
       python tools/roblox/upload_art.py
       python tools/roblox/products.py         (cria a skin na loja de Robux)

Se faltar ou sobrar boneco numa linha, o primeiro comando diz em qual imagem, quantos achou e quantos eram. Peça só
aquela folha de novo. Faça uma skin inteira antes de começar as outras.

## Prompt 1: o visual

Troque `[DESCRIÇÃO]` por uma das descrições mais abaixo. Na `skin_brr`, troque também "verde puro #00FF00" por
"magenta puro #FF00FF" aqui e nos outros prompts.

```
A imagem anexa é a folha de animação do meu personagem de jogo. Crie uma skin lendária dele: o MESMO personagem, com o mesmo corpo, rosto, proporções, altura e estilo de pixel art (contorno escuro, pixels do mesmo tamanho), mas com roupa, cores e acessórios novos, com muita presença. Tem que dar para reconhecer quem é só pela silhueta.

SKIN: [DESCRIÇÃO]

Desenhe uma imagem só: o personagem de corpo inteiro, em pé, parado, virado para a DIREITA, centralizado, com espaço em volta. Fundo liso verde puro #00FF00, sem chão, sem sombra, sem texto, sem brilho borrado e sem partículas soltas. Essa cor de fundo não aparece no personagem.
```

Descrições:

```
Tralalero Imperador Abissal: tubarão de pele azul-marinho quase preta com rachaduras azul-ciano acesas pelo corpo, olhos ciano brilhantes, coroa dourada antiga de rei do mar com pérolas, ombreiras de coral negro e ouro, e os três tênis pretos com sola ciano acesa e detalhes dourados.
```
```
Tung Tung Samurai das Trevas: tronco de madeira carbonizada, quase preta, com rachaduras de brasa vermelha, olhos vermelhos acesos, capacete de samurai preto com chifres dourados, armadura japonesa preta e vermelha com cordões, capa curta rasgada, e o taco virou um taco de ferro preto com espinhos e runas vermelhas acesas.
```
```
Bombardiro Dragão de Guerra: crocodilo-avião com escamas vermelho-escuras e metal preto, chifres de dragão dourados na cabeça, olhos laranja acesos, asas do avião com recortes de asa de dragão e garras nas pontas, frestas de lava laranja na fuselagem, e a bomba virou um ovo de dragão de metal com rachaduras de fogo.
```
```
Cappuccino Ninja Espectral: copo de café ninja com corpo roxo-escuro, tampa preta com uma máscara de demônio oni branca presa na lateral, olhos violeta acesos, faixa e cachecol roxos rasgados nas pontas, manto curto de sombra, e as duas katanas com lâmina de energia violeta de borda dura.
```
```
Ballerina Rainha de Cristal: bailarina com cabeça de xícara de porcelana branca e rosa com veios de cristal, tiara alta de cristais, olhos rosa brilhantes, vestido e tutu feitos de lascas de cristal rosa e azul-gelo, luvas longas prateadas e sapatilhas de cristal.
```
```
Brr Brr Guardião Ancestral: macaco-árvore com corpo de madeira milenar cinza-escura e runas verdes acesas na casca, juba de folhas esmeralda com flores douradas, coroa de galhos em forma de chifres de cervo, olhos verdes brilhantes, ombreiras de pedra com musgo e pés enormes de raiz com anéis dourados.
```

## Prompt 2: salvar como `move.png`

```
Agora faça a folha de animação dessa mesma skin, idêntica à imagem que você acabou de criar: mesmas cores, acessórios e tamanho em todos os quadros.

Uma imagem na horizontal com 2 linhas:
LINHA 1, exatamente 6 quadros: parado, respirando de leve. O primeiro quadro é a pose em pé normal.
LINHA 2, exatamente 6 quadros: andando, um ciclo completo de passos.

REGRAS:
- Use as mesmas poses da folha original que anexei no começo, só com a skin nova.
- Sempre virado para a DIREITA.
- O personagem do mesmo tamanho em todos os quadros, com os pés na mesma altura dentro de cada linha.
- Espaço vazio largo entre um quadro e outro e entre as linhas. Nada encosta no vizinho, nem arma, nem capa, nem cauda.
- Nenhum pedaço solto longe do corpo.
- Fundo liso verde puro #00FF00, sem chão, sem sombra, sem grade, sem texto, sem números, sem brilho borrado.
```

## Prompt 3: salvar como `fight.png`

```
Próxima folha da mesma skin, com as mesmas REGRAS da folha anterior (mesmo tamanho, virado para a direita, espaço largo entre quadros, fundo verde puro #00FF00 liso, sem sombra e sem texto).

Uma imagem na horizontal com 2 linhas:
LINHA 1, exatamente 6 quadros: ataque. Começa na pose em pé, prepara, golpeia e volta.
LINHA 2, exatamente 8 quadros: golpe especial, mais exagerado e poderoso. Começa na pose em pé, carrega, ataca com tudo e volta.

Os efeitos do golpe ficam grudados no corpo ou na arma, com borda dura. Não desenhe inimigos.
```

## Prompt 4: salvar como `react.png`

```
Próxima folha da mesma skin, com as mesmas REGRAS.

Uma imagem na horizontal com 3 linhas:
LINHA 1, exatamente 3 quadros: levando um golpe.
LINHA 2, exatamente 6 quadros: caindo derrotado, até ficar deitado no chão com os olhos em X. Sem sangue.
LINHA 3, exatamente 2 quadros: comemorando a vitória. O primeiro é quase a pose em pé, o segundo é comemorando.
```

## Prompt 5: salvar como `spawn.png`

```
Próxima folha da mesma skin, com as mesmas REGRAS.

Uma imagem na horizontal com 2 linhas:
LINHA 1, exatamente 6 quadros: chegando em cena. Começa agachado e termina na pose em pé normal, que é o sexto quadro.
LINHA 2, exatamente 4 quadros: atordoado, tonto, balançando, com os olhos em espiral. Sem estrelas soltas em volta.
```

## Prompt 6: salvar como `retrato.png`

```
Agora um retrato dessa mesma skin para a carta do jogo: só a cabeça e os ombros, grande, com expressão confiante, virado um pouco para a direita, no mesmo pixel art. Um desenho só. Fundo liso verde puro #00FF00, sem moldura, sem texto e sem brilho borrado.
```
