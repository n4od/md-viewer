<#
  Generates the icon set in src-tauri/icons from scratch with GDI+.
  No design tools or extra CLI packages required.

  Usage:  powershell -ExecutionPolicy Bypass -File scripts\make-icons.ps1
#>
[CmdletBinding()]
param(
    [string]$OutDir
)

$scriptRoot = $PSScriptRoot
if ([string]::IsNullOrEmpty($scriptRoot)) {
    $scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Definition
}
if ([string]::IsNullOrEmpty($OutDir)) {
    $OutDir = Join-Path $scriptRoot '..\src-tauri\icons'
}

Add-Type -AssemblyName System.Drawing

$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$bg      = [System.Drawing.Color]::FromArgb(255, 22, 26, 32)
$ink     = [System.Drawing.Color]::FromArgb(255, 230, 235, 242)
$accent  = [System.Drawing.Color]::FromArgb(255, 116, 203, 189)

function New-MarkBitmap {
    param([int]$Size)

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear([System.Drawing.Color]::Transparent)

    # Rounded square background.
    $pad = [Math]::Max(1, [int]($Size * 0.03))
    $rect = New-Object System.Drawing.Rectangle($pad, $pad, ($Size - 2 * $pad), ($Size - 2 * $pad))
    $radius = [int]($Size * 0.22)
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $radius * 2
    $path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
    $path.AddArc(($rect.Right - $d), $rect.Y, $d, $d, 270, 90)
    $path.AddArc(($rect.Right - $d), ($rect.Bottom - $d), $d, $d, 0, 90)
    $path.AddArc($rect.X, ($rect.Bottom - $d), $d, $d, 90, 90)
    $path.CloseFigure()
    $brush = New-Object System.Drawing.SolidBrush($bg)
    $g.FillPath($brush, $path)

    # Serif "M", optically centred.
    $family = $null
    foreach ($name in @('Iowan Old Style', 'Georgia', 'Times New Roman', 'DejaVu Serif', 'serif')) {
        try {
            $family = New-Object System.Drawing.FontFamily($name)
            if ($family -ne $null) { break }
        } catch { $family = $null }
    }
    if ($family -eq $null) { $family = [System.Drawing.FontFamily]::GenericSerif }

    $fontSize = [single]($Size * 0.66)
    $font = New-Object System.Drawing.Font($family, $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    $inkBrush = New-Object System.Drawing.SolidBrush($ink)
    $textRect = New-Object System.Drawing.RectangleF(0, [single]($Size * 0.02), [single]$Size, [single]$Size)
    $g.DrawString('M', $font, $inkBrush, $textRect, $format)

    # Accent caret, the "cursor" from the welcome screen.
    if ($Size -ge 32) {
        $w = [single]($Size * 0.05)
        $h = [single]($Size * 0.24)
        $x = [single]($Size * 0.71)
        $y = [single]($Size * 0.44)
        $accentBrush = New-Object System.Drawing.SolidBrush($accent)
        $g.FillRectangle($accentBrush, $x, $y, $w, $h)
        $accentBrush.Dispose()
    }

    $inkBrush.Dispose()
    $brush.Dispose()
    $font.Dispose()
    $format.Dispose()
    $g.Dispose()
    return $bmp
}

function New-DocumentBitmap {
    param([int]$Size)

    # The file-type icon: a page rather than the app tile, because Explorer draws it
    # for every .md file. Same palette and the same serif M.
    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear([System.Drawing.Color]::Transparent)

    $paper = [System.Drawing.Color]::FromArgb(255, 251, 250, 247)
    $foldShade = [System.Drawing.Color]::FromArgb(255, 233, 228, 217)
    $edge = [System.Drawing.Color]::FromArgb(255, 152, 145, 132)
    $paperInk = [System.Drawing.Color]::FromArgb(255, 32, 36, 42)

    $w = [single]($Size * 0.76)
    $h = [single]($Size * 0.92)
    $x = [single](($Size - $w) / 2)
    $y = [single](($Size - $h) / 2)
    $fold = [single]($Size * 0.24)

    # Page outline: a straight page with the top-right corner cut away.
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddLine($x, $y, ($x + $w - $fold), $y)
    $path.AddLine(($x + $w - $fold), $y, ($x + $w), ($y + $fold))
    $path.AddLine(($x + $w), ($y + $fold), ($x + $w), ($y + $h))
    $path.AddLine(($x + $w), ($y + $h), $x, ($y + $h))
    $path.CloseFigure()

    $paperBrush = New-Object System.Drawing.SolidBrush($paper)
    $g.FillPath($paperBrush, $path)
    $pen = New-Object System.Drawing.Pen($edge, [single][Math]::Max(1.0, $Size / 96.0))
    $g.DrawPath($pen, $path)

    # The fold itself, shaded so the corner reads as folded rather than clipped.
    $foldPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $foldPath.AddLine(($x + $w - $fold), $y, ($x + $w - $fold), ($y + $fold))
    $foldPath.AddLine(($x + $w - $fold), ($y + $fold), ($x + $w), ($y + $fold))
    $foldPath.CloseFigure()
    $foldBrush = New-Object System.Drawing.SolidBrush($foldShade)
    $g.FillPath($foldBrush, $foldPath)
    $g.DrawPath($pen, $foldPath)

    # The mark, centred on the page. Ink on paper, unlike the app tile.
    $family = $null
    foreach ($name in @('Iowan Old Style', 'Georgia', 'Times New Roman', 'DejaVu Serif', 'serif')) {
        try {
            $family = New-Object System.Drawing.FontFamily($name)
            if ($family -ne $null) { break }
        } catch { $family = $null }
    }
    if ($family -eq $null) { $family = [System.Drawing.FontFamily]::GenericSerif }

    $fontSize = [single]($Size * 0.50)
    $font = New-Object System.Drawing.Font($family, $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    $inkBrush = New-Object System.Drawing.SolidBrush($paperInk)
    $textRect = New-Object System.Drawing.RectangleF($x, [single]($y + $h * 0.06), $w, [single]($h * 0.78))
    $g.DrawString('M', $font, $inkBrush, $textRect, $format)

    # Accent caret under the mark, the same "cursor" as the app icon. Skipped at 16px,
    # where a bar that thin would just be noise.
    if ($Size -ge 32) {
        $barW = [single]($Size * 0.20)
        $barH = [single]($Size * 0.045)
        $barX = [single](($Size - $barW) / 2)
        $barY = [single]($y + $h * 0.76)
        $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 14, 109, 97))
        $g.FillRectangle($accentBrush, $barX, $barY, $barW, $barH)
        $accentBrush.Dispose()
    }

    $inkBrush.Dispose()
    $paperBrush.Dispose()
    $foldBrush.Dispose()
    $pen.Dispose()
    $font.Dispose()
    $format.Dispose()
    $g.Dispose()
    return $bmp
}

