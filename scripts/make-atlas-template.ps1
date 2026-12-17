# Gera o template de textura equiretangular do globo de Valenmor.
# Saidas:
#   docs/atlas/template-textura-8192x4096.png  (overlay transparente para o Photoshop)
#   docs/atlas/template-textura-preview.png    (preview 2048x1024 sobre pergaminho)
#   docs/atlas/template-guia.png               (folha de referencia 2560x1600)
# Requer Windows PowerShell 5.1+ (System.Drawing). Script somente ASCII:
# caracteres acentuados e o simbolo de grau sao montados com [char].

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$W = 8192
$H = 4096
$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'docs\atlas'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# Caracteres especiais
$DEG = [string][char]0x00B0
$A_CA = [string][char]0x00CA  # E circunflexo
$A_CD = [string][char]0x00CD  # I agudo
$A_D3 = [string][char]0x00D3  # O agudo
$A_C2 = [string][char]0x00C2  # A circunflexo
$A_C7 = [string][char]0x00C7  # C cedilha
$A_C3 = [string][char]0x00C3  # A til
$A_C9 = [string][char]0x00C9  # E agudo

$tropCancer = "TR" + $A_D3 + "PICO DE C" + $A_C2 + "NCER"
$tropCap = "TR" + $A_D3 + "PICO DE CAPRIC" + $A_D3 + "RNIO"
$circNorte = "C" + $A_CD + "RCULO POLAR NORTE"
$circSul = "C" + $A_CD + "RCULO POLAR SUL"
$distorcao = "DISTOR" + $A_C7 + $A_C3 + "O"
$projecao = "PROJE" + $A_C7 + $A_C3 + "O"
$referencia = "REFER" + $A_CA + "NCIA"
$transparencia = "TRANSPAR" + $A_CA + "NCIA"
$medias = "M" + $A_C9 + "DIAS"
$tropicos = "TR" + $A_D3 + "PICOS"
$circulos = "C" + $A_CD + "RCULOS"

function PX([double]$lon) { return (($lon + 180.0) / 360.0) * $W }
function PY([double]$lat) { return ((90.0 - $lat) / 180.0) * $H }

function New-Font([double]$size, [bool]$bold = $false) {
  $style = [System.Drawing.FontStyle]::Regular
  if ($bold) { $style = [System.Drawing.FontStyle]::Bold }
  return [System.Drawing.Font]::new('Segoe UI', [float]$size, $style, [System.Drawing.GraphicsUnit]::Pixel)
}

function Draw-TextAt($g, [string]$text, [double]$x, [double]$y, $font, $color, $halo, [bool]$center = $false) {
  $fmt = [System.Drawing.StringFormat]::new()
  $fmt.Alignment = [System.Drawing.StringAlignment]::Near
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Near
  $brush = [System.Drawing.SolidBrush]::new($color)
  $hbrush = [System.Drawing.SolidBrush]::new($halo)
  if ($center) {
    $size = $g.MeasureString($text, $font)
    $rx = $x - $size.Width / 2.0
    $ry = $y - $size.Height / 2.0
    foreach ($dx in @(-3, 0, 3)) {
      foreach ($dy in @(-3, 0, 3)) {
        if ($dx -ne 0 -or $dy -ne 0) {
          $g.DrawString($text, $font, $hbrush, [float]($rx + $dx), [float]($ry + $dy), $fmt)
        }
      }
    }
    $g.DrawString($text, $font, $brush, [float]$rx, [float]$ry, $fmt)
  } else {
    foreach ($dx in @(-3, 0, 3)) {
      foreach ($dy in @(-3, 0, 3)) {
        if ($dx -ne 0 -or $dy -ne 0) {
          $g.DrawString($text, $font, $hbrush, [float]($x + $dx), [float]($y + $dy), $fmt)
        }
      }
    }
    $g.DrawString($text, $font, $brush, [float]$x, [float]$y, $fmt)
  }
  $brush.Dispose()
  $hbrush.Dispose()
  $fmt.Dispose()
}

