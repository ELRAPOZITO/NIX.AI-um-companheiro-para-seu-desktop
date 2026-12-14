[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$MsixPath,
    [string]$CertPath = '',
    [switch]$Uninstall
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($Uninstall) {
    $pkgs = Get-AppxPackage | Where-Object { $_.Name -eq 'NIXLABS.NixAmberBETA' }
    if (-not $pkgs) {
        Write-Host "Nenhum pacote MSIX da NIX Amber está instalado."
        exit 0
    }
    foreach ($p in $pkgs) {
        Write-Host "Removendo $($p.PackageFullName)..."
        Remove-AppxPackage -Package $p.PackageFullName
    }
    Write-Host "Desinstalação limpa concluída."
    exit 0
}

if (-not (Test-Path -LiteralPath $MsixPath)) {
    throw "Pacote MSIX não encontrado: $MsixPath"
}

if ($CertPath -and (Test-Path -LiteralPath $CertPath)) {
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator)
    if ($isAdmin) {
        Write-Host "Instalando certificado de teste local em LocalMachine\TrustedPeople..."
        Import-Certificate -FilePath $CertPath -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
    } else {
        Write-Host "Sem privilégio administrativo: instalando certificado em CurrentUser\TrustedPeople..."
        Import-Certificate -FilePath $CertPath -CertStoreLocation 'Cert:\CurrentUser\TrustedPeople' | Out-Null
    }
}

Write-Host "Instalando pacote MSIX: $MsixPath"
Add-AppxPackage -Path $MsixPath -ForceApplicationShutdown
$installed = Get-AppxPackage | Where-Object { $_.Name -eq 'NIXLABS.NixAmberBETA' } | Select-Object -First 1
if (-not $installed) {
    throw "Pacote não encontrado após Add-AppxPackage."
}
Write-Host "Instalado com sucesso:"
Write-Host "  PackageFullName   : $($installed.PackageFullName)"
Write-Host "  PackageFamilyName : $($installed.PackageFamilyName)"
Write-Host "  Version           : $($installed.Version)"
Write-Host "  InstallLocation   : $($installed.InstallLocation)"
