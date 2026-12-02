[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $NotebookCertificate,
    [Parameter(Mandatory)] [string] $OutputFile,
    [string] $SigningDirectory = (Join-Path $env:LOCALAPPDATA 'NIX/Signing')
)
$ErrorActionPreference = 'Stop'
$destination = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputFile)
if (Test-Path -LiteralPath $destination) { throw 'O destino já existe.' }
if ([IO.Path]::GetExtension($destination) -ne '.p7m') { throw 'Use um destino .p7m fora do checkout.' }
$parent = Split-Path -Parent $destination
for ($directory = Get-Item -LiteralPath $parent; $null -ne $directory; $directory = $directory.Parent) {
    if (Test-Path -LiteralPath (Join-Path $directory.FullName '.git')) {
        throw 'Escolha uma pasta fora do repositório Git.'
    }
}
$recipient = (Resolve-Path -LiteralPath $NotebookCertificate).Path
$secured = (Get-Content -LiteralPath (Join-Path $SigningDirectory 'nix-release.dpapi') -Raw).Trim() | ConvertTo-SecureString
try {
    $password = [Net.NetworkCredential]::new('', $secured).Password
    $store = Join-Path $SigningDirectory 'nix-release.p12'
    $cert = [Security.Cryptography.X509Certificates.X509Certificate2]::new(
        $store, $password, [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet
    )
    try {
        $fingerprint = $cert.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256).ToLowerInvariant()
        if (-not $cert.HasPrivateKey -or $fingerprint -ne '71238ad03550bc2f4d024487e988613ed6b272190bbca64f533655020848e467') {
            throw 'O PKCS#12 não contém a chave de assinatura esperada.'
        }
        $payload = @{
            alias = 'nix-release'
            sha256 = $fingerprint
            password = $password
            pkcs12 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($store))
        } | ConvertTo-Json -Compress
        Protect-CmsMessage -To $recipient -Content $payload -OutFile $destination
        Get-FileHash -Algorithm SHA256 -LiteralPath $destination
    } finally {
        $cert.Dispose()
    }
} finally {
    $payload = $null
    $password = $null
    $secured.Dispose()
}