function Save-Png {
    param([System.Drawing.Bitmap]$Bitmap, [string]$Path, [int]$Size)
    $scaled = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($scaled)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($Bitmap, 0, 0, $Size, $Size)
    $g.Dispose()
    $scaled.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    $scaled.Dispose()
}

function New-PngBytes {
    param([System.Drawing.Bitmap]$Bitmap, [int]$Size)
    $stream = New-Object System.IO.MemoryStream
    $scaled = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($scaled)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($Bitmap, 0, 0, $Size, $Size)
    $g.Dispose()
    $scaled.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
    $scaled.Dispose()
    $bytes = $stream.ToArray()
    $stream.Dispose()
    return $bytes
}

# Master artwork, rendered at 256 and scaled down.
$master = New-MarkBitmap -Size 256

Save-Png -Bitmap $master -Path (Join-Path $OutDir 'icon.png') -Size 512
Save-Png -Bitmap $master -Path (Join-Path $OutDir '32x32.png') -Size 32
Save-Png -Bitmap $master -Path (Join-Path $OutDir '128x128.png') -Size 128
Save-Png -Bitmap $master -Path (Join-Path $OutDir '128x128@2x.png') -Size 256
Save-Png -Bitmap $master -Path (Join-Path $OutDir 'icon-512.png') -Size 512

function ConvertTo-BytesBE {
    param([int]$Value)
    # ICNS stores its lengths big-endian, unlike the little-endian ICO above.
    return [byte[]]@(
        [byte](($Value -shr 24) -band 0xFF), [byte](($Value -shr 16) -band 0xFF),
        [byte](($Value -shr 8) -band 0xFF),  [byte]($Value -band 0xFF)
    )
}

