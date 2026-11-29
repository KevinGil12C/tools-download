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
!include "nsDialogs.nsh"

VIAddVersionKey /LANG=1033 "Comments" "Soporte: developer@kevscl.com | Web: https://kevscl.com"

!define MUI_LICENSEPAGE_TEXT_TOP "Revisa los Términos y Condiciones de Tools Download. Desplázate para leer el documento completo."
!define MUI_LICENSEPAGE_TEXT_BOTTOM "Marca la casilla para confirmar que aceptas los términos antes de continuar."
!define MUI_LICENSEPAGE_CHECKBOX
!define MUI_LICENSEPAGE_CHECKBOX_TEXT "He leído y acepto los Términos y Condiciones"
!define MUI_LICENSEPAGE_BUTTON "Acepto e instalar"
!define MUI_LICENSEPAGE_BGCOLOR "FFFFFF"

!define MUI_FINISHPAGE_TITLE "¡Listo! Tools Download está instalado"
!define MUI_FINISHPAGE_TEXT_LARGE
!define MUI_FINISHPAGE_TEXT "El comando tools-download ya está disponible en CMD y PowerShell.$\r$\nSoporte: developer@kevscl.com$\r$\nWeb: https://kevscl.com$\r$\nCódigo: https://github.com/KevinGil12C/tools-download"
!define MUI_FINISHPAGE_LINK "¿Necesitas ayuda? developer@kevscl.com"
!define MUI_FINISHPAGE_LINK_LOCATION "mailto:developer@kevscl.com"

!define TOOLS_DOWNLOAD_POWERSHELL '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass'

!ifndef BUILD_UNINSTALLER
Var ToolsDownloadTermsCheck
Var ToolsDownloadStartCheck
Var ToolsDownloadTaskbarCheck
Var ToolsDownloadShowTerms

!macro customInit
  StrCpy $ToolsDownloadShowTerms 0
!macroend
!endif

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

!macro toolsDownloadRunFinishOption ACTION
  InitPluginsDir
  File "/oname=$PLUGINSDIR\tools-download-finish.ps1" "${BUILD_RESOURCES_DIR}\finish-options.ps1"

  System::Call 'kernel32::SetEnvironmentVariable(t "TOOLS_DOWNLOAD_FINISH_ACTION", t "${ACTION}")'
  System::Call 'kernel32::SetEnvironmentVariable(t "TOOLS_DOWNLOAD_INSTALL_DIR", t "$INSTDIR")'
  System::Call 'kernel32::SetEnvironmentVariable(t "TOOLS_DOWNLOAD_SHORTCUT_NAME", t "${SHORTCUT_NAME}")'

  nsExec::ExecToStack '${TOOLS_DOWNLOAD_POWERSHELL} -Command "$$code = Get-Content -Raw -LiteralPath $\'$PLUGINSDIR\tools-download-finish.ps1$\'; Invoke-Expression $$code"'
  Pop $0
  Pop $1
  DetailPrint "Opcion final (${ACTION}): codigo $0 - $1"
!macroend

!ifndef BUILD_UNINSTALLER
Function ToolsDownloadFinishShow
  ${NSD_CreateCheckbox} 120u 118u 205u 14u "Ver Términos y Condiciones al finalizar"
  Pop $ToolsDownloadTermsCheck
  SetCtlColors $ToolsDownloadTermsCheck "000000" "FFFFFF"
  SendMessage $ToolsDownloadTermsCheck ${BM_SETCHECK} ${BST_CHECKED} 0

  ${NSD_CreateCheckbox} 120u 138u 205u 14u "Agregar Tools Download al menú de Inicio"
  Pop $ToolsDownloadStartCheck
  SetCtlColors $ToolsDownloadStartCheck "000000" "FFFFFF"
  SendMessage $ToolsDownloadStartCheck ${BM_SETCHECK} ${BST_CHECKED} 0

  ${NSD_CreateCheckbox} 120u 158u 205u 14u "Anclar Tools Download a la barra de tareas"
  Pop $ToolsDownloadTaskbarCheck
  SetCtlColors $ToolsDownloadTaskbarCheck "000000" "FFFFFF"
  SendMessage $ToolsDownloadTaskbarCheck ${BM_SETCHECK} ${BST_CHECKED} 0
FunctionEnd

Function ToolsDownloadFinishLeave
  SendMessage $ToolsDownloadTermsCheck ${BM_GETCHECK} 0 0 $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $ToolsDownloadShowTerms 1
  ${Else}
    StrCpy $ToolsDownloadShowTerms 0
  ${EndIf}

  SendMessage $ToolsDownloadStartCheck ${BM_GETCHECK} 0 0 $0
  ${If} $0 == ${BST_CHECKED}
    !insertmacro toolsDownloadRunFinishOption ensure-start
  ${Else}
    !insertmacro toolsDownloadRunFinishOption remove-start
  ${EndIf}

  SendMessage $ToolsDownloadTaskbarCheck ${BM_GETCHECK} 0 0 $0
  ${If} $0 == ${BST_CHECKED}
    !insertmacro toolsDownloadRunFinishOption pin
  ${EndIf}
FunctionEnd

Function ToolsDownloadTermsPre
  GetDlgItem $0 $HWNDPARENT 3
  EnableWindow $0 0
  ${If} $ToolsDownloadShowTerms != 1
    Abort
  ${EndIf}
FunctionEnd
!endif

!macro customInstall
  DetailPrint "Registrando el comando tools-download en el PATH del usuario..."
  !insertmacro toolsDownloadRunPathManager add
  WriteRegStr HKCU "Software\ToolsDownload" "InstallDir" "$INSTDIR"
  DetailPrint "Copiando los Términos y Condiciones en la carpeta de instalación..."
  File "/oname=$INSTDIR\Terminos y Condiciones.txt" "${BUILD_RESOURCES_DIR}\license.txt"
!macroend

!macro customUnInstall
  DetailPrint "Quitando tools-download del PATH del usuario..."
  !insertmacro toolsDownloadRunPathManager remove
  DeleteRegKey HKCU "Software\ToolsDownload"
  Delete "$INSTDIR\Terminos y Condiciones.txt"
  !insertmacro toolsDownloadRunFinishOption remove-start
!macroend

!macro customFinishPage
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW ToolsDownloadFinishShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE ToolsDownloadFinishLeave
  !insertmacro MUI_PAGE_FINISH

  !ifdef MUI_PAGE_CUSTOMFUNCTION_SHOW
    !undef MUI_PAGE_CUSTOMFUNCTION_SHOW
  !endif
  !ifdef MUI_PAGE_CUSTOMFUNCTION_LEAVE
    !undef MUI_PAGE_CUSTOMFUNCTION_LEAVE
  !endif
  !ifdef MUI_LICENSEPAGE_CHECKBOX
    !undef MUI_LICENSEPAGE_CHECKBOX
  !endif
  !ifdef MUI_LICENSEPAGE_CHECKBOX_TEXT
    !undef MUI_LICENSEPAGE_CHECKBOX_TEXT
  !endif
  !define MUI_PAGE_CUSTOMFUNCTION_PRE ToolsDownloadTermsPre
  !define MUI_LICENSEPAGE_TEXT_TOP "Términos y Condiciones de Tools Download. Desplázate para leer el documento completo."
  !define MUI_LICENSEPAGE_TEXT_BOTTOM "Puedes cerrar esta ventana cuando termines de leer."
  !define MUI_LICENSEPAGE_BUTTON "Cerrar"
  !insertmacro MUI_PAGE_LICENSE "${BUILD_RESOURCES_DIR}\license.txt"
!macroend
