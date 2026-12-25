# 把 PPTX 逐页导出为 PNG（用本机 PowerPoint 或 WPS 渲染，看到的就是真实打开效果）
# 用法：powershell -ExecutionPolicy Bypass -File scripts/pptx2png.ps1 <deck.pptx> <outDir> [宽度=1920]
param(
  [Parameter(Mandatory = $true)][string]$Pptx,
  [Parameter(Mandatory = $true)][string]$OutDir,
  [int]$Width = 1920
)
$ErrorActionPreference = 'Stop'
$Pptx = (Resolve-Path $Pptx).Path
New-Item -ItemType Directory -Force $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path
Get-ChildItem $OutDir -Filter 'slide-*.png' -ErrorAction SilentlyContinue | Remove-Item -Force

$app = $null; $engine = $null
foreach ($progId in @('PowerPoint.Application', 'KWPP.Application')) {
  try { $app = New-Object -ComObject $progId; $engine = $progId; break } catch { }
}
if (-not $app) { Write-Error 'PowerPoint or WPS Presentation COM not available on this host (or blocked by sandbox).'; exit 2 }

try {
  # Open(文件, 只读, 无标题, 不显示窗口)
  $pres = $app.Presentations.Open($Pptx, -1, 0, 0)
  # 按实际画幅算高度（16:9 / 3:4 / 9:16 / 1:1）
  $height = [int]($Width * $pres.PageSetup.SlideHeight / $pres.PageSetup.SlideWidth)
  for ($i = 1; $i -le $pres.Slides.Count; $i++) {
    $pres.Slides.Item($i).Export((Join-Path $OutDir ('slide-{0:D2}.png' -f $i)), 'PNG', $Width, $height)
  }
  $n = $pres.Slides.Count
  $pres.Close()
} finally {
  $app.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) | Out-Null
}
Write-Output "OK $engine $n"
