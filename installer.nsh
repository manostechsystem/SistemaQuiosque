; Instalador do ManosTech System — passos extras (electron-builder NSIS include).
; Este arquivo é incluído no script NSIS gerado pelo electron-builder
; (ver "nsis.include" no package.json).

!macro customInstall
  ; Driver da impressora térmica Knup KP-IM607 (58 mm, USB, ESC/POS).
  ; Instalação silenciosa (Inno Setup). Best-effort de propósito: se o
  ; driver falhar ou não existir no pacote, a instalação do Quiosque
  ; continua normalmente — o driver também pode ser instalado depois,
  ; dentro do app, em Configurações > Impressora do Caixa.
  IfFileExists "$INSTDIR\resources\drivers\kp-im607\KP-IM607.exe" +2 0
  Goto kp_im607_fim
  ExecWait '"$INSTDIR\resources\drivers\kp-im607\KP-IM607.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART'
  kp_im607_fim:
!macroend
