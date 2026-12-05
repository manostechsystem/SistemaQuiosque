# Driver da impressora térmica Knup KP-IM607

- **Arquivo:** `KP-IM607.exe` (2,9 MB)
- **Origem:** driver oficial da Knup, pasta pública da Knup no OneDrive
  (Informática › Impressoras Térmicas › KP-IM607 - Driver.rar), baixado em
  2026-12-05. O arquivo `.rar` foi extraído e só o instalador foi guardado aqui.
- **Impressora:** térmica de recibos 58 mm, USB, ESC/POS (203 dpi, até 90 mm/s).
- **Instalador:** Inno Setup 5.5.7 — aceita instalação silenciosa:
  `KP-IM607.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART`
  (pede elevação UAC sozinho quando rodado fora do instalador do Quiosque).

## Como o driver entra no sistema

1. **Na instalação do Quiosque:** o `installer.nsh` (raiz do repo) roda esse
   instalador em silêncio durante a instalação. Se falhar, a instalação do
   Quiosque continua normalmente (best-effort).
2. **Dentro do app:** Configurações → Impressora do Caixa → botão
   "Instalar driver da impressora (Knup KP-IM607)" executa o instalador
   empacotado (o Windows pede confirmação de administrador).

Depois de instalado, a impressora aparece na lista do Windows e pode ser
escolhida como impressora do caixa. Se nenhuma impressora de caixa estiver
configurada, o app pré-seleciona a KP-IM607 (ou POS58) automaticamente
quando ela aparecer na lista.
