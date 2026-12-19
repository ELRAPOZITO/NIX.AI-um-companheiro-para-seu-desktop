param([Parameter(Mandatory)][string]$Portable, [Parameter(Mandatory)][string]$Inno,
      [Parameter(Mandatory)][string]$WebView2, [Parameter(Mandatory)][string]$Icon,
      [Parameter(Mandatory)][string]$Output, [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{7,40}$')][string]$Revision,
      [switch]$PreservePortableExecutable)

$ErrorActionPreference = 'Stop'
$build = Join-Path $PSScriptRoot 'build'
New-Item -ItemType Directory -Force -Path $build, $Output | Out-Null
$assets = Join-Path $Portable 'resources\app\dist\ui'
$fonts = Join-Path $assets 'Fonts'
$preview = Join-Path $Output 'Previa-Interativa.html'
$index = Join-Path $build 'index.html'
$payload = Join-Path $build 'payload.exe'
$setup = Join-Path $Output 'NIX-Amber-Setup-x64.exe'
$core = Join-Path $WebView2 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$forms = Join-Path $WebView2 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
$loader = Join-Path $WebView2 'runtimes\win-x64\native\WebView2Loader.dll'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$app = Join-Path $Portable 'NIX Amber.exe'

node (Join-Path $PSScriptRoot 'preview.mjs') $PSScriptRoot $assets $preview $Revision
if ($LASTEXITCODE) { exit $LASTEXITCODE }
Copy-Item -LiteralPath $preview -Destination $index
if (-not $PreservePortableExecutable) {
  $info = (Get-Item -LiteralPath $app).VersionInfo
  if ($info.ProductName -ne 'Nix & Amber' -or $info.ProductVersion -ne "0.1.0+$Revision") {
    $metadata = Join-Path $build 'version'
    New-Item -ItemType Directory -Force -Path $metadata | Out-Null
    $source = Join-Path $metadata 'Version.cs'
    $donor = Join-Path $metadata 'NIX Amber.exe'
    $tool = Join-Path $build 'SetWindowsProductName.exe'
    $copyright = $info.LegalCopyright.Replace('\', '\\').Replace('"', '\"')
    @"
using System.Reflection;
[assembly: AssemblyTitle("Nix & Amber")]
[assembly: AssemblyProduct("Nix & Amber")]
[assembly: AssemblyCopyright("$copyright")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyInformationalVersion("0.1.0+$Revision")]
internal static class VersionSource { private static void Main() { } }
"@ | Set-Content -LiteralPath $source -Encoding UTF8
    & $compiler '/nologo' '/target:winexe' "/out:$donor" $source
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    & $compiler '/nologo' "/out:$tool" (Join-Path $PSScriptRoot 'SetWindowsProductName.cs')
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    & $tool $donor $app
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
  }
  $version = [Diagnostics.FileVersionInfo]::GetVersionInfo($app)
  if ($version.ProductName -ne 'Nix & Amber' -or $version.ProductVersion -ne "0.1.0+$Revision") {
    throw 'A revisão do executável portátil não corresponde à revisão do instalador.'
  }
}
& $Inno '/Qp' "/DPayload=$Portable" "/DOutput=$build" "/DRevision=$Revision" (Join-Path $PSScriptRoot 'Payload.iss')
if ($LASTEXITCODE) { exit $LASTEXITCODE }

$setupVersion = Join-Path $build 'SetupVersion.cs'
@"
using System.Reflection;
[assembly: AssemblyInformationalVersion("0.1.0+$Revision")]
"@ | Set-Content -LiteralPath $setupVersion -Encoding UTF8
$arguments = @('/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.dll',
  "/r:$core", "/r:$forms", "/win32icon:$Icon", "/out:$setup",
  "/resource:$core,Microsoft.Web.WebView2.Core.dll", "/resource:$forms,Microsoft.Web.WebView2.WinForms.dll",
  "/resource:$loader,WebView2Loader.dll", "/resource:$index,index.html", "/resource:$payload,payload.exe",
  (Join-Path $PSScriptRoot 'Setup.cs'), (Join-Path $PSScriptRoot 'WindowsFolderPicker.cs'), $setupVersion)
& $compiler @arguments
if ($LASTEXITCODE) { exit $LASTEXITCODE }

$licenses = @('Microsoft Edge WebView2 SDK', (Get-Content -LiteralPath (Join-Path $WebView2 'LICENSE.txt') -Raw),
  (Get-Content -LiteralPath (Join-Path $WebView2 'NOTICE.txt') -Raw), 'Fredoka',
  (Get-Content -LiteralPath (Join-Path $fonts 'OFL.txt') -Raw))
Set-Content -LiteralPath (Join-Path $Output 'Licencas-do-instalador.txt') -Value $licenses -Encoding UTF8
