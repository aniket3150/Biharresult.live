Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot "..\assets\instagram"
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

function New-HindiMixInstagramBanner {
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
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    $c1 = [System.Drawing.ColorTranslator]::FromHtml($TopColorHex)
    $c2 = [System.Drawing.ColorTranslator]::FromHtml($BottomColorHex)
    $acc = [System.Drawing.ColorTranslator]::FromHtml($AccentColorHex)

    $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
    $gradBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, 50.0)
    $g.FillRectangle($gradBrush, $rect)

    # Decorative soft circles
    $circle1 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(20, 255, 255, 255))
    $circle2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(28, $acc.R, $acc.G, $acc.B))
    $g.FillEllipse($circle1, 700, -140, 520, 520)
    $g.FillEllipse($circle2, -160, 880, 480, 480)

    # Top accent bar
    $accBrush = New-Object System.Drawing.SolidBrush($acc)
    $g.FillRectangle($accBrush, 0, 0, $w, 18)

    # Brand header
    $brandTopFont = New-Object System.Drawing.Font("Nirmala UI", 26, [System.Drawing.FontStyle]::Bold)
    $g.DrawString("BIHARRESULT.LIVE", $brandTopFont, $accBrush, 72, 62)
    $tagFont = New-Object System.Drawing.Font("Nirmala UI", 18, [System.Drawing.FontStyle]::Regular)
    $softWhite = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(220, 241, 245, 249))
    $g.DrawString("सरकारी रिजल्ट, एडमिट कार्ड व जॉब अलर्ट (Hindi + Eng)", $tagFont, $softWhite, 74, 112)

    # Category Pill Badge
    $badgeFont = New-Object System.Drawing.Font("Nirmala UI", 22, [System.Drawing.FontStyle]::Bold)
    $badgeSize = $g.MeasureString($BadgeText, $badgeFont)
    $g.FillRectangle($accBrush, 72, 184, ($badgeSize.Width + 44), 58)
    $darkBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#0b172a"))
    $g.DrawString($BadgeText, $badgeFont, $darkBrush, 94, 194)

    # Main Title (English + Hindi)
    $titleFont = New-Object System.Drawing.Font("Nirmala UI", 44, [System.Drawing.FontStyle]::Bold)
    $g.DrawString($TitleLine1, $titleFont, [System.Drawing.Brushes]::White, 68, 282)
    $g.DrawString($TitleLine2, $titleFont, $accBrush, 68, 366)

    # Divider
    $g.FillRectangle($accBrush, 72, 468, 220, 7)

    # Info Card Box
    $cardBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(44, 255, 255, 255))
    $cardBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(80, 255, 255, 255), 2)
    $g.FillRectangle($cardBrush, 72, 512, 936, 550)
    $g.DrawRectangle($cardBorder, 72, 512, 936, 550)

    # Bullet Points (Hindi + English Mix)
    $bulletFont = New-Object System.Drawing.Font("Nirmala UI", 25, [System.Drawing.FontStyle]::Bold)
    $y = 556
    foreach ($b in $Bullets) {
        $g.FillEllipse($accBrush, 104, ($y + 15), 16, 16)
        $g.DrawString($b, $bulletFont, [System.Drawing.Brushes]::White, 140, $y)
        $y += 98
    }

    # Bottom CTA Banner
    $ctaBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(145, 0, 0, 0))
    $g.FillRectangle($ctaBg, 0, 1130, $w, 220)
    $ctaFont1 = New-Object System.Drawing.Font("Nirmala UI", 24, [System.Drawing.FontStyle]::Bold)
    $ctaFont2 = New-Object System.Drawing.Font("Nirmala UI", 34, [System.Drawing.FontStyle]::Bold)
    $ctaFont3 = New-Object System.Drawing.Font("Nirmala UI", 20, [System.Drawing.FontStyle]::Regular)
    $g.DrawString("पूरी जानकारी व Official Link के लिए Google पर सर्च करें:", $ctaFont1, $softWhite, 72, 1158)
    $g.DrawString("biharresult.live", $ctaFont2, $accBrush, 72, 1210)
    $g.DrawString("Save करें और दोस्तों को Share करें  |  Bio Link देखें", $ctaFont3, $softWhite, 72, 1284)

    $outPath = Join-Path $outDir $FileName
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose(); $bmp.Dispose(); $gradBrush.Dispose()
    $circle1.Dispose(); $circle2.Dispose(); $accBrush.Dispose()
    $softWhite.Dispose(); $darkBrush.Dispose(); $cardBrush.Dispose(); $cardBorder.Dispose(); $ctaBg.Dispose()
    $brandTopFont.Dispose(); $tagFont.Dispose(); $badgeFont.Dispose(); $titleFont.Dispose()
    $bulletFont.Dispose(); $ctaFont1.Dispose(); $ctaFont2.Dispose(); $ctaFont3.Dispose()
    Write-Output "Generated: $outPath (1080x1350)"
}

