[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$SourceIcon,
    [Parameter(Mandatory)][string]$AssetsDirectory,
    [string]$StorePromoDirectory
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

if (-not (Test-Path -LiteralPath $SourceIcon)) {
    throw "Ícone oficial não encontrado em: $SourceIcon"
}
New-Item -ItemType Directory -Force -Path $AssetsDirectory | Out-Null

$src = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $SourceIcon).Path)
try {
    function Save-SquarePng([int]$Size, [string]$Path, [double]$PaddingRatio = 0.08, [bool]$FillBg = $false) {
        $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        try {
            $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
            if ($FillBg) {
                $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#25201C'))
            } else {
                $g.Clear([System.Drawing.Color]::Transparent)
            }
            $pad = [int][Math]::Round($Size * $PaddingRatio)
            $inner = [Math]::Max(1, $Size - ($pad * 2))
            $g.DrawImage($src, $pad, $pad, $inner, $inner)
            $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally {
            $g.Dispose()
            $bmp.Dispose()
        }
    }

    function Save-WidePng([int]$Width, [int]$Height, [string]$Path, [string]$Title = '', [string]$Subtitle = '') {
        $bmp = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        try {
            $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
            $rect = New-Object System.Drawing.Rectangle(0, 0, $Width, $Height)
            $grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
                $rect,
                [System.Drawing.ColorTranslator]::FromHtml('#2C241E'),
                [System.Drawing.ColorTranslator]::FromHtml('#1B1612'),
                35.0)
            try { $g.FillRectangle($grad, $rect) } finally { $grad.Dispose() }

            if ([string]::IsNullOrEmpty($Title)) {
                $iconSize = [int][Math]::Round($Height * 0.72)
                $x = [int][Math]::Round(($Width - $iconSize) / 2)
                $y = [int][Math]::Round(($Height - $iconSize) / 2)
                $g.DrawImage($src, $x, $y, $iconSize, $iconSize)
            } else {
                $iconSize = [int][Math]::Round($Height * 0.56)
                $x = [int][Math]::Round($Width * 0.10)
                $y = [int][Math]::Round(($Height - $iconSize) / 2)
                $g.DrawImage($src, $x, $y, $iconSize, $iconSize)

                $textX = $x + $iconSize + [int][Math]::Round($Width * 0.045)
                $titleFont = New-Object System.Drawing.Font('Segoe UI', [single]($Height * 0.115), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
                $subFont = New-Object System.Drawing.Font('Segoe UI', [single]($Height * 0.045), [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
                $titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#FFF3BD'))
                $subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#D4C3B0'))
                try {
                    $g.DrawString($Title, $titleFont, $titleBrush, [single]$textX, [single]($Height * 0.34))
                    if (-not [string]::IsNullOrEmpty($Subtitle)) {
                        $textRect = New-Object System.Drawing.RectangleF($textX, ($Height * 0.52), ($Width - $textX - ($Width * 0.07)), ($Height * 0.35))
                        $g.DrawString($Subtitle, $subFont, $subBrush, $textRect)
                    }
                } finally {
                    $titleFont.Dispose(); $subFont.Dispose(); $titleBrush.Dispose(); $subBrush.Dispose()
                }
            }
            $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally {
            $g.Dispose()
            $bmp.Dispose()
        }
    }

    # Qualified scale variants required by MSIX AppxManifest, makepri.exe & WACK
    # (No duplicate unqualified base PNG so makepri.exe never reports PRI175 duplicate entries)
    $scales = @(
        @{ Suffix = '.scale-100'; Factor = 1.0  },
        @{ Suffix = '.scale-125'; Factor = 1.25 },
        @{ Suffix = '.scale-150'; Factor = 1.5  },
        @{ Suffix = '.scale-200'; Factor = 2.0  },
        @{ Suffix = '.scale-400'; Factor = 4.0  }
    )

    foreach ($s in $scales) {
        $f = $s.Factor
        $suf = $s.Suffix
        Save-SquarePng ([int][Math]::Round(50 * $f))  (Join-Path $AssetsDirectory "StoreLogo$suf.png")       0.06 $false
        Save-SquarePng ([int][Math]::Round(44 * $f))  (Join-Path $AssetsDirectory "Square44x44Logo$suf.png") 0.06 $false
        Save-SquarePng ([int][Math]::Round(71 * $f))  (Join-Path $AssetsDirectory "SmallTile$suf.png")       0.12 $false
        Save-SquarePng ([int][Math]::Round(150 * $f)) (Join-Path $AssetsDirectory "Square150x150Logo$suf.png") 0.14 $false
        Save-SquarePng ([int][Math]::Round(310 * $f)) (Join-Path $AssetsDirectory "LargeTile$suf.png")       0.18 $false
        Save-WidePng   ([int][Math]::Round(310 * $f)) ([int][Math]::Round(150 * $f)) (Join-Path $AssetsDirectory "Wide310x150Logo$suf.png")
    }

    foreach ($t in @(16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256)) {
        Save-SquarePng $t (Join-Path $AssetsDirectory "Square44x44Logo.targetsize-$t.png") 0.04 $false
        Save-SquarePng $t (Join-Path $AssetsDirectory "Square44x44Logo.targetsize-${t}_altform-unplated.png") 0.04 $false
    }

    if (-not [string]::IsNullOrWhiteSpace($StorePromoDirectory)) {
        New-Item -ItemType Directory -Force -Path $StorePromoDirectory | Out-Null
        Save-SquarePng 300  (Join-Path $StorePromoDirectory 'Store-Icon-300x300.png')  0.08 $true
        Save-SquarePng 1080 (Join-Path $StorePromoDirectory 'Store-BoxArt-1080x1080.png') 0.14 $true
        Save-WidePng 1920 1080 (Join-Path $StorePromoDirectory 'Store-Hero-1920x1080-PTBR.png') `
            'Nix Amber BETA' 'IA local-first para Windows · Rosto orgânico · Micro-IA embutida · GGUF (CPU & Vulkan) · NIX Code'
        Save-WidePng 1920 1080 (Join-Path $StorePromoDirectory 'Store-Hero-1920x1080-EN.png') `
            'Nix Amber BETA' 'Local-first AI companion for Windows · Organic Face · Built-in Micro-AI · GGUF (CPU & Vulkan) · NIX Code'
        Save-WidePng 2400 1200 (Join-Path $StorePromoDirectory 'Store-Promo-2400x1200.png') `
            'Nix Amber BETA' 'NIX LABS · Local-First AI · Organic Face · NIX Code · Open Source (GPL-3.0)'
    }
} finally {
    $src.Dispose()
}

Write-Host "MSIX visual assets generated in $AssetsDirectory ($((Get-ChildItem $AssetsDirectory -File).Count) files)."
