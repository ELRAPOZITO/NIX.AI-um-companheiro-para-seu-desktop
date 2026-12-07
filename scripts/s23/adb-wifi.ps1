#Requires -Version 5.1
<#
.SYNOPSIS
    Gerenciador portatil de conexao ADB sem fio (LAN) para o NIX (Samsung Galaxy S23 Ultra / SM-S918B).
.DESCRIPTION
    Reutiliza a instalacao existente do Android SDK Platform-Tools sem baixar duplicatas.
    Restrito estritamente a enderecos de rede local (RFC 1918). Nunca expoe ADB a internet.
.EXAMPLE
    .\adb-wifi.ps1 status
    .\adb-wifi.ps1 connect 192.168.18.87:41235
    .\adb-wifi.ps1 pair 192.168.18.87:37123 123456
    .\adb-wifi.ps1 verify
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet("status", "connect", "pair", "reconnect", "verify", "shell")]
    [string]$Action = "status",

    [Parameter(Position = 1)]
    [string]$Target = "",

    [Parameter(Position = 2)]
    [string]$Code = "",

    [string]$AdbPath = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Resolve-AdbPath {
    param([string]$ExplicitPath)
    $candidates = @()
    if ($ExplicitPath) { $candidates += $ExplicitPath }
    if ($env:NIX_ADB_PATH) { $candidates += $env:NIX_ADB_PATH }
    $candidates += "C:\Users\foxne\Downloads\platform-tools-latest-windows\platform-tools\adb.exe"
    if ($env:ANDROID_HOME) { $candidates += (Join-Path $env:ANDROID_HOME "platform-tools\adb.exe") }
    if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe") }

    foreach ($c in $candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) {
            return (Resolve-Path -LiteralPath $c).Path
        }
    }
    $cmd = Get-Command adb.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "adb.exe nao encontrado. Defina NIX_ADB_PATH ou passe -AdbPath."
}

function Assert-PrivateLanEndpoint {
    param([string]$Endpoint)
    if ($Endpoint -notmatch '^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}):(\d{1,5})$') {
        throw "Endpoint invalido '$Endpoint'. Use o formato IP:PORTA (ex.: 192.168.18.87:41235)."
    }
    $ip = $Matches[1]
    $port = [int]$Matches[2]
    if ($port -lt 1 -or $port -gt 65535) {
        throw "Porta invalida: $port."
    }
    $octets = $ip.Split('.') | ForEach-Object { [int]$_ }
    $isPrivate = (
        ($octets[0] -eq 10) -or
        ($octets[0] -eq 172 -and $octets[1] -ge 16 -and $octets[1] -le 31) -or
        ($octets[0] -eq 192 -and $octets[1] -eq 168)
    )
    if (-not $isPrivate) {
        throw "Seguranca: endpoint '$Endpoint' fora da rede local privada (RFC 1918). Conexao bloqueada."
    }
}

$adb = Resolve-AdbPath -ExplicitPath $AdbPath
$stateFile = Join-Path $env:USERPROFILE ".android\nix-s23-last-endpoint.txt"

function Get-ConnectedS23Serial {
    $lines = & $adb devices -l
    foreach ($line in $lines) {
        if ($line -match '^(\S+)\s+device\b.*model:SM_S918B\b') {
            return $Matches[1]
        }
    }
    foreach ($line in $lines) {
        if ($line -match '^(\S+)\s+device\b') {
            return $Matches[1]
        }
    }
    return $null
}

