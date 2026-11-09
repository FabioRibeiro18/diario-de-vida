# Instala a versão acabada de gerar, sem perguntas, e confirma que ficou mesmo instalada.
# Corre fora do contentor do Claude: lançado por explorer.exe através de instalar.cmd.
$ErrorActionPreference = 'Continue'
$release = Join-Path $PSScriptRoot '..\src-tauri\target\release' | Resolve-Path
$log = Join-Path $release 'instalar.log'
function Registar($texto) { Add-Content -Path $log -Value $texto -Encoding utf8 }

Set-Content -Path $log -Value "inicio $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -Encoding utf8

$setup = Get-ChildItem (Join-Path $release 'bundle\nsis\*-setup.exe') | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $setup) { Registar 'erro: nao ha instalador gerado'; Registar 'fim'; exit 1 }
Registar "instalador $($setup.Name) de $($setup.LastWriteTime.ToString('HH:mm:ss'))"

function Fechar-App {
  $p = Get-Process -Name 'diario-de-vida' -ErrorAction SilentlyContinue
  if (-not $p) { return }
  $p | ForEach-Object { [void]$_.CloseMainWindow() }
  # espera que feche com calma; só força se não fechar
  for ($i = 0; $i -lt 10 -and (Get-Process -Name 'diario-de-vida' -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
  Get-Process -Name 'diario-de-vida' -ErrorAction SilentlyContinue | Stop-Process -Force
  for ($i = 0; $i -lt 20 -and (Get-Process -Name 'diario-de-vida' -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
  Start-Sleep -Milliseconds 800 # o Windows ainda pode ter o ficheiro preso por instantes
}

function Exe-Instalado {
  $pasta = Get-ChildItem $env:LOCALAPPDATA -Directory -Filter 'Di*rio de Vida' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($pasta) { Get-Item (Join-Path $pasta.FullName 'diario-de-vida.exe') -ErrorAction SilentlyContinue }
}

# o programa dentro do instalador é gerado pouco antes do próprio instalador
$limite = $setup.LastWriteTime.AddMinutes(-5)
$ok = $false
for ($tentativa = 1; $tentativa -le 3 -and -not $ok; $tentativa++) {
  Fechar-App
  $proc = Start-Process -FilePath $setup.FullName -ArgumentList '/S' -Wait -PassThru
  $exe = Exe-Instalado
  $data = if ($exe) { $exe.LastWriteTime } else { $null }
  Registar "tentativa $tentativa saida $($proc.ExitCode) exe $(if ($data) { $data.ToString('yyyy-MM-dd HH:mm:ss') } else { 'em falta' })"
  if ($data -and $data -ge $limite) { $ok = $true } else { Start-Sleep -Seconds 2 }
}

$exe = Exe-Instalado
if ($ok) { Registar "instalado em $($exe.DirectoryName)" } else { Registar 'erro: a versao nova nao ficou instalada' }
if ($exe) { Start-Process -FilePath $exe.FullName }
Registar "fim $(if ($ok) { 'ok' } else { 'falhou' }) $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
