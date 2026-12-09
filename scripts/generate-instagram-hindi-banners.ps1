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

New-HindiMixInstagramBanner -FileName "ig-hindi-nsc-177-2026.png" `
    -TopColorHex "#14532d" -BottomColorHex "#166534" -AccentColorHex "#facc15" `
    -BadgeText "केंद्र सरकार PSU भर्ती — 177 पद" `
    -TitleLine1 "NSC Recruitment 2026" `
    -TitleLine2 "Trainee व Officer ऑनलाइन फॉर्म" `
    -Bullets @(
        "कुल पद: 177 (Agriculture 87, Marketing 39)",
        "आवेदन तिथि: 9 Dec 2026 से 8 Jan 2027",
        "संभावित CBT परीक्षा: 21 फरवरी 2027",
        "आयु सीमा: 18–27 वर्ष (JO: 18–30 वर्ष)",
        "आधिकारिक वेबसाइट: indiaseeds.com"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-ibps-clerk-mains-2026.png" `
    -TopColorHex "#0c4a6e" -BottomColorHex "#0369a1" -AccentColorHex "#facc15" `
    -BadgeText "IBPS बैंकिंग मुख्य परीक्षा — 27 Dec" `
    -TitleLine1 "IBPS Clerk Mains 2026" `
    -TitleLine2 "160 प्रश्न | 200 अंक परीक्षा पैटर्न" `
    -Bullets @(
        "मुख्य परीक्षा तिथि: 27 दिसंबर 2026",
        "पैटर्न: 160 प्रश्न | 200 अंक | 125 मिनट",
        "चयन: केवल Mains स्कोर (कोई Interview नहीं)",
        "नेगेटिव मार्किंग: 1/4 (0.25) अंक",
        "कॉल लेटर पोर्टल: ibps.in"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-ubi-so-result-2026.png" `
    -TopColorHex "#1e1b4b" -BottomColorHex "#312e81" -AccentColorHex "#fbbf24" `
    -BadgeText "UBI RESULT OUT — 395 POSTS" `
    -TitleLine1 "Union Bank SO Result 2026" `
    -TitleLine2 "इंटरव्यू शॉर्टलिस्ट PDF जारी!" `
    -Bullets @(
        "कुल पद: 395 Specialist Officers (Scale II/III)",
        "डॉक्यूमेंट अपलोड अंतिम तिथि: 7 Dec 2026",
        "परीक्षा तिथि: 6 Sep & 10 Oct 2026",
        "वेबसाइट: unionbankofindia.bank.in",
        "PDF में CTRL+F से अपना Roll No. चेक करें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-rssb-cet-2026.png" `
    -TopColorHex "#701a75" -BottomColorHex "#86198f" -AccentColorHex "#fde047" `
    -BadgeText "RSSB राजस्थान CET 10+2 अपडेट" `
    -TitleLine1 "Rajasthan RSSB CET 10+2" `
    -TitleLine2 "Question Paper व Correction" `
    -Bullets @(
        "परीक्षा: 1 से 3 दिसंबर 2026 (6 शिफ्ट)",
        "मास्टर प्रश्न पत्र rssb.rajasthan.gov.in पर",
        "ऑनलाइन सुधार (Correction): 5 – 11 Dec 2026",
        "आपत्ति शुल्क (Answer Key): ₹100 / प्रश्न",
        "लॉगिन पोर्टल: sso.rajasthan.gov.in"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-ccl-apprentice-2026.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#065f46" -AccentColorHex "#facc15" `
    -BadgeText "CCL बड़ी भर्ती — 1,181 पद (₹0 शुल्क)" `
    -TitleLine1 "CCL Apprentice Recruitment" `
    -TitleLine2 "बिना परीक्षा मेरिट से चयन!" `
    -Bullets @(
        "कुल पद: 1,181 (Trade, Fresher, Tech, Grad)",
        "आवेदन अंतिम तिथि: 22 दिसंबर 2026",
        "आवेदन शुल्क: ₹0 (सभी वर्गों के लिए फ्री)",
        "योग्यता: 10वीं / 12वीं / ITI / Diploma / Grad",
        "चयन: Merit List + Document Verification"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-iocl-panipat-2026.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#9a3412" -AccentColorHex "#fde047" `
    -BadgeText "IOCL पानीपत रिफाइनरी — 324 पद" `
    -TitleLine1 "IOCL Panipat Apprentice" `
    -TitleLine2 "ऑनलाइन फॉर्म 2026 (₹0 शुल्क)" `
    -Bullets @(
        "कुल पद: 324 (Chemical, Fitter, Mech, DEO)",
        "आवेदन तिथि: 4 से 20 दिसंबर 2026",
        "आयु सीमा: 18–24 वर्ष (30 Nov 2026 तक)",
        "योग्यता: 12वीं / ITI / Diploma / Degree",
        "DV सूची: 1 जनवरी 2027 (संभावित)"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-kvs-nvs-result-2026.png" `
    -TopColorHex "#0b2a52" -BottomColorHex "#1d4ed8" -AccentColorHex "#fbbf24" `
    -BadgeText "CBSE KVS / NVS RESULT OUT!" `
    -TitleLine1 "KVS & NVS Final Result 2026" `
    -TitleLine2 "Teaching व Non-Teaching जारी" `
    -Bullets @(
        "जारीकर्ता: CBSE / KVS / NVS (All India)",
        "स्टेटस: Final Result PDF घोषित",
        "ऑफिशियल पोर्टल: kvsangathan.nic.in",
        "अपना Roll Number व Name चेक करें",
        "Direct Link के लिए BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-bihar-stet-key-2026.png" `
    -TopColorHex "#1e3a8a" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "BSEB BIHAR STET 2026 UPDATE" `
    -TitleLine1 "Bihar STET Answer Key 2026" `
    -TitleLine2 "8 दिसंबर को जारी | आपत्ति 12 Dec तक" `
    -Bullets @(
        "बोर्ड: Bihar School Examination Board",
        "Answer Key व Response Sheet: 8 Dec 2026",
        "ऑनलाइन आपत्ति: 8 से 12 दिसंबर 2026",
        "पोर्टल: stetqrs.cbrt.co.in / bsebstet.org",
        "पूरी गाइड के लिए BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-bssc-field-assistant-2026.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#047857" -AccentColorHex "#fde047" `
    -BadgeText "BSSC MAINS EXAM — 14 DEC" `
    -TitleLine1 "BSSC Field Assistant Mains" `
    -TitleLine2 "14 दिसंबर CBT परीक्षा व Admit Card" `
    -Bullets @(
        "आयोग: BSSC Bihar (विज्ञापन 03/25)",
        "परीक्षा तिथि: 14 दिसंबर 2026 (सोमवार)",
        "मोड: ऑनलाइन CBT (दो पालियों में)",
        "परीक्षा केंद्र: पटना (Patna Centers)",
        "Admit Card लिंक: BiharResult.Live"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-nlc-paramedical-2026.png" `
    -TopColorHex "#581c87" -BottomColorHex "#7e22ce" -AccentColorHex "#fde047" `
    -BadgeText "NLC INDIA PSU — 56 POSTS" `
    -TitleLine1 "NLC Paramedical भर्ती 2026" `
    -TitleLine2 "Nurse व Staff — ₹36,000/माह वेतन" `
    -Bullets @(
        "कुल पद: 56 (Nurse 17, Nursing Asst 24+)",
        "आवेदन तिथि: 5 Dec 2026 से 4 Jan 2027",
        "वेतनमान: ₹25,000 से ₹36,000 प्रति माह",
        "ऑफिशियल पोर्टल: nlcindia.in (Advt 09/26)",
        "Apply Link के लिए BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-ugc-net-admit-2026.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "NTA UGC NET DEC 2026 UPDATE" `
    -TitleLine1 "UGC NET Admit Card 2026" `
    -TitleLine2 "14–18 व 21 Dec परीक्षा हॉल टिकट" `
    -Bullets @(
        "एजेंसी: National Testing Agency (NTA)",
        "परीक्षा तिथि: 14–18 एवं 21 दिसंबर 2026",
        "लॉगिन: Application No + Date of Birth",
        "ऑफिशियल पोर्टल: ugcnet.nta.nic.in",
        "Direct Link के लिए BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-ibps-so-mains-2026.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#059669" -AccentColorHex "#fde047" `
    -BadgeText "IBPS BANKING RESULT OUT!" `
    -TitleLine1 "IBPS SO Mains Result 2026" `
    -TitleLine2 "CRP SPL-XVI रिजल्ट व स्कोरकार्ड जारी" `
    -Bullets @(
        "जारी तिथि: 7 दिसंबर 2026 (IBPS Official)",
        "अगला चरण: Phase-3 Interview (Dec 2026)",
        "प्रोविजनल अलॉटमेंट: जनवरी 2027",
        "ऑफिशियल पोर्टल: ibps.in",
        "Scorecard लिंक: BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-csir-nml-tech-2026.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#b45309" -AccentColorHex "#fde047" `
    -BadgeText "CSIR-NML GOVT JOB — 28 POSTS" `
    -TitleLine1 "CSIR-NML Technician भर्ती" `
    -TitleLine2 "10वीं + ITI | वेतन ₹63,200 तक" `
    -Bullets @(
        "स्थान: CSIR-NML जमशेदपुर (झारखंड)",
        "आवेदन तिथि: 15 Dec 2026 से 8 Jan 2027",
        "योग्यता: 10वीं (Science 55%) + ITI",
        "फीस: SC/ST/महिला ₹0 | Gen/OBC ₹500",
        "Apply Link के लिए BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-sbi-sco-rajbhasha-2026.png" `
    -TopColorHex "#0b2a52" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "SBI BANKING OFFICER — 21 POSTS" `
    -TitleLine1 "SBI राजभाषा अधिकारी भर्ती" `
    -TitleLine2 "Basic ₹48,480–₹85,920 (JMGS-I)" `
    -Bullets @(
        "पद: 21 Regular Posts (Advt 2026-27/32)",
        "अंतिम तिथि: 20 दिसंबर 2026 (Exam Jan 2027)",
        "आयु सीमा: 23 से 32 वर्ष (31 Oct 2026 तक)",
        "फीस: SC/ST/PwBD ₹0 | Gen/OBC ₹750",
        "Direct Apply Link: BiharResult.Live"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-iiit-lucknow-2026.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#047857" -AccentColorHex "#fde047" `
    -BadgeText "IIIT LUCKNOW GOVT — 51 POSTS" `
    -TitleLine1 "IIIT लखनऊ भर्ती 2026" `
    -TitleLine2 "36 Faculty + 15 Non-Teaching पद" `
    -Bullets @(
        "Non-Teaching: Jr Asst, JE, Tech, Registrar",
        "अंतिम तिथि: 31 जनवरी 2027 (Samarth पोर्टल)",
        "आयु: Group C 27, Group B 32, Group A 45–55",
        "ऑफिशियल पोर्टल: iiitl.ac.in",
        "पूरी पात्रता के लिए BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-nhpc-gate-2026.png" `
    -TopColorHex "#581c87" -BottomColorHex "#7e22ce" -AccentColorHex "#fde047" `
    -BadgeText "NHPC NAVRATNA PSU — GATE" `
    -TitleLine1 "NHPC Trainee Engineer भर्ती" `
    -TitleLine2 "₹16–17 Lakh/Year CTC (E2 Grade)" `
    -Bullets @(
        "ब्रांच: Civil, Electrical, Mech, E&C, IT",
        "चयन: GATE 2025 / GATE 2026 स्कोर",
        "अंतिम तिथि: 26 दिसंबर 2026 (शाम 5 बजे)",
        "फीस: SC/ST/महिला ₹0 | Gen/OBC ₹708",
        "Apply Link के लिए BiharResult.Live देखें"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-tre4-stet-bseb-2027.png" `
    -TopColorHex "#7f1d1d" -BottomColorHex "#991b1b" -AccentColorHex "#fde047" `
    -BadgeText "BIHAR MEGA ALERT — 9 DEC 2026" `
    -TitleLine1 "BPSC TRE 4.0 • STET • BSEB" `
    -TitleLine2 "33,320 शिक्षक | Answer Key | Timetable" `
    -Bullets @(
        "BPSC TRE 4.0: 33,320 पद (Exam Jan 2027+)",
        "Bihar STET 2026 Key OUT: आपत्ति 12 Dec तक",
        "STET फीस: ₹50/प्रश्न | Gen 50% / Women 40%",
        "BSEB 2027: Inter 1–12 Feb | Matric 17–26 Feb",
        "पूरी जानकारी व लिंक: BiharResult.Live"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-bpsc-arts-bssc-2026.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#9a3412" -AccentColorHex "#fde047" `
    -BadgeText "BIHAR BPSC & BSSC — 9 DEC UPDATE" `
    -TitleLine1 "BPSC Arts Officer & BSSC" `
    -TitleLine2 "नई भर्ती ₹1.12L वेतन | परीक्षा स्थगित!" `
    -Bullets @(
        "BPSC Advt 26/2026: District Arts Officer",
        "वेतन: Level-6 (₹35,400–₹1,12,400) | फीस ₹100",
        "आवेदन तिथि: 23 Dec 2026 से 22 Jan 2027",
        "BSSC Sports Trainer (08/25): 15 Dec CBT स्थगित",
        "Official Notice PDF: BiharResult.Live"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-ibps-rrb-clerk-2026.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#047857" -AccentColorHex "#fde047" `
    -BadgeText "IBPS CRP RRBs-XV — ADMIT CARD" `
    -TitleLine1 "IBPS RRB Clerk Admit Card" `
    -TitleLine2 "Prelims Exam: 12 & 13 Dec 2026" `
    -Bullets @(
        "पद: Office Assistant (Multipurpose) Prelims",
        "परीक्षा तिथि: 12 और 13 दिसंबर 2026",
        "पैटर्न: 80 प्रश्न | 45 मिनट | -0.25 निगेटिव",
        "लॉगिन: Registration No + DOB (DD-MM-YY)",
        "Direct Download Link: BiharResult.Live"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-ssc-chsl-tier1-2026.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "SSC CHSL 2026 — 2,536 POSTS" `
    -TitleLine1 "SSC CHSL Tier-1 Admit Card" `
    -TitleLine2 "Exam Live: 3 से 31 दिसंबर 2026" `
    -Bullets @(
        "पद: 2,536 (LDC, JSA & DEO — 10+2 Level)",
        "आवेदक: ~15.71 लाख | 18 दिन CBT परीक्षा",
        "एडमिट कार्ड: परीक्षा से 2–3 दिन पहले लाइव",
        "पोर्टल: ssc.gov.in (OTR Login से डाउनलोड)",
        "City Slip व Direct Link: BiharResult.Live"
    )

New-HindiMixInstagramBanner -FileName "ig-hindi-bhel-bel-rrb-icg-2026.png" `
    -TopColorHex "#1e3a8a" -BottomColorHex "#0369a1" -AccentColorHex "#fde047" `
    -BadgeText "ALL-INDIA PSU, RAILWAY & DEFENCE" `
    -TitleLine1 "BHEL • BEL • RRB • ICG 2026" `
    -TitleLine2 "Admit Card, Answer Key & New Form" `
    -Bullets @(
        "BHEL Artisan (660 पद): Admit Card OUT (11 Dec)",
        "BEL Engineer (350 पद): Admit Card OUT (22 Dec)",
        "RRB Paramedical Key (590): Last Date 14 Dec",
        "Coast Guard AC (170 पद): Apply 14–27 Dec",
        "सभी Direct Official Links: BiharResult.Live"
    )
