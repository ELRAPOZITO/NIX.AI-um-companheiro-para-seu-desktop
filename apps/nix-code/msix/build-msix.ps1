[CmdletBinding()]
param(
    [string]$OutputDirectory = '',
    [string]$IdentityFile = '',
    [string]$Version = '',
    [string]$PackageIdentityName = '',
    [string]$Publisher = '',
    [string]$PublisherDisplayName = '',
    [string]$RuntimeCacheRoot = 'C:\Projects\NIX-Amber-Runtime',
    [string]$StorePromoDirectory = '',
    [string]$DotnetPath = '',
    [switch]$LocalTestSign,
    [switch]$SkipTests,
    [switch]$KeepStage
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-Exit([string]$Step) {
    if ($LASTEXITCODE -ne 0) { throw "$Step falhou (código $LASTEXITCODE)." }
}

function Resolve-Tool([string]$Name, [string[]]$Candidates) {
    foreach ($candidate in $Candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "Ferramenta obrigatória não encontrada: $Name"
}

function Resolve-WindowsSdkTool([string]$ExeName) {
    $kitsBin = 'C:\Program Files (x86)\Windows Kits\10\bin'
    if (Test-Path -LiteralPath $kitsBin) {
        $match = Get-ChildItem -LiteralPath $kitsBin -Directory -ErrorAction SilentlyContinue |
            Sort-Object Name -Descending |
            ForEach-Object { Join-Path $_.FullName "x64\$ExeName" } |
            Where-Object { Test-Path -LiteralPath $_ } |
            Select-Object -First 1
        if ($match) { return $match }
    }
    $cmd = Get-Command $ExeName -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "Ferramenta do Windows 11 SDK não encontrada: $ExeName. Instale o Windows 11 SDK (Microsoft.WindowsSDK.10.0.26100)."
}

function Ensure-LlamaRuntime([string]$Kind, [string]$DestDir, [string]$CacheRoot) {
    $pinned = @{
        cpu = @{
            Folder = 'llama-b12992-cpu'
            Url = 'https://github.com/ggml-org/llama.cpp/releases/download/b12992/llama-b12992-bin-win-cpu-x64.zip'
            Sha256 = '4994022989e180c0d3948a944a441a0d6a7c8dc9fc6fa63cf99bfbb1560b44e6'
        }
        vulkan = @{
            Folder = 'llama-b12992-vulkan'
            Url = 'https://github.com/ggml-org/llama.cpp/releases/download/b12992/llama-b12992-bin-win-vulkan-x64.zip'
            Sha256 = '9351d0a9e08d10b516913cf68a80c41e1885012fc9f08532a60b0f80fb9b4e3c'
        }
    }
    $spec = $pinned[$Kind]
    $sourceDir = Join-Path $CacheRoot $spec.Folder
    if (-not (Test-Path -LiteralPath (Join-Path $sourceDir 'llama-server.exe'))) {
        New-Item -ItemType Directory -Force -Path $sourceDir | Out-Null
        $zipPath = Join-Path $CacheRoot "$($spec.Folder).zip"
        if (-not (Test-Path -LiteralPath $zipPath)) {
            Write-Host "Baixando runtime llama.cpp ($Kind) oficial b12992..."
            Invoke-WebRequest -Uri $spec.Url -OutFile $zipPath -UseBasicParsing
        }
        $actualHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actualHash -ne $spec.Sha256) {
            Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue
            throw "SHA-256 inválido para runtime $Kind. Esperado $($spec.Sha256), obtido $actualHash."
        }
        Expand-Archive -LiteralPath $zipPath -DestinationPath $sourceDir -Force
    }

    New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
    $patterns = @(
        'llama-server.exe',
        'llama-server-impl.dll',
        'llama.dll',
        'llama-common.dll',
        'mtmd.dll',
        'ggml.dll',
        'ggml-base.dll',
        'ggml-cpu-*.dll',
        'ggml-rpc.dll',
        'libomp.dll',
        'LICENSE*'
    )
    if ($Kind -eq 'vulkan') {
        $patterns += 'ggml-vulkan.dll'
    }
    foreach ($pattern in $patterns) {
        Get-ChildItem -LiteralPath $sourceDir -Filter $pattern -File -ErrorAction SilentlyContinue | ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $DestDir $_.Name) -Force
        }
    }

    $serverExe = Join-Path $DestDir 'llama-server.exe'
    if (-not (Test-Path -LiteralPath $serverExe)) {
        throw "llama-server.exe não encontrado após staging em $DestDir"
    }
    # Smoke-test staged binary so missing DLLs fail fast during build
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $verOut = & $serverExe --version 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Verificação de runtime staged ($Kind) falhou (código $LASTEXITCODE): $verOut"
        }
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

