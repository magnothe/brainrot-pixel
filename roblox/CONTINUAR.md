# Continuar em outro PC

O jogo do Roblox está no ramo `roblox` deste repositório. O site continua no `main`.

## Preparar (uma vez)

Precisa de Git, Node 20 ou mais novo, Python 3.12 ou mais novo e Roblox Studio. No terminal:

    git clone -b roblox https://github.com/magnothe/brainrot-pixel.git
    cd brainrot-pixel
    pip install pillow numpy
    python tools/roblox/slice_art.py
    python tools/roblox/extra_art.py
    node tools/roblox/icons.mjs

Se o projeto já estiver no PC, troque as duas primeiras linhas por `git fetch` e `git checkout roblox`.

Os três últimos comandos recriam as imagens (cerca de 300 MB), que não vão para o GitHub.
Depois siga o [COMO-TESTAR.md](COMO-TESTAR.md) a partir do passo 2 (chave, envio das imagens, montar e F5).

Depois do envio, guarde no GitHub `roblox/assets/image-ids.json` e `roblox/src/shared/Data/ImageIds.luau`: eles
dizem quais imagens já estão no Roblox e evitam enviar tudo de novo. O `roblox/.env` (a chave) nunca vai.

## Onde paramos

| Etapa | O que é | Situação |
|---|---|---|
| R1 | Modo infinito, HUD, save, baú do descanso | Código pronto, falta testar no Studio |
| R2 | Invocação, revelação, tela de Heróis, variantes | Código pronto, falta testar no Studio |
| R3 | História: mapa, fases, diálogos, seta de Jogar | A fazer |
| R4 | Loja e Robux, missões, Bolsa, configurações | A fazer |
| R5 | Som, segunda fonte, publicação | A fazer |

## Decisões

- Igual à web: mesma jogabilidade e mesmas artes, com qualidade maior onde der. Parar a cada etapa para testar.
- Conta pessoal do Roblox, não grupo. Os 48 heróis entram; cada um desliga em `src/shared/Data/HeroSwitch.luau`.
- O servidor decide tudo (luta, sorteio, preço, save). O cliente recebe a semente da onda e repete a mesma luta.
- Pedidos do jogador ficam em `src/server/Actions.luau`, sempre conferidos. Regras em `src/shared/Core`, iguais às de
  `src/core` da web. Os arquivos gerados em `src/shared/Data` dizem no topo qual comando os refaz.
- Itens aleatórios pagos: antes de vender gemas por Robux (R4), conferir a PolicyService e manter as chances visíveis.

## Testes sem o Studio (opcional)

Precisam do Lune (0.11.2) em `roblox/.tools/`. Dentro de `roblox/`:

    .tools/lune run tests/parity
    .tools/lune run tests/smoke

O primeiro compara as regras com as da web. O segundo joga numa imitação do Roblox e toca nos botões.
