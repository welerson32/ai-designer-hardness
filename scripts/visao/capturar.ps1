# Captura SOMENTE a janela do Photoshop e grava um JPEG reduzido.
# Usa PrintWindow (PW_RENDERFULLCONTENT): funciona com o Photoshop atrás de outras janelas ou em outro monitor,
# sem trazer o app para a frente e sem registrar nenhum outro aplicativo. Minimizado: restaura sem roubar o foco.
# Saída (stdout): uma linha JSON {"ok":true,"w":..,"h":..,"origW":..,"origH":..} ou {"ok":false,"erro":".."}
param(
  [Parameter(Mandatory = $true)][string]$Saida,
  [int]$LarguraMax = 1280,
  [int]$Qualidade = 60
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

function Falha($msg) { Write-Output (@{ ok = $false; erro = $msg } | ConvertTo-Json -Compress); exit 0 }

try {
  Add-Type -AssemblyName System.Drawing
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class VisaoWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
}
"@
  [void][VisaoWin]::SetProcessDPIAware()

  $proc = Get-Process -Name 'Photoshop' -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
  if (-not $proc) { Falha 'Photoshop não encontrado ou sem janela aberta' }
  $h = $proc.MainWindowHandle

  if ([VisaoWin]::IsIconic($h)) { [void][VisaoWin]::ShowWindow($h, 4); Start-Sleep -Milliseconds 700 }  # restaura sem ativar

  $r = New-Object VisaoWin+RECT
  [void][VisaoWin]::GetWindowRect($h, [ref]$r)
  $w = $r.Right - $r.Left
  $hh = $r.Bottom - $r.Top
  if ($w -le 0 -or $hh -le 0) { Falha 'janela do Photoshop com tamanho inválido' }

  $bmp = New-Object System.Drawing.Bitmap $w, $hh
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $dc = $g.GetHdc()
  $okPrint = [VisaoWin]::PrintWindow($h, $dc, 2)
  $g.ReleaseHdc($dc)
  $g.Dispose()
  if (-not $okPrint) { Falha 'o Windows recusou a captura da janela do Photoshop' }

  # janela vazia/preta (ex.: Photoshop ainda desenhando): não devolver imagem inútil
  $cores = @{}
  foreach ($sx in 1..8) { foreach ($sy in 1..8) { $cores[$bmp.GetPixel([int]($w * $sx / 9), [int]($hh * $sy / 9)).ToArgb()] = 1 } }
  if ($cores.Count -lt 2) { Falha 'captura em branco; deixe o Photoshop aberto (não minimizado) e tente de novo' }

  $outW = $w; $outH = $hh
  if ($w -gt $LarguraMax) {
    $outW = $LarguraMax
    $outH = [int][math]::Round($hh * $LarguraMax / $w)
    $small = New-Object System.Drawing.Bitmap $outW, $outH
    $g2 = [System.Drawing.Graphics]::FromImage($small)
    $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g2.DrawImage($bmp, 0, 0, $outW, $outH)
    $g2.Dispose(); $bmp.Dispose(); $bmp = $small
  }

  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$Qualidade)
  $bmp.Save($Saida, $codec, $ep)
  $bmp.Dispose()

  Write-Output (@{ ok = $true; w = $outW; h = $outH; origW = $w; origH = $hh } | ConvertTo-Json -Compress)
} catch {
  Falha ("falha na captura: " + $_.Exception.Message)
}
