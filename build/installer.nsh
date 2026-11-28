; ---------------------------------------------------------------------------
; Tools Download - personalizacion del instalador NSIS
;
; Registra la carpeta de instalacion en HKCU\Environment\Path para que el
; comando "tools-download" quede disponible en CMD y PowerShell sin reiniciar.
;
; Se usa un script de PowerShell (incluido en el instalador) porque el plugin
; EnVar no viene incluido en los recursos NSIS de electron-builder y porque
; NSIS limita las cadenas a 1024 caracteres: leer/escribir PATH directamente
; con ReadRegStr/WriteRegStr podria truncarlo. PowerShell 5.1 esta presente en
; Windows 10/11 y escribe el registro preservando el tipo (REG_SZ/REG_EXPAND_SZ).
;
; El script se ejecuta con Get-Content + Invoke-Expression para no depender de
; la politica de ejecucion de scripts (que puede estar restringida por GPO).
; ---------------------------------------------------------------------------

!include "WinMessages.nsh"

VIAddVersionKey /LANG=1033 "Comments" "Soporte: developer@kevscl.com | Web: https://kevscl.com"

!define MUI_LICENSEPAGE_TEXT_TOP "Lee y acepta los Términos y Condiciones antes de continuar."
!define MUI_LICENSEPAGE_BUTTON "Acepto e instalar"

!define TOOLS_DOWNLOAD_POWERSHELL '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass'

!macro toolsDownloadRunPathManager ACTION
  InitPluginsDir
  File "/oname=$PLUGINSDIR\tools-download-path-manager.ps1" "${BUILD_RESOURCES_DIR}\path-manager.ps1"

  System::Call 'kernel32::SetEnvironmentVariable(t "TOOLS_DOWNLOAD_PATH_ACTION", t "${ACTION}")'
  System::Call 'kernel32::SetEnvironmentVariable(t "TOOLS_DOWNLOAD_PATH_DIR", t "$INSTDIR")'

  nsExec::ExecToStack '${TOOLS_DOWNLOAD_POWERSHELL} -Command "$$code = Get-Content -Raw -LiteralPath $\'$PLUGINSDIR\tools-download-path-manager.ps1$\'; Invoke-Expression $$code"'
  Pop $0
  Pop $1
  DetailPrint "PATH (${ACTION}): codigo $0 - $1"

  SendMessage ${HWND_BROADCAST} ${WM_WININICHANGE} 0 "STR:Environment" /TIMEOUT=5000
!macroend

!macro customInstall
  DetailPrint "Registrando el comando tools-download en el PATH del usuario..."
  !insertmacro toolsDownloadRunPathManager add
!macroend

!macro customUnInstall
  DetailPrint "Quitando tools-download del PATH del usuario..."
  !insertmacro toolsDownloadRunPathManager remove
!macroend

!macro customFinishPage
  !define MUI_FINISHPAGE_TEXT "Tools Download se instaló correctamente.$\r$\nSoporte: developer@kevscl.com$\r$\nWeb: https://kevscl.com$\r$\nCódigo: https://github.com/KevinGil12C/tools-download"
!macroend
