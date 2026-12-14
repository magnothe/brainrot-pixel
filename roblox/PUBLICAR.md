# Publicar o jogo e ligar as compras

Faça isto depois de testar no Studio ([COMO-TESTAR.md](COMO-TESTAR.md)).

## 1. Publicar (ainda privado)

1. No Studio, com o jogo aberto: **File → Publish to Roblox** → crie uma experiência nova.
2. Deixe **privada** por enquanto: só você entra.
3. Em **File → Game Settings → Security**, ligue **Enable Studio Access to API Services**. A partir daí o teste no
   Studio também salva o progresso.

Enquanto o jogo é testado no Studio, os recursos são infinitos. No publicado vale o saldo de verdade.

## 2. Criar os produtos em Robux

Abra https://create.roblox.com → seu jogo → **Monetization**. Há dois tipos:

**Passes** (compra única)

| Código | Nome | Robux |
|---|---|---|
| pass_gold | Passe Ouro em Dobro | 99 |
| pass_scroll | Passe Sábio | 79 |
| speed2 | Velocidade 2× | 25 |
| speed3 | Velocidade 3× | 49 |

**Developer Products** (podem ser comprados de novo)

| Código | Nome | Robux |
|---|---|---|
| starter | Kit do Novato | 49 |
| card30 | Cartão da Nonna | 99 |
| op_cappuccino | Cappuccino Assassino (Diamante) | 149 |
| op_tungtung | Tung Tung Tung Sahur (Arco-íris) | 249 |
| op_tralalero | Tralalero Tralala (Cósmico) | 399 |
| op_tralaleritos | Los Tralaleritos (Cósmico) | 499 |
| gems_1 a gems_5 | 100, 480, 1.100, 3.200 e 7.200 gemas | 19, 59, 119, 299, 599 |
| rgold_1 a rgold_4 | 8 mil, 40 mil, 100 mil e 320 mil de ouro | 19, 59, 119, 299 |

Copie o número (ID) de cada um para `src/shared/Data/RobuxIds.luau`, na linha do código, monte o jogo de novo
(`node tools/roblox/build_place.mjs`) e publique outra vez. Enquanto o número for 0, o botão diz "Em breve" e nada
é vendido. O preço cobrado é sempre o do painel: use os da tabela, que são os que aparecem na loja do jogo.

Passe já comprado no site do Roblox é entregue quando o jogador entra.

## 3. Antes de abrir para todo mundo

- Responda o questionário de conteúdo da experiência. Diga que há **itens aleatórios pagos**: gemas compradas com
  Robux podem virar invocação. As chances já aparecem no jogo, em Ver chances.
- Em país que proíbe isso, o jogo esconde sozinho tudo o que dá gemas ou invocações por Robux.
- Faça uma compra pequena de teste com o jogo publicado e confira se o item chegou.
- Entre pelo celular e confira os toques e o tamanho da tela.
- Os personagens são memes de terceiros. Se alguém reclamar de um, desligue-o em `src/shared/Data/HeroSwitch.luau`.