New-HindiMixInstagramBanner -FileName "ig-hindi-bihar-board-2027.png" `
    -TopColorHex "#0b2a52" -BottomColorHex "#143d73" -AccentColorHex "#fbbf24" `
    -BadgeText "BSEB 2027 आधिकारिक समय-सारणी" `
    -TitleLine1 "Bihar Board 10th & 12th" `
    -TitleLine2 "परीक्षा तिथि व एडमिट कार्ड 2027" `
    -Bullets @(
        "Inter प्रैक्टिकल: 11 से 21 जनवरी 2027",
        "Inter थ्योरी परीक्षा: 1 से 12 फरवरी 2027",
        "Matric थ्योरी परीक्षा: 17 से 26 फरवरी 2027",
        "Matric एडमिट कार्ड: 8 – 15 जनवरी 2027",
        "पैटर्न: 50% OMR Objective + 50% Subjective"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-bpsc-aedo-2026.png" `
    -TopColorHex "#3b0764" -BottomColorHex "#581c87" -AccentColorHex "#facc15" `
    -BadgeText "BPSC बिहार भर्ती — कोई इंटरव्यू नहीं" `
    -TitleLine1 "BPSC AEDO Recruitment 2026" `
    -TitleLine2 "935 पद | आवेदन शुल्क ₹100" `
    -Bullets @(
        "कुल पद: 935 AEDO (बिहार शिक्षा विभाग)",
        "आवेदन तिथि: 1 से 31 दिसंबर 2026",
        "योग्यता: किसी भी विषय से Graduation",
        "चयन: Prelims + Mains (No Interview)",
        "नेगेटिव मार्किंग: 1/3 (0.33) अंक"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-bihar-deled-2027.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#065f46" -AccentColorHex "#fde047" `
    -BadgeText "BSEB D.El.Ed. 2027–29 फॉर्म" `
    -TitleLine1 "Bihar D.El.Ed. Admission" `
    -TitleLine2 "अंतिम तिथि: 10 दिसंबर 2026" `
    -Bullets @(
        "ऑनलाइन आवेदन: 1 से 10 दिसंबर 2026",
        "योग्यता: 12वीं पास (2027 Appearing भी)",
        "न्यूनतम आयु: 17 वर्ष (1 जनवरी 2027)",
        "परीक्षा: 120 प्रश्न (No Negative Marking)",
        "शुल्क: ₹960 (Gen/BC/EWS) | ₹760 (SC/ST)"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-crpf-pet-2026.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#9a3412" -AccentColorHex "#fde047" `
    -BadgeText "CRPF एडमिट कार्ड जारी (9,195 पद)" `
    -TitleLine1 "CRPF Tradesman & Pioneer" `
    -TitleLine2 "PET/PST Admit Card 2026 Out" `
    -Bullets @(
        "कुल पद: 9,195 Constable (Tech/Tradesman)",
        "फिजिकल तिथि: 14 Dec 2026 – 13 Jan 2027",
        "ऑफिशियल पोर्टल: rect.crpf.gov.in",
        "एडमिट कार्ड केवल ऑनलाइन डाउनलोड होगा",
        "साथ ले जाएँ: Color Printout + Original ID"
    )