switch ($Action) {
    "status" {
        Write-Host "ADB: $adb"
        & $adb version
        Write-Host "--- mDNS services ---"
        & $adb mdns services
        Write-Host "--- Devices ---"
        & $adb devices -l
        if (Test-Path -LiteralPath $stateFile) {
            Write-Host "Ultimo endpoint salvo: $(Get-Content -LiteralPath $stateFile -Raw)"
        }
    }

    "pair" {
        if (-not $Target -or -not $Code) {
            throw "Uso: .\adb-wifi.ps1 pair <IP:PORTA_PAREAMENTO> <CODIGO_6_DIGITOS>"
        }
        Assert-PrivateLanEndpoint -Endpoint $Target
        Write-Host "Pareando com $Target ..."
        & $adb pair $Target $Code
    }

    "connect" {
        if (-not $Target) {
            throw "Uso: .\adb-wifi.ps1 connect <IP:PORTA>"
        }
        Assert-PrivateLanEndpoint -Endpoint $Target
        Write-Host "Conectando a $Target ..."
        & $adb connect $Target
        Set-Content -LiteralPath $stateFile -Value $Target -NoNewline
        & $adb devices -l
    }

    "reconnect" {
        $existing = Get-ConnectedS23Serial
        if ($existing) {
            Write-Host "Ja conectado: $existing"
            & $adb devices -l
            break
        }
        $mdns = & $adb mdns services
        $discovered = $null
        foreach ($line in $mdns) {
            if ($line -match '_adb-tls-connect\._tcp\s+(\d+\.\d+\.\d+\.\d+:\d+)') {
                $discovered = $Matches[1]
                break
            }
        }
        if ($discovered) {
            Assert-PrivateLanEndpoint -Endpoint $discovered
            Write-Host "Descoberto via mDNS: $discovered"
            & $adb connect $discovered
            Set-Content -LiteralPath $stateFile -Value $discovered -NoNewline
            & $adb devices -l
            break
        }
        if (Test-Path -LiteralPath $stateFile) {
            $saved = (Get-Content -LiteralPath $stateFile -Raw).Trim()
            if ($saved) {
                Assert-PrivateLanEndpoint -Endpoint $saved
                Write-Host "Tentando ultimo endpoint salvo: $saved"
                & $adb connect $saved
                & $adb devices -l
                break
            }
        }
        Write-Warning "Nenhum dispositivo descoberto via mDNS nem endpoint salvo. Informe IP:PORTA da Depuracao sem fio."
        & $adb devices -l
        exit 1
    }

    "verify" {
        $serial = Get-ConnectedS23Serial
        if (-not $serial) {
            throw "Nenhum dispositivo conectado. Execute 'connect <IP:PORTA>' primeiro."
        }
        Write-Host "=== Validando conexao real com $serial ==="
        & $adb devices -l
        $model = (& $adb -s $serial shell getprop ro.product.model).Trim()
        $device = (& $adb -s $serial shell getprop ro.product.device).Trim()
        $android = (& $adb -s $serial shell getprop ro.build.version.release).Trim()
        $sdk = (& $adb -s $serial shell getprop ro.build.version.sdk).Trim()
        Write-Host "Modelo: $model | Device: $device | Android: $android (API $sdk)"
        if ($model -ne "SM-S918B") {
            Write-Warning "ATENCAO: Dispositivo conectado ($model) NAO e SM-S918B!"
        }
        $tmpLocal = Join-Path $env:TEMP "nix-adb-roundtrip.txt"
        $tmpBack = Join-Path $env:TEMP "nix-adb-roundtrip-back.txt"
        $payload = "nix-adb-verify-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
        Set-Content -LiteralPath $tmpLocal -Value $payload -NoNewline
        & $adb -s $serial push $tmpLocal /data/local/tmp/nix-adb-roundtrip.txt
        & $adb -s $serial pull /data/local/tmp/nix-adb-roundtrip.txt $tmpBack
        $returned = (Get-Content -LiteralPath $tmpBack -Raw).Trim()
        & $adb -s $serial shell rm -f /data/local/tmp/nix-adb-roundtrip.txt
        Remove-Item -Force -ErrorAction SilentlyContinue $tmpLocal, $tmpBack
        if ($returned -ne $payload) {
            throw "Falha no teste push/pull: esperado '$payload', recebido '$returned'."
        }
        Write-Host "Teste push/pull: OK ($payload)"
        $nixPkgs = & $adb -s $serial shell pm list packages nix
        Write-Host "Pacotes NIX instalados:"
        if ($nixPkgs) { $nixPkgs } else { Write-Host "  (nenhum pacote *nix* encontrado)" }
    }

    "shell" {
        $serial = Get-ConnectedS23Serial
        if (-not $serial) {
            throw "Nenhum dispositivo conectado."
        }
        if (-not $Target) {
            throw "Informe o comando shell entre aspas."
        }
        & $adb -s $serial shell $Target
    }
}
