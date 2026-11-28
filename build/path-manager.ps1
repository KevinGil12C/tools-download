param(
  [string]$Action = $env:TOOLS_DOWNLOAD_PATH_ACTION,

  [string]$Directory = $env:TOOLS_DOWNLOAD_PATH_DIR
)

$ErrorActionPreference = 'Stop'

if ($Action -notin @('add', 'remove')) {
  throw "Accion invalida: '$Action'."
}

if ([string]::IsNullOrWhiteSpace($Directory)) {
  throw 'No se especifico el directorio a registrar.'
}

$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
if ($null -eq $key) {
  throw 'No se pudo abrir HKCU\Environment.'
}

try {
  $current = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
  try {
    $kind = $key.GetValueKind('Path')
  } catch {
    $kind = [Microsoft.Win32.RegistryValueKind]::ExpandString
  }

  $target = $Directory.TrimEnd('\')
  $normalized = $target.Trim('"').TrimEnd('\').ToLowerInvariant()
  $entries = @($current.Split(';') | Where-Object { $_.Trim() -ne '' })

  $exists = @(
    $entries | Where-Object {
      $_.Trim().Trim('"').TrimEnd('\').ToLowerInvariant() -eq $normalized
    }
  ).Count -gt 0

  if ($Action -eq 'add') {
    if ($exists) {
      Write-Output 'ALREADY_PRESENT'
    } else {
      $entries += $target
      $key.SetValue('Path', ($entries -join ';'), $kind)
      Write-Output 'ADDED'
    }
  } else {
    if ($exists) {
      $remaining = @(
        $entries | Where-Object {
          $_.Trim().Trim('"').TrimEnd('\').ToLowerInvariant() -ne $normalized
        }
      )
      $key.SetValue('Path', ($remaining -join ';'), $kind)
      Write-Output 'REMOVED'
    } else {
      Write-Output 'NOT_PRESENT'
    }
  }
} finally {
  $key.Close()
}