$nixCodeDir = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($OutputDirectory)) { $OutputDirectory = Join-Path $nixCodeDir 'dist\msix' }
if ([string]::IsNullOrWhiteSpace($IdentityFile)) { $IdentityFile = Join-Path $PSScriptRoot 'store-identity.json' }
$repoRoot = (Resolve-Path (Join-Path $nixCodeDir '..\..')).Path
$electronDir = Join-Path $nixCodeDir 'Electron'
$desktopProj = Join-Path $nixCodeDir 'Desktop\Desktop.csproj'
$checksProj = Join-Path $nixCodeDir 'Checks\Checks.csproj'
$nugetConfig = Join-Path $nixCodeDir 'NuGet.Config'

$dotnet = Resolve-Tool 'dotnet' @($DotnetPath, 'C:\Tools\dotnet-10\dotnet.exe')
$node = Resolve-Tool 'node' @('C:\Tools\node-v24\node.exe')
$npm = Resolve-Tool 'npm.cmd' @('C:\Tools\node-v24\npm.cmd')
$git = Resolve-Tool 'git.exe' @('C:\Program Files\Git\cmd\git.exe')
$makeappx = Resolve-WindowsSdkTool 'makeappx.exe'
$makepri = Resolve-WindowsSdkTool 'makepri.exe'
$signtool = Resolve-WindowsSdkTool 'signtool.exe'

$dotnetDir = Split-Path -Parent $dotnet
$nodeDir = Split-Path -Parent $node
$gitDir = Split-Path -Parent $git
$env:DOTNET_ROOT = $dotnetDir
$env:PATH = "$dotnetDir;$nodeDir;$gitDir;$env:PATH"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_GENERATE_ASPNET_CERTIFICATE = 'false'
$env:NIX_CODE_TEST_GIT = $git

$identity = Get-Content -LiteralPath $IdentityFile -Raw -Encoding UTF8 | ConvertFrom-Json
$pkgName = if ($PackageIdentityName) { $PackageIdentityName } else { $identity.packageIdentityName }
$pkgPub = if ($Publisher) { $Publisher } else { $identity.publisher }
$pkgPubDisplay = if ($PublisherDisplayName) { $PublisherDisplayName } else { $identity.publisherDisplayName }
$pkgDisplay = $identity.displayName
$pkgDesc = $identity.description
$pkgVer = if ($Version) { $Version } else { $identity.version }
$minWin = $identity.minWindowsVersion
$maxWin = $identity.maxWindowsVersionTested

if ($pkgVer -notmatch '^\d+\.\d+\.\d+\.\d+$') {
    throw "Versão MSIX inválida '$pkgVer'. Use o formato de 4 partes (ex.: 1.0.0.0)."
}