function Draw-TextRotated($g, [string]$text, [double]$x, [double]$y, [float]$angle, $font, $color, $halo) {
  $state = $g.Save()
  $g.TranslateTransform([float]$x, [float]$y)
  $g.RotateTransform($angle)
  Draw-TextAt $g $text 0 0 $font $color $halo $true
  $g.Restore($state)
}

# Cores
$navy = [System.Drawing.Color]::FromArgb(255, 40, 75, 99)
$gridMinor = [System.Drawing.Color]::FromArgb(55, 40, 75, 99)
$gridMajor = [System.Drawing.Color]::FromArgb(95, 40, 75, 99)
$textColor = [System.Drawing.Color]::FromArgb(235, 28, 52, 72)
$haloColor = [System.Drawing.Color]::FromArgb(225, 255, 252, 245)
$equatorColor = [System.Drawing.Color]::FromArgb(230, 208, 43, 28)
$primeColor = [System.Drawing.Color]::FromArgb(230, 176, 138, 0)
$tropicColor = [System.Drawing.Color]::FromArgb(170, 60, 110, 113)
$polarColor = [System.Drawing.Color]::FromArgb(170, 40, 75, 99)
$seamColor = [System.Drawing.Color]::FromArgb(230, 200, 30, 120)
$warnFill = [System.Drawing.Color]::FromArgb(24, 208, 43, 28)
$warnText = [System.Drawing.Color]::FromArgb(210, 160, 30, 20)