function Save-Icns {
    param([System.Drawing.Bitmap]$Bitmap, [string]$Path)

    # The macOS bundle icon. A 4-byte magic and a big-endian total length, then a
    # sequence of entries: 4-byte type, big-endian length (including its own
    # header) and PNG data. "ic07"-"ic14" are the modern PNG-compressed types;
    # Finder picks the size it needs and downsamples the rest, so the 1024 entry
    # is what a Retina Dock actually draws.
    $entries = @(
        @{ Type = 'ic07'; Size = 128 },
        @{ Type = 'ic08'; Size = 256 },
        @{ Type = 'ic09'; Size = 512 },
        @{ Type = 'ic10'; Size = 1024 },
        @{ Type = 'ic11'; Size = 32 },
        @{ Type = 'ic12'; Size = 64 },
        @{ Type = 'ic13'; Size = 256 },
        @{ Type = 'ic14'; Size = 512 }
    )

    $body = New-Object System.IO.MemoryStream
    foreach ($entry in $entries) {
        $png = [byte[]](New-PngBytes -Bitmap $Bitmap -Size $entry.Size)
        $type = [System.Text.Encoding]::ASCII.GetBytes($entry.Type)
        $length = ConvertTo-BytesBE ($png.Length + 8)
        $body.Write($type, 0, 4)
        $body.Write($length, 0, 4)
        $body.Write($png, 0, $png.Length)
    }
    $bytes = $body.ToArray()
    $body.Dispose()

    $file = [System.IO.File]::Create($Path)
    $magic = [System.Text.Encoding]::ASCII.GetBytes('icns')
    $file.Write($magic, 0, 4)
    $file.Write((ConvertTo-BytesBE ($bytes.Length + 8)), 0, 4)
    $file.Write($bytes, 0, $bytes.Length)
    $file.Dispose()
    Write-Host ((Split-Path -Leaf $Path) + " bytes: " + (Get-Item $Path).Length)
}

function Save-Ico {
    param([System.Drawing.Bitmap]$Bitmap, [string]$Path)

    # Multi-resolution .ico, PNG-compressed entries (Vista and newer).
    $sizes = @(16, 24, 32, 48, 64, 128, 256)
    $images = @()
    foreach ($size in $sizes) {
        $bytes = New-PngBytes -Bitmap $Bitmap -Size $size
        $images += [pscustomobject]@{ Size = $size; Bytes = [byte[]]$bytes }
    }

    $file = [System.IO.File]::Create($Path)
    $writer = New-Object System.IO.BinaryWriter($file)

    # ICONDIR
    $writer.Write([UInt16]0)                 # reserved
    $writer.Write([UInt16]1)                 # type: icon
    $writer.Write([UInt16]$images.Count)     # image count

    $offset = 6 + (16 * $images.Count)
    foreach ($image in $images) {
        $dim = 0
        if ($image.Size -lt 256) { $dim = $image.Size }
        $writer.Write([Byte]$dim)                    # width (0 means 256)
        $writer.Write([Byte]$dim)                    # height (0 means 256)
        $writer.Write([Byte]0)                       # palette count
        $writer.Write([Byte]0)                       # reserved
        $writer.Write([UInt16]1)                     # colour planes
        $writer.Write([UInt16]32)                    # bits per pixel
        $writer.Write([UInt32]$image.Bytes.Length)   # size of image data
        $writer.Write([UInt32]$offset)               # offset of image data
        $offset += $image.Bytes.Length
    }
    foreach ($image in $images) {
        $writer.Write($image.Bytes)
    }

    $writer.Flush()
    $writer.Dispose()
    $file.Dispose()
    Write-Host ((Split-Path -Leaf $Path) + " bytes: " + (Get-Item $Path).Length)
}

Save-Ico -Bitmap $master -Path (Join-Path $OutDir 'icon.ico')

# macOS needs a real .icns to bundle at all; there is no PNG fallback. Generated
# here so the artwork stays in one place rather than being produced by a second
# tool and drifting from the .ico.
Save-Icns -Bitmap $master -Path (Join-Path $OutDir 'icon.icns')

# The file-type icon, which is what Explorer draws for a .md document. It ships
# inside the binary so registration can write it out; see `FILE_ICON` in main.rs.
$document = New-DocumentBitmap -Size 256
Save-Ico -Bitmap $document -Path (Join-Path $OutDir 'markdown.ico')
$document.Dispose()

$master.Dispose()

Write-Host "Icons written to $OutDir"
Get-ChildItem $OutDir | Select-Object Name, Length | Format-Table -AutoSize
