Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot "..\assets\banners"
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

function New-DiscoverBanner {
    param(
        [string]$FileName,
        [string]$TopColorHex,
        [string]$BottomColorHex,
        [string]$AccentColorHex,
        [string]$BadgeText,
        [string]$Line1,
        [string]$Line2,
        [string]$SubText
    )

    $w = 1200; $h = 675
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

    # Background gradient
    $c1 = [System.Drawing.ColorTranslator]::FromHtml($TopColorHex)
    $c2 = [System.Drawing.ColorTranslator]::FromHtml($BottomColorHex)
    $acc = [System.Drawing.ColorTranslator]::FromHtml($AccentColorHex)
    $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
    $gradBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, 35.0)
    $g.FillRectangle($gradBrush, $rect)

    # Subtle geometric accent circles
    $circleBrush1 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(24, 255, 255, 255))
    $circleBrush2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(30, $acc.R, $acc.G, $acc.B))
    $g.FillEllipse($circleBrush1, 860, -120, 480, 480)
    $g.FillEllipse($circleBrush2, 920, 360, 400, 400)

    # Left vertical accent bar
    $accBrush = New-Object System.Drawing.SolidBrush($acc)
    $g.FillRectangle($accBrush, 0, 0, 18, $h)

    # Top-left pill badge
    $badgeFont = New-Object System.Drawing.Font("Segoe UI", 20, [System.Drawing.FontStyle]::Bold)
    $badgeSize = $g.MeasureString($BadgeText, $badgeFont)
    $badgeRect = New-Object System.Drawing.RectangleF(72, 72, ($badgeSize.Width + 44), 52)
    $g.FillRectangle($accBrush, $badgeRect)
    $darkBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#0b172a"))
    $g.DrawString($BadgeText, $badgeFont, $darkBrush, 94, 80)

    # Main headline (2 crisp lines)
    $whiteBrush = [System.Drawing.Brushes]::White
    $titleFont = New-Object System.Drawing.Font("Segoe UI", 48, [System.Drawing.FontStyle]::Bold)
    $g.DrawString($Line1, $titleFont, $whiteBrush, 70, 165)
    $g.DrawString($Line2, $titleFont, $whiteBrush, 70, 248)

    # Accent divider line
    $g.FillRectangle($accBrush, 74, 355, 180, 6)

    # Subtitle
    $subFont = New-Object System.Drawing.Font("Segoe UI", 24, [System.Drawing.FontStyle]::Regular)
    $subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(230, 241, 245, 249))
    $g.DrawString($SubText, $subFont, $subBrush, 72, 390)

    # Footer brand strip
    $footBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(95, 0, 0, 0))
    $g.FillRectangle($footBrush, 0, 585, $w, 90)
    $brandFont = New-Object System.Drawing.Font("Segoe UI", 24, [System.Drawing.FontStyle]::Bold)
    $urlFont = New-Object System.Drawing.Font("Segoe UI", 18, [System.Drawing.FontStyle]::Regular)
    $g.DrawString("BiharResult.Live", $brandFont, $accBrush, 72, 608)
    $g.DrawString("Verified Pan-India Sarkari Result, Admit Card & Exam Updates", $urlFont, $subBrush, 355, 616)

    $outPath = Join-Path $outDir $FileName
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose(); $bmp.Dispose(); $gradBrush.Dispose()
    $circleBrush1.Dispose(); $circleBrush2.Dispose(); $accBrush.Dispose()
    $darkBrush.Dispose(); $subBrush.Dispose(); $footBrush.Dispose()
    $badgeFont.Dispose(); $titleFont.Dispose(); $subFont.Dispose(); $brandFont.Dispose(); $urlFont.Dispose()
    Write-Output "Generated: $outPath (1200x675)"
}

New-DiscoverBanner -FileName "bihar-board-2027-discover.png" `
    -TopColorHex "#0b2a52" -BottomColorHex "#143d73" -AccentColorHex "#f59e0b" `
    -BadgeText "BSEB 2027 OFFICIAL SCHEDULE" `
    -Line1 "Bihar Board 10th & 12th" `
    -Line2 "Admit Card & Exam Dates 2027" `
    -SubText "Inter Practical: 11-21 Jan | Theory: 1-12 Feb | Matric: 17-26 Feb 2027"

New-DiscoverBanner -FileName "neet-ug-2027-discover.png" `
    -TopColorHex "#0d4a4e" -BottomColorHex "#0f766e" -AccentColorHex "#34d399" `
    -BadgeText "NTA MEDICAL ENTRANCE 2027" `
    -Line1 "NTA NEET UG 2027" `
    -Line2 "Form, Eligibility & Syllabus" `
    -SubText "180 MCQs | 720 Marks | +4 / -1 Marking | Min Age 17 Years | NCERT Syllabus"

New-DiscoverBanner -FileName "ssc-calendar-2027-discover.png" `
    -TopColorHex "#1e2952" -BottomColorHex "#312e81" -AccentColorHex "#fbbf24" `
    -BadgeText "CENTRAL GOVT EXAMS 2027" `
    -Line1 "SSC Exam Calendar 2027" `
    -Line2 "CGL, CHSL, MTS, GD & CPO" `
    -SubText "Complete 2027 Exam Windows, Qualification, Age Limit & ssc.gov.in OTR Guide"
