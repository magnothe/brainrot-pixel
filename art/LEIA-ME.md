# Originais dos brainrots

PNG sem perda, em tamanho cheio: `sprites/` (folhas de animação) e `portraits/` (retratos).
Em `bg/` ficam os fundos das arenas e o mapa-múndi (2576×1449).
São a fonte para outras versões do jogo, como a do Roblox. Não são publicados no site.

A web usa as versões leves em `public/assets/`, geradas a partir daqui:

    python tools/web_sprites.py          # todos
    python tools/web_sprites.py los49    # só um
    python tools/web_sprites.py bg       # só os fundos

## Marca

`marca/` tem a logo (fundo transparente), o ícone quadrado e a capa do Roblox e o favicon em tamanho cheio.
São montados com os sprites do jogo e as letras de `marca/gemini/` (imagens de partida):

    python tools/marca.py                # refaz tudo, inclusive logo e favicon em public/
