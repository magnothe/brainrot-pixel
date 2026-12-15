--!strict
-- Modo gravação: a conta listada aqui entra num progresso novo e separado (com os 3 giros grátis do começo)
-- e sem o dinheiro infinito de server/Developers. O progresso de verdade dela fica guardado, sem mudar nada.
-- O texto é o nome do progresso de gravação: trocar "gravacao1" por "gravacao2" começa outro do zero.
-- Para voltar ao normal, deixe a lista vazia e publique de novo.
local Gravacao: { [number]: string } = {
	-- Fidoleeboy testando como jogador novo (sem dinheiro infinito). Para voltar ao progresso de verdade, apague a linha.
	[2433677116] = "teste1",
}

return Gravacao
