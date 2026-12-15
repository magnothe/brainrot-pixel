--!strict
-- Modo gravação: a conta listada aqui entra num progresso novo e separado (com os 3 giros grátis do começo)
-- e sem o dinheiro infinito de server/Developers. O progresso de verdade dela fica guardado, sem mudar nada.
-- O texto é o nome do progresso de gravação: trocar "gravacao1" por "gravacao2" começa outro do zero.
-- Para voltar ao normal, deixe a lista vazia e publique de novo.
local Gravacao: { [number]: string } = {
	-- vazia: ninguém em modo gravação (para gravar de novo: [2433677116] = "gravacao2")
}

return Gravacao
