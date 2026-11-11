# Gera a app com uma versão nova, assina-a e envia-a para o espaço privado «versoes» no Supabase.
# As apps instaladas (a minha e a da Marta) veem-na ao abrir e atualizam-se sozinhas.
# A chave de assinatura e o segredo de envio estão cifrados no cofre do Windows (DPAPI) em
# %USERPROFILE%\.diario-de-vida e só abrem nesta conta deste computador.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\publicar.ps1 [-SoEnviar]
param([switch]$SoEnviar)
$ErrorActionPreference = 'Stop'
$app = Split-Path -Parent $PSScriptRoot
$cofre = Join-Path $env:USERPROFILE '.diario-de-vida'
$base = 'https://nocafjkyiaigxttwdkei.supabase.co'

function Abrir($ficheiro) {
  $s = Get-Content (Join-Path $cofre $ficheiro) | ConvertTo-SecureString
  [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
}

$nsis = Join-Path $app 'src-tauri\target\release\bundle\nsis'
if (-not $SoEnviar) {
  # 26.1111.2105: ano, mês e dia, hora e minuto. Sempre a subir e dentro dos limites do Windows.
  $agora = Get-Date
  $versao = '{0}.{1}.{2}' -f ($agora.Year - 2000), ($agora.Month * 100 + $agora.Day), ($agora.Hour * 100 + $agora.Minute)
  $env:TAURI_SIGNING_PRIVATE_KEY = Abrir 'chave-assinatura.dpapi'
  $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ''
  $conf = Join-Path $env:TEMP 'diario-versao.json'
  "{`"version`": `"$versao`"}" | Set-Content -Encoding ascii $conf
  Push-Location $app
  try {
    npx tauri build --config $conf
    if ($LASTEXITCODE -ne 0) { throw "a geracao falhou ($LASTEXITCODE)" }
  } finally {
    Pop-Location
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY, Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item $conf -ErrorAction SilentlyContinue
  }
}

$setup = Get-ChildItem (Join-Path $nsis '*-setup.exe') | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$sig = "$($setup.FullName).sig"
if (-not (Test-Path $sig)) { throw "falta a assinatura de $($setup.Name)" }
if ($setup.Name -notmatch '_(\d+\.\d+\.\d+)_x64-setup\.exe$') { throw "nao percebo a versao de $($setup.Name)" }
$versao = $Matches[1]
$nome = "diario-de-vida_${versao}_x64-setup.exe"

$segredo = Abrir 'segredo-envio.dpapi'
function Enviar($nomeRemoto, [byte[]]$bytes) {
  $r = Invoke-WebRequest -UseBasicParsing -Method Post -Uri "$base/functions/v1/publicar-versao?nome=$nomeRemoto" `
    -Headers @{ 'x-segredo' = $segredo } -ContentType 'application/octet-stream' -Body $bytes -TimeoutSec 300
  Write-Output "enviado $nomeRemoto ($($bytes.Length) bytes): $($r.StatusCode)"
}

# Primeiro o instalador; o latest.json só no fim, para nunca apontar para um ficheiro que ainda não existe
Enviar $nome ([IO.File]::ReadAllBytes($setup.FullName))
$latest = [ordered]@{
  version   = $versao
  notes     = "Versao de $((Get-Date).ToString('yyyy-MM-dd HH:mm'))"
  pub_date  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  platforms = @{ 'windows-x86_64' = @{
    signature = (Get-Content -Raw $sig).Trim()
    url       = "$base/storage/v1/object/authenticated/versoes/$nome"
  } }
} | ConvertTo-Json -Depth 5
Enviar 'latest.json' ([Text.Encoding]::UTF8.GetBytes($latest))
Write-Output "publicada a versao $versao"
