[CmdletBinding()]
param(
    [string]$Destination = 'C:\Projects\NIX-Amber-Portatil',
    [switch]$Zip
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$electronDir = $PSScriptRoot
$node = if (Test-Path 'C:\Tools\node-v24\node.exe') { 'C:\Tools\node-v24\node.exe' } else { (Get-Command node -ErrorAction Stop).Source }
if (Test-Path 'C:\Tools\dotnet-10') {
    $env:DOTNET_ROOT = 'C:\Tools\dotnet-10'
    $env:PATH = "C:\Tools\dotnet-10;C:\Tools\node-v24;$env:PATH"
}

$staging = "${Destination}.staging-" + [Guid]::NewGuid().ToString('N').Substring(0, 8)
Push-Location $electronDir
try {
    & $node build.mjs --portable $staging
    if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar o portátil da NIX Amber ($LASTEXITCODE)." }
} finally {
    Pop-Location
}

if (Test-Path $Destination) {
    Remove-Item -LiteralPath $Destination -Recurse -Force
}
Move-Item -LiteralPath $staging -Destination $Destination

$exe = Join-Path $Destination 'NIX Amber.exe'
$hash = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host "Portátil atualizado: $exe"
Write-Host "SHA-256 (NIX Amber.exe): $hash"

if ($Zip) {
    $zipPath = "$Destination-Windows-x64.zip"
    if (Test-Path $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
    $sevenZ = 'C:\Program Files\7-Zip\7z.exe'
    if (Test-Path $sevenZ) {
        & $sevenZ a -tzip -mx=5 $zipPath (Join-Path $Destination '*') | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Falha ao compactar ZIP portátil com 7-Zip ($LASTEXITCODE)." }
    } else {
        $minZipTime = [DateTime]::new(1980, 1, 1, 0, 0, 0, [DateTimeKind]::Utc)
        Get-ChildItem -LiteralPath $Destination -Recurse -File | Where-Object { $_.LastWriteTimeUtc -lt $minZipTime } | ForEach-Object {
            $_.LastWriteTimeUtc = $minZipTime
        }
        Compress-Archive -Path (Join-Path $Destination '*') -DestinationPath $zipPath -Force
    }
    $zipHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host "ZIP portátil atualizado: $zipPath"
    Write-Host "SHA-256 (ZIP): $zipHash"
}
