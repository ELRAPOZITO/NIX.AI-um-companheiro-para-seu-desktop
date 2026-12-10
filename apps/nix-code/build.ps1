[CmdletBinding()]
param(
    [string]$InnoCompiler = "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'dist'),
    [string]$DotnetPath = 'dotnet'
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-Exit([string]$Step) {
    if ($LASTEXITCODE -ne 0) { throw "$Step falhou (código $LASTEXITCODE)." }
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$config = Join-Path $PSScriptRoot 'NuGet.Config'
$desktop = Join-Path $PSScriptRoot 'Desktop/Desktop.csproj'
$checks = Join-Path $PSScriptRoot 'Checks/Checks.csproj'
$out = [IO.Path]::GetFullPath($OutputDirectory)
$stage = Join-Path $out ('stage-' + [Guid]::NewGuid().ToString('N'))
$payload = Join-Path $stage 'portable'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_GENERATE_ASPNET_CERTIFICATE = 'false'
$env:NIX_CODE_TEST_GIT = (Get-Command git.exe -ErrorAction Stop).Source
$timer = [Diagnostics.Stopwatch]::StartNew()
New-Item -Force -ItemType Directory -Path $payload | Out-Null

& $DotnetPath --version
Assert-Exit 'SDK'
& $DotnetPath restore $checks --configfile $config --nologo
Assert-Exit 'Restore de testes'
& $DotnetPath run --project $checks --configuration Release --no-restore
Assert-Exit 'Testes'
& $DotnetPath restore $desktop --configfile $config --runtime win-x64 -p:SelfContained=true -p:RuntimeFrameworkVersion=10.0.16 --nologo
Assert-Exit 'Restore Windows'
& $DotnetPath publish $desktop --configuration Release --runtime win-x64 --self-contained true --no-restore -p:RuntimeFrameworkVersion=10.0.16 -p:DebugType=None -o $payload --nologo
Assert-Exit 'Compilação Windows'
node (Join-Path $PSScriptRoot 'Face/test-face.mjs') (Join-Path $payload 'organic-face')
Assert-Exit 'Testes do rosto original'
Copy-Item -LiteralPath (Join-Path $repo 'LICENSE') -Destination (Join-Path $payload 'LICENSE.txt') -Force
$dotnetDirectory = Split-Path -Parent (Get-Command $DotnetPath -ErrorAction Stop).Source
Copy-Item -LiteralPath (Join-Path $dotnetDirectory 'LICENSE.txt') -Destination (Join-Path $payload 'DOTNET-LICENSE.txt') -Force
Copy-Item -LiteralPath (Join-Path $dotnetDirectory 'ThirdPartyNotices.txt') -Destination (Join-Path $payload 'DOTNET-THIRD-PARTY-NOTICES.txt') -Force
$docs = Join-Path $repo 'docs/windows'
$notes = @('INSTALLATION-WINDOWS.md','COMPATIBILITY-WINDOWS.md','RELEASE-NOTES-WINDOWS.md')
foreach ($name in $notes) {
    $document = Join-Path $docs $name
    Copy-Item -LiteralPath $document -Destination $payload -Force
    Copy-Item -LiteralPath $document -Destination $out -Force
}
$zip = Join-Path $out 'NIX-Code-1.0.0-Windows-x64-Portable.zip'
Compress-Archive -Path (Join-Path $payload '*') -DestinationPath $zip -Force

$inno = (Resolve-Path -LiteralPath $InnoCompiler).Path
& $inno /Q "/DPayload=$payload" "/DOutput=$out" (Join-Path $PSScriptRoot 'installer/NixCode.iss')
Assert-Exit 'Instalador EXE'

$setup = Join-Path $out 'NIX-Code-1.0.0-Windows-x64-Setup.exe'
$artifacts = $setup, $zip
$lines = foreach ($artifact in $artifacts) {
    $item = Get-Item -LiteralPath $artifact
    if ($item.Length -le 0) { throw "Artefato vazio: $artifact" }
    $hash = Get-FileHash -LiteralPath $artifact -Algorithm SHA256
    '{0}  {1}' -f $hash.Hash.ToLowerInvariant(), $item.Name
}
$lines | Set-Content -LiteralPath (Join-Path $out 'SHA256SUMS-Windows.txt') -Encoding ascii
Get-Item -LiteralPath $artifacts | Select-Object Name, Length
Write-Host ('Concluído em {0:N1} s' -f $timer.Elapsed.TotalSeconds)
Write-Host "Aplicativo extraído em $payload"