# Bitmap mestre (transparente)
$bmp = [System.Drawing.Bitmap]::new($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([System.Drawing.Color]::Transparent)

# Faixas de distorcao perto dos polos
$warnBrush = [System.Drawing.SolidBrush]::new($warnFill)
$yN = [float](PY 75)
$yS = [float](PY (-75))
$g.FillRectangle($warnBrush, 0, 0, $W, $yN)
$g.FillRectangle($warnBrush, 0, $yS, $W, $H - $yS)

# Grade: meridianos a cada 15 graus
$penMinor = [System.Drawing.Pen]::new($gridMinor, [float]2)
$penMajor = [System.Drawing.Pen]::new($gridMajor, [float]4)
for ($lon = -180; $lon -le 180; $lon += 15) {
  if ($lon -eq -180 -or $lon -eq 180) { continue }
  $pen = $penMinor
  if (($lon % 30) -eq 0) { $pen = $penMajor }
  $x = [float](PX $lon)
  $g.DrawLine($pen, $x, 0, $x, $H)
}
# Paralelos a cada 15 graus
for ($lat = -75; $lat -le 75; $lat += 15) {
  if ($lat -eq 0) { continue }
  $pen = $penMinor
  if (($lat % 30) -eq 0) { $pen = $penMajor }
  $y = [float](PY $lat)
  $g.DrawLine($pen, 0, $y, $W, $y)
}

# Tropicos e circulos polares (tracejados)
$penTropic = [System.Drawing.Pen]::new($tropicColor, [float]5)
$penTropic.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
foreach ($lat in @(23.4368, -23.4368)) {
  $y = [float](PY $lat)
  $g.DrawLine($penTropic, 0, $y, $W, $y)
}
$penPolar = [System.Drawing.Pen]::new($polarColor, [float]5)
$penPolar.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
foreach ($lat in @(66.5632, -66.5632)) {
  $y = [float](PY $lat)
  $g.DrawLine($penPolar, 0, $y, $W, $y)
}

# Equador e meridiano central
$penEquator = [System.Drawing.Pen]::new($equatorColor, [float]8)
$penPrime = [System.Drawing.Pen]::new($primeColor, [float]8)
$g.DrawLine($penEquator, 0, [float](PY 0), $W, [float](PY 0))
$g.DrawLine($penPrime, [float](PX 0), 0, [float](PX 0), $H)

# Costura (bordas esquerda/direita)
$penSeam = [System.Drawing.Pen]::new($seamColor, [float]8)
$penSeam.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
$g.DrawLine($penSeam, 6, 0, 6, $H)
$g.DrawLine($penSeam, $W - 7, 0, $W - 7, $H)

# Fontes
$fontLabel = New-Font 52
$fontFeature = New-Font 54
$fontWarn = New-Font 52 $true
$fontSeam = New-Font 44

# Rotulos de longitude (topo e base)
for ($lon = -150; $lon -le 150; $lon += 30) {
  if ($lon -eq 0) { $label = "0$DEG" }
  elseif ($lon -lt 0) { $label = "$([Math]::Abs($lon))$DEG O" }
  else { $label = "$lon$DEG L" }
  $x = [float](PX $lon)
  Draw-TextAt $g $label $x 42 $fontLabel $textColor $haloColor $true
  Draw-TextAt $g $label $x ($H - 70) $fontLabel $textColor $haloColor $true
}

# Rotulos de latitude (esquerda e direita)
for ($lat = 90; $lat -ge -90; $lat -= 15) {
  if ($lat -eq 0) { $label = "0$DEG" }
  elseif ($lat -gt 0) { $label = "$lat$DEG N" }
  else { $label = "$([Math]::Abs($lat))$DEG S" }
  $y = [float](PY $lat)
  if ($lat -eq 90) { $y = 40 }
  if ($lat -eq -90) { $y = $H - 40 }
  Draw-TextAt $g $label 190 $y $fontLabel $textColor $haloColor $true
  Draw-TextAt $g $label ($W - 190) $y $fontLabel $textColor $haloColor $true
}

# Rotulos das linhas especiais
$cx = [float](PX 0)
$cy = [float](PY 0)
Draw-TextAt $g "EQUADOR - 0$DEG" ($cx + 90) ($cy - 90) $fontFeature $equatorColor $haloColor
Draw-TextAt $g "MERIDIANO CENTRAL - 0$DEG" ($cx + 30) ($cy + 34) $fontFeature $primeColor $haloColor
Draw-TextAt $g ($tropCancer + " +23,44$DEG") ($cx + 90) ([float](PY 23.4368) - 84) $fontFeature $tropicColor $haloColor
Draw-TextAt $g ($tropCap + " -23,44$DEG") ($cx + 90) ([float](PY (-23.4368)) + 24) $fontFeature $tropicColor $haloColor
Draw-TextAt $g ($circNorte + " +66,56$DEG") ($cx + 90) ([float](PY 66.5632) - 84) $fontFeature $polarColor $haloColor
Draw-TextAt $g ($circSul + " -66,56$DEG") ($cx + 90) ([float](PY (-66.5632)) + 24) $fontFeature $polarColor $haloColor

# Avisos dos polos
Draw-TextAt $g ("POLO NORTE +90$DEG - ZONA DE ${distorcao}: EVITE DETALHES") $cx 170 $fontWarn $warnText $haloColor $true
Draw-TextAt $g ("POLO SUL -90$DEG - ZONA DE ${distorcao}: EVITE DETALHES") $cx ($H - 210) $fontWarn $warnText $haloColor $true

# Costura: rotulos verticais
Draw-TextRotated $g ("COSTURA 180$DEG O - AS BORDAS DEVEM CASAR") 52 ($H / 2) -90 $fontSeam $seamColor $haloColor
Draw-TextRotated $g ("COSTURA 180$DEG L - AS BORDAS DEVEM CASAR") ($W - 52) ($H / 2) 90 $fontSeam $seamColor $haloColor

# Cruz central
$penCross = [System.Drawing.Pen]::new($navy, [float]4)
$g.DrawEllipse($penCross, $cx - 40, $cy - 40, 80, 80)
$g.DrawLine($penCross, $cx - 80, $cy, $cx + 80, $cy)
$g.DrawLine($penCross, $cx, $cy - 80, $cx, $cy + 80)

# Salva o overlay
$masterPath = Join-Path $outDir 'template-textura-8192x4096.png'
$bmp.Save($masterPath, [System.Drawing.Imaging.ImageFormat]::Png)

# Preview 2048x1024 sobre pergaminho
$prevW = 2048
$prevH = 1024
$preview = [System.Drawing.Bitmap]::new($prevW, $prevH)
$pg = [System.Drawing.Graphics]::FromImage($preview)
$pg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$pg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$pg.Clear([System.Drawing.Color]::FromArgb(255, 243, 234, 214))
$pg.DrawImage($bmp, 0, 0, $prevW, $prevH)
$previewPath = Join-Path $outDir 'template-textura-preview.png'
$preview.Save($previewPath, [System.Drawing.Imaging.ImageFormat]::Png)

# Folha de referencia 2560x1600
$guideW = 2560
$guideH = 1600
$guide = [System.Drawing.Bitmap]::new($guideW, $guideH)
$gg = [System.Drawing.Graphics]::FromImage($guide)
$gg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$gg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gg.Clear([System.Drawing.Color]::FromArgb(255, 243, 234, 214))

$fontTitle = New-Font 56 $true
$fontSub = New-Font 28
$fontBody = New-Font 24
Draw-TextAt $gg "GUIA DE TEXTURA - GLOBO DE VALENMOR" 80 46 $fontTitle $navy $haloColor
Draw-TextAt $gg ("8192 x 4096 px  |  $projecao EQUIRRETANGULAR 2:1  |  sRGB  |  PNG com $transparencia") 82 122 $fontSub $textColor $haloColor

$gg.DrawImage($bmp, [System.Drawing.Rectangle]::new(80, 170, 2400, 1200))
$penBorder = [System.Drawing.Pen]::new($navy, [float]3)
$gg.DrawRectangle($penBorder, 80, 170, 2400, 1200)

$panelBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(210, 255, 252, 245))
$gg.FillRectangle($panelBrush, 80, 1396, 2400, 150)
$gg.DrawRectangle($penBorder, 80, 1396, 2400, 150)
Draw-TextAt $gg "x = (longitude + 180) / 360 x largura    |    y = (90 - latitude) / 180 x altura" 100 1408 $fontBody $textColor $haloColor
Draw-TextAt $gg ("Linhas finas: 15$DEG  |  ${medias}: 30$DEG  |  grossas: equador e meridiano central  |  tracejadas: $tropicos e $circulos polares") 100 1444 $fontBody $textColor $haloColor
Draw-TextAt $gg ("Use como camada de $referencia no Photoshop e oculte antes de exportar. As bordas esquerda/direita devem casar.") 100 1480 $fontBody $textColor $haloColor

$guidePath = Join-Path $outDir 'template-guia.png'
$guide.Save($guidePath, [System.Drawing.Imaging.ImageFormat]::Png)

# Limpeza
$warnBrush.Dispose()
$penMinor.Dispose(); $penMajor.Dispose(); $penTropic.Dispose(); $penPolar.Dispose()
$penEquator.Dispose(); $penPrime.Dispose(); $penSeam.Dispose(); $penCross.Dispose(); $penBorder.Dispose()
$fontLabel.Dispose(); $fontFeature.Dispose(); $fontWarn.Dispose(); $fontSeam.Dispose()
$fontTitle.Dispose(); $fontSub.Dispose(); $fontBody.Dispose()
$panelBrush.Dispose()
$pg.Dispose(); $preview.Dispose()
$gg.Dispose(); $guide.Dispose()
$g.Dispose(); $bmp.Dispose()

Write-Output "OK: $masterPath"
Write-Output "OK: $previewPath"
Write-Output "OK: $guidePath"
