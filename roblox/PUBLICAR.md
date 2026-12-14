# Publicar o jogo e ligar as compras

Faça isto depois de testar no Studio ([COMO-TESTAR.md](COMO-TESTAR.md)).

## 1. Publicar (ainda privado)

1. No Studio, com o jogo aberto: **File → Publish to Roblox** → crie uma experiência nova.
2. Deixe **privada** por enquanto: só você entra.
3. Em **File → Game Settings → Security**, ligue **Enable Studio Access to API Services**. A partir daí o teste no
   Studio também salva o progresso.

Enquanto o jogo é testado no Studio, os recursos são infinitos. No publicado vale o saldo de verdade.

## 2. Dar mais permissões à chave

1. Em https://create.roblox.com, abra o seu jogo. Copie o **Universe ID** e o **Place ID** (no menu "..." do jogo)
   para `ROBLOX_UNIVERSE_ID` e `ROBLOX_PLACE_ID`, no arquivo `roblox/.env`.
2. Em https://create.roblox.com/dashboard/credentials, edite a chave e acrescente, só para este jogo:
   - **Developer Products**: leitura e escrita
   - **Game Passes**: leitura e escrita
   - publicar a experiência (**universe:publish**)

## 3. Criar os produtos em Robux

    python tools/roblox/products.py --teste
    python tools/roblox/products.py

O primeiro só mostra a lista dos itens (passes, pacotes e skins com arte pronta), com nome e preço, e grava os ícones em `roblox/build/produtos`. O segundo
cria tudo no Roblox e anota os números em `src/shared/Data/RobuxIds.luau`. Pode rodar de novo sem repetir nada.

Para mudar um preço, altere `src/core/data/store.json`, rode `node tools/roblox/gen_data.mjs` e depois o segundo
comando. Não troque o nome dos itens no painel: é por ele que o script sabe o que já existe.

Enquanto um item não tem número, o botão dele diz "Em breve" e nada é vendido. Passe comprado no site do Roblox é
entregue quando o jogador entra.

## 4. Publicar de novo, sem abrir o Studio

    python tools/roblox/publish.py

Monta o jogo e publica. Serve para toda atualização daqui para a frente. Quem já está jogando continua na versão
antiga até o servidor dele reiniciar.

## 5. Antes de abrir para todo mundo

- Responda o questionário de conteúdo da experiência. Diga que há **itens aleatórios pagos**: gemas compradas com
  Robux podem virar invocação. As chances já aparecem no jogo, em Ver chances.
- Em país que proíbe isso, o jogo esconde sozinho tudo o que dá gemas ou invocações por Robux.
- Faça uma compra pequena de teste com o jogo publicado e confira se o item chegou.
- Entre pelo celular e confira os toques e o tamanho da tela.
- Os personagens são memes de terceiros. Se alguém reclamar de um, desligue-o em `src/shared/Data/HeroSwitch.luau`.