$timer = [Diagnostics.Stopwatch]::StartNew()
$outDir = [IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$stageRoot = Join-Path $PSScriptRoot ('stage\msix-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$payloadDir = Join-Path $stageRoot 'pkg'
$amberDir = Join-Path $payloadDir 'amber'
$codeDir = Join-Path $payloadDir 'code'
$runtimesDir = Join-Path $payloadDir 'runtimes'
$assetsDir = Join-Path $payloadDir 'Assets'
$licensesDir = Join-Path $payloadDir 'licenses'
New-Item -ItemType Directory -Force -Path $payloadDir, $codeDir, $runtimesDir, $assetsDir, $licensesDir | Out-Null

Write-Host "=== NIX Microsoft Store Edition — Build MSIX x64 ==="
Write-Host "Identidade: $pkgName | Publisher: $pkgPub | Versão: $pkgVer"
if ($identity.isProvisional -and (-not $PackageIdentityName) -and (-not $Publisher)) {
    Write-Warning "Usando identidade PROVISORIA de store-identity.json. Substitua pelos valores reais do Microsoft Partner Center antes da submissao."
}

try {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        if (-not $SkipTests) {
            Write-Host "[1/8] Executando testes C# (Checks)..."
            & $dotnet restore $checksProj --configfile $nugetConfig --nologo
            Assert-Exit 'Restore Checks'
            & $dotnet run --project $checksProj --configuration Release --no-restore
            Assert-Exit 'Testes C# (Checks)'
        }

        Write-Host "[2/8] Compilando NIX Code (WinForms .NET 10 self-contained win-x64)..."
        & $dotnet restore $desktopProj --configfile $nugetConfig --runtime win-x64 -p:SelfContained=true -p:RuntimeFrameworkVersion=10.0.16 --nologo
        Assert-Exit 'Restore NIX Code'
        & $dotnet publish $desktopProj --configuration Release --runtime win-x64 --self-contained true --no-restore -p:RuntimeFrameworkVersion=10.0.16 -p:DebugType=None -o $codeDir --nologo
        Assert-Exit 'Publish NIX Code'

        if (-not $SkipTests) {
            Write-Host "[3/8] Validando Organic Face e testes da NIX Amber Electron..."
            & $node (Join-Path $nixCodeDir 'Face\test-face.mjs') (Join-Path $codeDir 'organic-face')
            Assert-Exit 'Testes Organic Face'
            Push-Location $electronDir
            try {
                if (-not (Test-Path -LiteralPath (Join-Path $electronDir 'node_modules'))) {
                    & $npm ci
                    Assert-Exit 'npm ci Electron'
                }
                & $npm test
                Assert-Exit 'Testes Electron (npm test)'
            } finally {
                Pop-Location
            }
        }

        Write-Host "[4/8] Compilando NIX Amber (Electron + NIX.ChatBridge self-contained win-x64)..."
        Push-Location $electronDir
        try {
            & $node build.mjs --self-contained --portable $amberDir
            Assert-Exit 'Build NIX Amber Electron self-contained'
        } finally {
            Pop-Location
        }
    } finally {
        $ErrorActionPreference = $prevEap
    }

    Write-Host "[5/8] Preparando runtimes llama.cpp b12992 (CPU + Vulkan) somente-leitura..."
    Ensure-LlamaRuntime -Kind 'cpu' -DestDir (Join-Path $runtimesDir 'llama-cpu') -CacheRoot $RuntimeCacheRoot
    Ensure-LlamaRuntime -Kind 'vulkan' -DestDir (Join-Path $runtimesDir 'llama-vulkan') -CacheRoot $RuntimeCacheRoot

    Write-Host "[6/8] Copiando licenças, avisos legais e gerando assets oficiais MSIX..."
    Copy-Item -LiteralPath (Join-Path $repoRoot 'LICENSE') -Destination (Join-Path $licensesDir 'LICENSE-GPL-3.0.txt') -Force
    if (Test-Path -LiteralPath (Join-Path $repoRoot 'LICENSES')) {
        Copy-Item -LiteralPath (Join-Path $repoRoot 'LICENSES') -Destination (Join-Path $licensesDir 'LICENSES') -Recurse -Force
    }
    foreach ($dnFile in @('LICENSE.txt', 'ThirdPartyNotices.txt')) {
        $src = Join-Path $dotnetDir $dnFile
        if (Test-Path -LiteralPath $src) {
            Copy-Item -LiteralPath $src -Destination (Join-Path $licensesDir "DOTNET-$dnFile") -Force
        }
    }
    foreach ($elLic in @('LICENSE', 'LICENSES.chromium.html')) {
        $src = Join-Path $amberDir $elLic
        if (Test-Path -LiteralPath $src) {
            Copy-Item -LiteralPath $src -Destination (Join-Path $licensesDir "ELECTRON-$elLic") -Force
        }
    }

    $sourceIcon = Join-Path $repoRoot 'assets\brand\nix-app-icon.png'
    $genParams = @{
        SourceIcon = $sourceIcon
        AssetsDirectory = $assetsDir
    }
    if (-not [string]::IsNullOrWhiteSpace($StorePromoDirectory)) {
        $genParams['StorePromoDirectory'] = $StorePromoDirectory
    }
    & (Join-Path $PSScriptRoot 'generate-assets.ps1') @genParams

    Write-Host "[7/8] Gerando AppxManifest.xml e resources.pri (makepri.exe)..."
    $manifestXml = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AppxManifest.template.xml') -Raw -Encoding UTF8
    $replacements = @{
        '{{PACKAGE_IDENTITY_NAME}}'    = [Security.SecurityElement]::Escape($pkgName)
        '{{PUBLISHER}}'                = [Security.SecurityElement]::Escape($pkgPub)
        '{{VERSION}}'                  = [Security.SecurityElement]::Escape($pkgVer)
        '{{DISPLAY_NAME}}'             = [Security.SecurityElement]::Escape($pkgDisplay)
        '{{PUBLISHER_DISPLAY_NAME}}'   = [Security.SecurityElement]::Escape($pkgPubDisplay)
        '{{DESCRIPTION}}'              = [Security.SecurityElement]::Escape($pkgDesc)
        '{{MIN_WINDOWS_VERSION}}'      = [Security.SecurityElement]::Escape($minWin)
        '{{MAX_WINDOWS_VERSION_TESTED}}' = [Security.SecurityElement]::Escape($maxWin)
    }
    foreach ($kv in $replacements.GetEnumerator()) {
        $manifestXml = $manifestXml.Replace($kv.Key, $kv.Value)
    }
    $manifestPath = Join-Path $payloadDir 'AppxManifest.xml'
    [IO.File]::WriteAllText($manifestPath, $manifestXml, (New-Object Text.UTF8Encoding($false)))

    $priConfig = Join-Path $stageRoot 'priconfig.xml'
    $priOutput = Join-Path $payloadDir 'resources.pri'
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $makepri createconfig /cf $priConfig /dq pt-BR_en-US /pv 10.0.0 /o
        Assert-Exit 'makepri createconfig'
        # Single-package MSIX: remove <packaging> auto-split block so all assets stay in one unified resources.pri
        $priXml = Get-Content -LiteralPath $priConfig -Raw -Encoding UTF8
        $priXml = [regex]::Replace($priXml, '<packaging>[\s\S]*?</packaging>', '')
        [IO.File]::WriteAllText($priConfig, $priXml, (New-Object Text.UTF8Encoding($false)))
        & $makepri new /pr $payloadDir /cf $priConfig /mn $manifestPath /of $priOutput /o
        Assert-Exit 'makepri new'

        Write-Host "[8/8] Empacotando MSIX x64 (makeappx.exe)..."
        $safeSlug = ($pkgDisplay -replace '[^A-Za-z0-9]+', '-').Trim('-')
        $storeMsix = Join-Path $outDir "$safeSlug-$pkgVer-x64-StoreSubmission.msix"
        if (Test-Path -LiteralPath $storeMsix) { Remove-Item -LiteralPath $storeMsix -Force }
        & $makeappx pack /d $payloadDir /p $storeMsix /o
        Assert-Exit 'makeappx pack'

        $artifacts = [System.Collections.Generic.List[string]]::new()
        $artifacts.Add($storeMsix)

        if ($LocalTestSign) {
            Write-Host "Assinando cópia de teste local (certificado autoassinado de desenvolvimento — NÃO usar na Microsoft Store)..."
            $localMsix = Join-Path $outDir "$safeSlug-$pkgVer-x64-LocalTest.msix"
            Copy-Item -LiteralPath $storeMsix -Destination $localMsix -Force

            $cert = Get-ChildItem -Path Cert:\CurrentUser\My |
                Where-Object { $_.Subject -eq $pkgPub -and $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date).AddDays(7) } |
                Sort-Object NotAfter -Descending |
                Select-Object -First 1

            if (-not $cert) {
                $cert = New-SelfSignedCertificate `
                    -Type Custom `
                    -Subject $pkgPub `
                    -FriendlyName "$pkgDisplay Local MSIX Test Cert ($pkgPub)" `
                    -KeyUsage DigitalSignature `
                    -CertStoreLocation 'Cert:\CurrentUser\My' `
                    -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}') `
                    -NotAfter (Get-Date).AddYears(2)
            }

            $cerPath = Join-Path $outDir "$safeSlug-LocalTest-DevCert.cer"
            Export-Certificate -Cert $cert -FilePath $cerPath -Force | Out-Null

            & $signtool sign /fd SHA256 /sha1 $cert.Thumbprint $localMsix
            Assert-Exit 'signtool sign (LocalTest MSIX)'

            $artifacts.Add($localMsix)
            Write-Host "Certificado público de teste local exportado em: $cerPath"
        }
    } finally {
        $ErrorActionPreference = $prevEap
    }

    $hashLines = foreach ($art in $artifacts) {
        $item = Get-Item -LiteralPath $art
        $hash = (Get-FileHash -LiteralPath $art -Algorithm SHA256).Hash.ToLowerInvariant()
        '{0}  {1}' -f $hash, $item.Name
    }
    $hashFile = Join-Path $outDir 'SHA256SUMS-MSIX.txt'
    $hashLines | Set-Content -LiteralPath $hashFile -Encoding ascii

    Write-Host ""
    Write-Host "=== MSIX concluído em $([Math]::Round($timer.Elapsed.TotalSeconds, 1)) s ==="
    foreach ($art in $artifacts) {
        $fi = Get-Item -LiteralPath $art
        $mb = [Math]::Round($fi.Length / 1MB, 2)
        Write-Host ("  {0} ({1} MB)" -f $fi.FullName, $mb)
    }
    Write-Host "  Checksums: $hashFile"
} finally {
    if (-not $KeepStage -and (Test-Path -LiteralPath $stageRoot)) {
        Remove-Item -LiteralPath $stageRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
