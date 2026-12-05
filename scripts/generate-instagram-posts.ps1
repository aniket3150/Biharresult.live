Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot "..\assets\instagram"
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

function New-InstagramPost {
    param(
        [string]$FileName,
        [string]$TopColorHex,
        [string]$BottomColorHex,
        [string]$AccentColorHex,
        [string]$BadgeText,
        [string]$TitleLine1,
        [string]$TitleLine2,
        [string[]]$Bullets
    )

    $w = 1080; $h = 1350
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

    $c1 = [System.Drawing.ColorTranslator]::FromHtml($TopColorHex)
    $c2 = [System.Drawing.ColorTranslator]::FromHtml($BottomColorHex)
    $acc = [System.Drawing.ColorTranslator]::FromHtml($AccentColorHex)

    $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
    $gradBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, 50.0)
    $g.FillRectangle($gradBrush, $rect)

    # Subtle background circles
    $circle1 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(20, 255, 255, 255))
    $circle2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(28, $acc.R, $acc.G, $acc.B))
    $g.FillEllipse($circle1, 700, -140, 520, 520)
    $g.FillEllipse($circle2, -160, 880, 480, 480)

    # Top accent strip
    $accBrush = New-Object System.Drawing.SolidBrush($acc)
    $g.FillRectangle($accBrush, 0, 0, $w, 18)

    # Brand header
    $brandTopFont = New-Object System.Drawing.Font("Segoe UI", 26, [System.Drawing.FontStyle]::Bold)
    $g.DrawString("BIHARRESULT.LIVE", $brandTopFont, $accBrush, 72, 68)
    $tagFont = New-Object System.Drawing.Font("Segoe UI", 17, [System.Drawing.FontStyle]::Regular)
    $softWhite = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(210, 241, 245, 249))
    $g.DrawString("VERIFIED EXAM & JOB ALERT", $tagFont, $softWhite, 74, 114)

    # Category Pill Badge
    $badgeFont = New-Object System.Drawing.Font("Segoe UI", 22, [System.Drawing.FontStyle]::Bold)
    $badgeSize = $g.MeasureString($BadgeText, $badgeFont)
    $g.FillRectangle($accBrush, 72, 185, ($badgeSize.Width + 44), 56)
    $darkBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#0b172a"))
    $g.DrawString($BadgeText, $badgeFont, $darkBrush, 94, 195)

    # Main Title
    $titleFont = New-Object System.Drawing.Font("Segoe UI", 48, [System.Drawing.FontStyle]::Bold)
    $g.DrawString($TitleLine1, $titleFont, [System.Drawing.Brushes]::White, 68, 285)
    $g.DrawString($TitleLine2, $titleFont, [System.Drawing.Brushes]::White, 68, 368)

    # Divider
    $g.FillRectangle($accBrush, 72, 472, 200, 7)

    # Info Card Box
    $cardBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(42, 255, 255, 255))
    $cardBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(75, 255, 255, 255), 2)
    $g.FillRectangle($cardBrush, 72, 520, 936, 540)
    $g.DrawRectangle($cardBorder, 72, 520, 936, 540)

    # Bullet Points inside Card
    $bulletFont = New-Object System.Drawing.Font("Segoe UI", 26, [System.Drawing.FontStyle]::Bold)
    $y = 568
    foreach ($b in $Bullets) {
        $g.FillEllipse($accBrush, 108, ($y + 14), 16, 16)
        $g.DrawString($b, $bulletFont, [System.Drawing.Brushes]::White, 146, $y)
        $y += 96
    }

    # Bottom CTA Banner
    $ctaBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(140, 0, 0, 0))
    $g.FillRectangle($ctaBg, 0, 1135, $w, 215)
    $ctaFont1 = New-Object System.Drawing.Font("Segoe UI", 26, [System.Drawing.FontStyle]::Bold)
    $ctaFont2 = New-Object System.Drawing.Font("Segoe UI", 34, [System.Drawing.FontStyle]::Bold)
    $ctaFont3 = New-Object System.Drawing.Font("Segoe UI", 20, [System.Drawing.FontStyle]::Regular)
    $g.DrawString("FULL DETAILS (HINDI + ENGLISH) & OFFICIAL LINK:", $ctaFont1, $softWhite, 72, 1165)
    $g.DrawString("Google Search:  biharresult.live", $ctaFont2, $accBrush, 72, 1215)
    $g.DrawString("Save & Share with Friends  |  Follow @biharresult.live", $ctaFont3, $softWhite, 72, 1285)

    $outPath = Join-Path $outDir $FileName
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose(); $bmp.Dispose(); $gradBrush.Dispose()
    $circle1.Dispose(); $circle2.Dispose(); $accBrush.Dispose()
    $softWhite.Dispose(); $darkBrush.Dispose(); $cardBrush.Dispose(); $cardBorder.Dispose(); $ctaBg.Dispose()
    $brandTopFont.Dispose(); $tagFont.Dispose(); $badgeFont.Dispose(); $titleFont.Dispose()
    $bulletFont.Dispose(); $ctaFont1.Dispose(); $ctaFont2.Dispose(); $ctaFont3.Dispose()
    Write-Output "Generated IG Banner: $outPath (1080x1350)"
}

New-InstagramPost -FileName "ig-up-police-si-2026.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#1e3a8a" -AccentColorHex "#f59e0b" `
    -BadgeText "NEW VACANCY — 1,668 POSTS" `
    -TitleLine1 "UP Police SI Recruitment" `
    -TitleLine2 "Online Form 2026 Out!" `
    -Bullets @(
        "Total Posts: 1,668 (SI Civil, PAC & SSF)",
        "Apply Dates: 5 Dec 2026 - 4 Jan 2027",
        "Qualification: Graduation (Any Stream)",
        "Age Limit: 21 to 28 Years (01/07/2026)",
        "Fee: Rs 500 (Gen/OBC) | Rs 400 (SC/ST/F)"
    )

New-InstagramPost -FileName "ig-bihar-board-2027.png" `
    -TopColorHex "#0b2a52" -BottomColorHex "#143d73" -AccentColorHex "#fbbf24" `
    -BadgeText "BSEB OFFICIAL SCHEDULE 2027" `
    -TitleLine1 "Bihar Board 10th & 12th" `
    -TitleLine2 "Exam Dates & Admit Card" `
    -Bullets @(
        "Inter Practical: 11 Jan - 21 Jan 2027",
        "Inter Theory Exam: 1 Feb - 12 Feb 2027",
        "Matric Theory Exam: 17 Feb - 26 Feb 2027",
        "Matric Admit Card: 8 - 15 Jan 2027",
        "Pattern: 50% OMR Objective + 50% Subj."
    )

New-InstagramPost -FileName "ig-bpsc-aedo-2026.png" `
    -TopColorHex "#3b0764" -BottomColorHex "#581c87" -AccentColorHex "#facc15" `
    -BadgeText "BPSC BIHAR — NO INTERVIEW" `
    -TitleLine1 "BPSC AEDO Recruitment" `
    -TitleLine2 "935 Posts | Fee Rs 100" `
    -Bullets @(
        "Total Vacancies: 935 AEDO Posts (Bihar)",
        "Apply Window: 1 Dec - 31 Dec 2026",
        "Selection: Prelims + Mains (NO Interview)",
        "Mains Merit: GS (100) + Aptitude (100)",
        "Negative Marking: 1/3rd (0.33) Penalty"
    )
