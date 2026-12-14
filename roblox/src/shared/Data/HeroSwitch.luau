--!strict
-- BOTÃO DE DESLIGAR HERÓIS.
-- Para tirar um herói do jogo (por exemplo, por pedido de direitos autorais), acrescente o id dele aqui:
--     tralalero = true,
-- Ele some das invocações, dos inimigos, da coleção e do time. Nada é apagado do save: quem já tinha volta a
-- ter assim que a linha sair daqui. Os ids estão em Data/Roster.luau.
local HeroSwitch: { [string]: boolean } = {
}

return HeroSwitch
