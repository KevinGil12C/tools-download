$ErrorActionPreference = 'Stop'

$action = if ($env:TOOLS_DOWNLOAD_FINISH_ACTION) { $env:TOOLS_DOWNLOAD_FINISH_ACTION } else { '' }
$installDir = if ($env:TOOLS_DOWNLOAD_INSTALL_DIR) { $env:TOOLS_DOWNLOAD_INSTALL_DIR } else { '' }
$name = if ($env:TOOLS_DOWNLOAD_SHORTCUT_NAME) { $env:TOOLS_DOWNLOAD_SHORTCUT_NAME } else { 'Tools Download' }

$userStart = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
$commonStart = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs'
$shortcutPaths = @(
  (Join-Path $userStart ($name + '.lnk')),
  (Join-Path $commonStart ($name + '.lnk'))
)

function Get-StartShortcut {
  foreach ($shortcutPath in $shortcutPaths) {
    if (Test-Path -LiteralPath $shortcutPath) {
      return $shortcutPath
    }
  }
  return ''
}

function Remove-StartShortcuts {
  foreach ($shortcutPath in $shortcutPaths) {
    if (Test-Path -LiteralPath $shortcutPath) {
      Remove-Item -LiteralPath $shortcutPath -Force -ErrorAction SilentlyContinue
    }
  }
}

function New-StartShortcut {
  $existing = Get-StartShortcut
  if ($existing) {
    return $existing
  }
  $exe = Join-Path $installDir 'tools-download.exe'
  if (-not (Test-Path -LiteralPath $exe)) {
    throw 'No se encontro tools-download.exe.'
  }
  if (-not (Test-Path -LiteralPath $userStart)) {
    New-Item -ItemType Directory -Path $userStart -Force | Out-Null
  }
  $lnk = Join-Path $userStart ($name + '.lnk')
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($lnk)
  $shortcut.TargetPath = $exe
  $shortcut.WorkingDirectory = $installDir
  $shortcut.IconLocation = $exe + ',0'
  $shortcut.Description = 'Tools Download - descargas y conversion locales'
  $shortcut.Save()
  return $lnk
}

function Invoke-TaskbarPin {
  $exe = Join-Path $installDir 'tools-download.exe'
  if (-not (Test-Path -LiteralPath $exe)) {
    throw 'No se encontro tools-download.exe.'
  }
  $shell = New-Object -ComObject Shell.Application
  $folder = $shell.Namespace([System.IO.Path]::GetDirectoryName($exe))
  if ($null -eq $folder) {
    throw 'No se pudo abrir la carpeta de instalacion.'
  }
  $item = $folder.ParseName([System.IO.Path]::GetFileName($exe))
  if ($null -eq $item) {
    throw 'No se pudo resolver el acceso directo.'
  }
  $verb = @($item.Verbs()) | Where-Object {
    (($_.Name -replace '&', '') -match '^(Pin to taskbar|Anclar a la barra de tareas|Anclar a la barra de tareas de Windows|Fijar en la barra de tareas)$')
  } | Select-Object -First 1
  if ($verb) {
    $verb.DoIt()
    return 'PINNED'
  }
  try {
    $item.InvokeVerb('taskbarpin')
  } catch {
    throw 'Windows no permite anclar programas desde el instalador.'
  }
  return 'PINNED'
}

try {
  switch ($action) {
    'pin' { Write-Output (Invoke-TaskbarPin) }
    'ensure-start' { Write-Output ('START:' + (New-StartShortcut)) }
    'remove-start' { Remove-StartShortcuts; Write-Output 'START_REMOVED' }
    default { Write-Output 'UNKNOWN_ACTION' }
  }
} catch {
  Write-Output ('UNSUPPORTED: ' + $_.Exception.Message)
}
