# Brainrot Pixel no Roblox: como testar

Rode os comandos no terminal do VS Code, na pasta do projeto.

## 1. Instalar o Roblox Studio (uma vez)

No PC há só o Roblox de jogar e o instalador do Studio. Aperte Win+R, cole a linha abaixo e dê Enter:

    %LOCALAPPDATA%\Roblox\Versions\RobloxStudioInstaller.exe

Quando abrir, entre com a sua conta do Roblox.

## 2. Criar a chave para enviar as imagens (uma vez)

1. Abra https://create.roblox.com/dashboard/credentials e clique em **Create API Key**.
2. Em **Access Permissions**, escolha **Assets** e marque **Read** e **Write**.
3. Salve e copie a chave. Ela só aparece uma vez.
4. Na pasta `roblox`, copie `.env.exemplo` com o nome `.env` e preencha:
   - `ROBLOX_API_KEY`: a chave copiada
   - `ROBLOX_USER_ID`: o número que aparece no endereço do seu perfil (roblox.com/users/**NÚMERO**/profile)

O `.env` fica só no seu PC e não vai para o GitHub. Não mande a chave para ninguém, nem no chat.

## 3. Enviar as imagens e os sons

    python tools/roblox/upload_art.py --max 1
    python tools/roblox/upload_art.py

O primeiro envia uma imagem só, para conferir a chave. O segundo envia o resto. Pode parar e rodar de novo:
ele continua de onde parou. São 7 sons e 592 imagens; as `gray_...`, usadas nas variantes, vão por último, e o jogo
já abre sem elas. O Roblox analisa cada arquivo, e alguns podem demorar a aparecer.

Conta sem identidade verificada envia só 10 áudios por mês, e cada reenvio conta. Não refaça os sons à toa.

## 4. Montar e abrir o jogo

    node tools/roblox/build_place.mjs

Abra `roblox/build/BrainrotPixel.rbxlx` com dois cliques e aperte **F5** para jogar (Shift+F5 para parar).
Se algo der errado, abra **View → Output** e me mande o que estiver em vermelho.

Um arquivo aberto assim ainda não salva o progresso, porque o salvamento do Roblox só funciona com o jogo
publicado (veja [PUBLICAR.md](PUBLICAR.md)). O aviso "Sem acesso ao DataStore no Studio" é normal nesta etapa.

## 5. O que conferir

- **Luta:** pausar, velocidade, automática e baú de quem ficou fora.
- **Invocar** (caixa de pizza): destaque, padrão e lista; Sorte; Ver chances; ×1, ×10, ×50; Automática; Pular.
- **Jogar > Modo História:** mapa, diálogo, fase, vitória, derrota, sair no meio e voltar ao Infinito.
- **Bolsa, Loja e Missões:** a Loja e as Missões abrem ao avançar na História. Pegar as gemas do dia e os prêmios.
- **Loja Premium** ("+" do ouro ou das gemas): no Studio a compra é de mentira e entrega na hora.
- **Engrenagem:** volumes, opções visuais e Apagar progresso.
- **Som:** música do cenário, golpes, botões e invocação; nenhum som cortado ou emendado em outro.
- **Heróis:** arrastar um herói para uma vaga (no celular, segure o card um instante antes de arrastar), trocar de
  time, filtros, Evoluir, Detalhes, variantes e Coleção. O time novo entra na próxima onda.

No Studio, gemas, ouro e pergaminhos são infinitos, só para testar. No jogo publicado vale o saldo de verdade.

## Se as artes mudarem

    python tools/roblox/slice_art.py
    python tools/roblox/extra_art.py
    node tools/roblox/icons.mjs
    python tools/roblox/upload_art.py
    node tools/roblox/build_place.mjs

Nesta ordem: o primeiro limpa a pasta das imagens.

## Desligar um herói

Em `roblox/src/shared/Data/HeroSwitch.luau`, acrescente uma linha com o id dele, por exemplo `tralalero = true,`,
e monte o jogo de novo. O save de quem já tem o herói não é apagado.
