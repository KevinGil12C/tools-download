'use strict';

const { spawn } = require('child_process');

const consoleHelper = `
$ErrorActionPreference = 'Stop'
$source = @'
using System;
using System.Runtime.InteropServices;
public static class ToolsDownloadHandles {
  [DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr OpenProcess(uint desiredAccess, bool inheritHandle, uint processId);
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool DuplicateHandle(IntPtr sourceProcess, IntPtr sourceHandle, IntPtr targetProcess, out IntPtr targetHandle, uint desiredAccess, bool inheritHandle, uint options);
  [DllImport("kernel32.dll")] public static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool WriteFile(IntPtr handle, byte[] buffer, uint length, out uint written, IntPtr overlapped);
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool CloseHandle(IntPtr handle);
}
'@
Add-Type -TypeDefinition $source
function Convert-ToHandle([string]$value) {
  if ([string]::IsNullOrWhiteSpace($value)) {
    return [IntPtr]::Zero
  }
  try {
    [long]$number = [Convert]::ToInt64($value)
    if ($number -lt 0) {
      $number = $number -band 0xFFFFFFFF
    }
    return [IntPtr]$number
  } catch {
    return [IntPtr]::Zero
  }
}
function Write-HandleBytes([IntPtr]$handle, [byte[]]$bytes) {
  if ($handle -eq [IntPtr]::Zero -or $bytes.Length -eq 0) {
    return
  }
  $offset = 0
  while ($offset -lt $bytes.Length) {
    [uint32]$written = 0
    [int]$length = [Math]::Min(8192, $bytes.Length - $offset)
    $buffer = New-Object byte[] $length
    [Array]::Copy($bytes, $offset, $buffer, 0, $length)
    if (-not [ToolsDownloadHandles]::WriteFile($handle, $buffer, [uint32]$length, [ref]$written, [IntPtr]::Zero)) {
      break
    }
    if ($written -eq 0) {
      break
    }
    $offset += [int]$written
  }
}
[uint32]$hostPid = 0
if (-not [uint32]::TryParse([string]$env:TOOLS_DOWNLOAD_HOST_PID, [ref]$hostPid)) {
  exit 0
}
$sourceProcess = [ToolsDownloadHandles]::OpenProcess(0x40, $false, $hostPid)
if ($sourceProcess -eq [IntPtr]::Zero) {
  exit 0
}
$names = @{
  I = 'TOOLS_DOWNLOAD_STDIN_HANDLE'
  O = 'TOOLS_DOWNLOAD_STDOUT_HANDLE'
  E = 'TOOLS_DOWNLOAD_STDERR_HANDLE'
}
$handles = @{}
foreach ($key in @('I', 'O', 'E')) {
  $envValue = [string]([Environment]::GetEnvironmentVariable($names[$key]))
  $raw = Convert-ToHandle $envValue
  $target = [IntPtr]::Zero
  if ($raw -ne [IntPtr]::Zero) {
    [void][ToolsDownloadHandles]::DuplicateHandle($sourceProcess, $raw, [ToolsDownloadHandles]::GetCurrentProcess(), [ref]$target, 0, $false, 0x2)
  }
  $handles[$key] = $target
}
try {
  while (($line = [Console]::In.ReadLine()) -ne $null) {
    if ($line.Length -lt 2) {
      continue
    }
    $kind = $line.Substring(0, 1)
    $bytes = [Convert]::FromBase64String($line.Substring(1))
    if ($kind -eq 'E') {
      Write-HandleBytes $handles['E'] $bytes
    } else {
      Write-HandleBytes $handles['O'] $bytes
    }
  }
} finally {
  foreach ($key in @('I', 'O', 'E')) {
    if ($handles[$key] -ne [IntPtr]::Zero) {
      [void][ToolsDownloadHandles]::CloseHandle($handles[$key])
    }
  }
  [void][ToolsDownloadHandles]::CloseHandle($sourceProcess)
}
`;

function writeDirect(text, stream) {
  if (!text) {
    return;
  }
  const target = stream === 'stderr' ? process.stderr : process.stdout;
  target.write(text);
}

function hasPortableStdio() {
  return Boolean(
    process.platform === 'win32' &&
      process.env.TOOLS_DOWNLOAD_HOST_PID &&
      process.env.TOOLS_DOWNLOAD_STDOUT_HANDLE
  );
}

function createPortableOutput() {
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', consoleHelper],
    {
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'ignore']
    }
  );

  let ending = false;

  child.on('error', () => {});

  return {
    write(text, stream) {
      if (!text || !child.stdin || child.stdin.destroyed) {
        return;
      }
      const prefix = stream === 'stderr' ? 'E' : 'O';
      child.stdin.write(`${prefix}${Buffer.from(text, 'utf8').toString('base64')}\n`);
    },
    end() {
      return new Promise((resolve) => {
        if (ending) {
          resolve();
          return;
        }
        ending = true;
        let done = false;
        const finish = () => {
          if (done) {
            return;
          }
          done = true;
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(finish, 1500);
        child.once('exit', finish);
        child.once('error', finish);
        if (child.stdin && !child.stdin.destroyed) {
          child.stdin.end();
        } else {
          finish();
        }
      });
    }
  };
}

function createCliOutput() {
  if (!hasPortableStdio()) {
    return {
      write: writeDirect,
      end: () => Promise.resolve()
    };
  }
  return createPortableOutput();
}

module.exports = { createCliOutput };
