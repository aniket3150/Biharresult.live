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

New-DiscoverBanner -FileName "up-police-si-2026-banner.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#1e3a8a" -AccentColorHex "#f59e0b" `
    -BadgeText "UPPRPB VACANCY ALERT — 1,668 POSTS" `
    -Line1 "UP Police SI Recruitment 2026" `
    -Line2 "1,668 Posts | Apply Till 4 Jan" `
    -SubText "Qualification: Graduation | Age: 21-28 Yrs | Fee: Rs 500/400 | uppbpb.gov.in"

New-DiscoverBanner -FileName "rbi-grade-a-2026-banner.png" `
    -TopColorHex "#14332b" -BottomColorHex "#065f46" -AccentColorHex "#fbbf24" `
    -BadgeText "RBI BANKING JOB — 40 OFFICERS" `
    -Line1 "RBI Officers Grade 'A' 2026" `
    -Line2 "Online Form | Last Date 24 Dec" `
    -SubText "Graduation 55% / PG 50% | Age: 21-28 Yrs | CBT Exam: 18 Jan 2027 | rbi.org.in"

New-DiscoverBanner -FileName "bpsc-aedo-2026-banner.png" `
    -TopColorHex "#3b0764" -BottomColorHex "#581c87" -AccentColorHex "#facc15" `
    -BadgeText "BPSC BIHAR VACANCY — 935 POSTS" `
    -Line1 "BPSC AEDO Recruitment 2026" `
    -Line2 "935 Posts | No Interview | Fee Rs 100" `
    -SubText "Apply Open: 1-31 Dec 2026 | Graduation | Prelims + Mains | bpsc.bihar.gov.in"

New-DiscoverBanner -FileName "nsc-177-posts-2026-banner.png" `
    -TopColorHex "#14532d" -BottomColorHex "#166534" -AccentColorHex "#facc15" `
    -BadgeText "CENTRAL PSU JOB — 177 VACANCIES" `
    -Line1 "NSC Recruitment 2026" `
    -Line2 "177 Trainee & Officer Posts" `
    -SubText "Apply: 9 Dec 2026 - 8 Jan 2027 | CBT: 21 Feb 2027 | indiaseeds.com"

New-DiscoverBanner -FileName "rrc-ncr-2026-banner.png" `
    -TopColorHex "#1e1b4b" -BottomColorHex "#3730a3" -AccentColorHex "#fbbf24" `
    -BadgeText "RAILWAY RRC NCR PRAYAGRAJ" `
    -Line1 "RRC NCR Group C & D 2026" `
    -Line2 "Scouts & Guides Quota Form" `
    -SubText "Last Date: 31 Dec 2026 | 10th / 12th / ITI | Fee Refundable | rrcpryj.org"

New-DiscoverBanner -FileName "upsssc-excise-pet-2026-banner.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#9a3412" -AccentColorHex "#fde047" `
    -BadgeText "UPSSSC PET/PST ADMIT CARD OUT" `
    -Line1 "UPSSSC Excise Constable" `
    -Line2 "PET Admit Card 2026 (7-8 Dec)" `
    -SubText "Lucknow Physical Test | Shift 1: 7 AM | Shift 2: 11 AM | upsssc.gov.in"

New-DiscoverBanner -FileName "ibps-clerk-mains-2026-banner.png" `
    -TopColorHex "#0c4a6e" -BottomColorHex "#0369a1" -AccentColorHex "#facc15" `
    -BadgeText "IBPS BANKING MAINS — 27 DEC" `
    -Line1 "IBPS Clerk Mains 2026" `
    -Line2 "160 Questions | 200 Marks Pattern" `
    -SubText "Exam Date: 27 Dec 2026 | 125 Mins | 0.25 Negative Marking | ibps.in"

New-DiscoverBanner -FileName "ccl-apprentice-2026-banner.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#065f46" -AccentColorHex "#facc15" `
    -BadgeText "CCL COAL INDIA — 1,181 POSTS" `
    -Line1 "CCL Apprentice Recruitment" `
    -Line2 "1,181 Posts | Zero Fee | No Exam" `
    -SubText "Apply Till 22 Dec 2026 | 10th / 12th / ITI / Diploma / Grad | Merit Selection"

New-DiscoverBanner -FileName "iocl-panipat-2026-banner.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#9a3412" -AccentColorHex "#fde047" `
    -BadgeText "IOCL PANIPAT REFINERY — 324 POSTS" `
    -Line1 "IOCL Apprentice 2026 Form" `
    -Line2 "324 Posts | Zero Fee | Last Date 20 Dec" `
    -SubText "12th / ITI / Diploma / Grad | Age: 18-24 Yrs | Merit List + DV | iocl.com"

New-DiscoverBanner -FileName "bsf-tradesman-key-2026-banner.png" `
    -TopColorHex "#1e293b" -BottomColorHex "#0f172a" -AccentColorHex "#fbbf24" `
    -BadgeText "BSF ANSWER KEY & RESPONSE SHEET" `
    -Line1 "BSF Constable Tradesman" `
    -Line2 "Answer Key 2026 (2 Dec CBT)" `
    -SubText "Download Response Sheet & Raise Online Objections at rectt.bsf.gov.in"

New-DiscoverBanner -FileName "bihar-stet-answer-key-2026-banner.png" `
    -TopColorHex "#1e3a8a" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "BSEB BIHAR STET 2026 ANSWER KEY" `
    -Line1 "Bihar STET 2026 Answer Key" `
    -Line2 "Release: 8 Dec | Objection: 8-12 Dec" `
    -SubText "Download Response Sheet & Challenge Online at stetqrs.cbrt.co.in / bsebstet.org"

New-DiscoverBanner -FileName "bssc-field-assistant-mains-2026-banner.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#065f46" -AccentColorHex "#fde047" `
    -BadgeText "BSSC ADVT. 03/25 MAINS EXAM" `
    -Line1 "BSSC Field Assistant Mains" `
    -Line2 "14 Dec 2026 CBT | Patna Centers" `
    -SubText "Two-Shift Online Exam Schedule & Admit Card Guide at bssc.bihar.gov.in"

New-DiscoverBanner -FileName "nlc-india-paramedical-2026-banner.png" `
    -TopColorHex "#701a75" -BottomColorHex "#86198f" -AccentColorHex "#fde047" `
    -BadgeText "NLC INDIA PSU — 56 POSTS" `
    -Line1 "NLC Paramedical Staff 2026" `
    -Line2 "Nurse & Tech | Rs 25k-36k/Mo" `
    -SubText "Apply Online 5 Dec 2026 - 4 Jan 2027 | Advt. 09/2026 | nlcindia.in"

New-DiscoverBanner -FileName "nta-ugc-net-dec-2026-banner.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#1e3a8a" -AccentColorHex "#fde047" `
    -BadgeText "NTA UGC NET DEC 2026 ADMIT CARD" `
    -Line1 "UGC NET Dec 2026 Admit Card" `
    -Line2 "Exam: 14-18 & 21 Dec 2026" `
    -SubText "Download Hall Ticket & Exam City Slip at ugcnet.nta.nic.in"

New-DiscoverBanner -FileName "ibps-so-mains-result-2026-banner.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#047857" -AccentColorHex "#fde047" `
    -BadgeText "IBPS CRP SPL-XVI RESULT OUT" `
    -Line1 "IBPS SO Mains Result 2026" `
    -Line2 "Scorecard Out | Interview Dec" `
    -SubText "Check Qualification Status & Interview Schedule at ibps.in"

New-DiscoverBanner -FileName "csir-nml-technician-2026-banner.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#9a3412" -AccentColorHex "#fde047" `
    -BadgeText "CSIR-NML JAMSHEDPUR — 28 POSTS" `
    -Line1 "CSIR-NML Technician Gr-II" `
    -Line2 "10th + ITI | Rs 19,900-63,200" `
    -SubText "Apply Online 15 Dec 2026 - 8 Jan 2027 | SC/ST/Female Rs 0 | nml.res.in"

New-DiscoverBanner -FileName "sbi-sco-rajbhasha-2026-banner.png" `
    -TopColorHex "#0b2a52" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "SBI SCO REGULAR — 21 POSTS" `
    -Line1 "SBI Rajbhasha Adhikari 2026" `
    -Line2 "JMGS-I | Basic Rs 48,480-85,920" `
    -SubText "Apply Online Till 20 Dec 2026 | Advt. CRPD/SCO/2026-27/32 | sbi.bank.in"

New-DiscoverBanner -FileName "iiit-lucknow-51-posts-2026-banner.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#047857" -AccentColorHex "#fde047" `
    -BadgeText "IIIT LUCKNOW — 51 POSTS" `
    -Line1 "IIIT Lucknow Recruitment 2026" `
    -Line2 "36 Faculty + 15 Non-Teaching" `
    -SubText "Junior Assistant, JE, Registrar & Faculty | Last Date 31 Jan 2027 | iiitl.ac.in"

New-DiscoverBanner -FileName "nhpc-trainee-engineer-2026-banner.png" `
    -TopColorHex "#581c87" -BottomColorHex "#7e22ce" -AccentColorHex "#fde047" `
    -BadgeText "NHPC NAVRATNA PSU — GATE 2025/26" `
    -Line1 "NHPC Trainee Engineer 2026" `
    -Line2 "E2 Grade | Rs 50,000-1,60,000" `
    -SubText "Rs 16-17 LPA CTC | SC/ST/Female Rs 0 | Last Date 26 Dec 2026 | nhpcindia.com"

New-DiscoverBanner -FileName "uksssc-constable-1694-2026-banner.png" `
    -TopColorHex "#14532d" -BottomColorHex "#15803d" -AccentColorHex "#fde047" `
    -BadgeText "UKSSSC ADVT. 84/2026 — 1,694 POSTS" `
    -Line1 "UKSSSC Constable & Fireman" `
    -Line2 "Apply Starts 8 Dec | Last Date 30 Dec" `
    -SubText "12th Pass | Police, Forest Guard, Jail Warder | Exam 4 Apr 2027 | sssc.uk.gov.in"

New-DiscoverBanner -FileName "upessc-up-pgt-2026-admit-card-banner.png" `
    -TopColorHex "#1e3a8a" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "UPESSC UP PGT ADMIT CARD 2026" `
    -Line1 "UP PGT Exam City & Admit Card" `
    -Line2 "Exam: 15-16 Dec | Admit Card: 12 Dec" `
    -SubText "2 Shifts (9:30 AM & 2:30 PM) | Advt. 06/2026 | upessc.up.gov.in"

New-DiscoverBanner -FileName "up-super-tet-2026-answer-key-banner.png" `
    -TopColorHex "#991b1b" -BottomColorHex "#b91c1c" -AccentColorHex "#fde047" `
    -BadgeText "UPESSC ADVT. 05/2026 — LAST DATE 11 DEC" `
    -Line1 "UP Super TET Answer Key 2026" `
    -Line2 "Objection Window Open Till 11 Dec" `
    -SubText "3 Dec Exam Master Key | Fee Rs 100/Question | upessc.up.gov.in"

New-DiscoverBanner -FileName "cci-scorecard-result-2026-banner.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#1e293b" -AccentColorHex "#fde047" `
    -BadgeText "COTTON CORPORATION OF INDIA RESULT" `
    -Line1 "CCI Scorecard & Result 2026" `
    -Line2 "Download Marks PDF Till 31 Dec" `
    -SubText "Advt. DR/CCI/2026 (Posts 101-107) | Login at cotcorp.org.in"

New-DiscoverBanner -FileName "bhel-artisan-admit-2026-banner.png" `
    -TopColorHex "#1e3a8a" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "BHEL ADVT. 01/2026 — 660 POSTS" `
    -Line1 "BHEL Artisan Admit Card 2026" `
    -Line2 "CBT Exam: 11 Dec | Hall Ticket Out" `
    -SubText "Fitter, Welder, Machinist, Electrician & More | Download at careers.bhel.in"

New-DiscoverBanner -FileName "bel-pe-admit-2026-banner.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#0369a1" -AccentColorHex "#fde047" `
    -BadgeText "BEL PROBATIONARY ENGINEER — 350 POSTS" `
    -Line1 "BEL Engineer Admit Card 2026" `
    -Line2 "CBT Exam: 22 Dec | E-II Grade PSU" `
    -SubText "Electronics (200) & Mechanical (150) | Pay Rs 40k-1.40L | bel-india.in"

New-DiscoverBanner -FileName "rrb-paramedical-key-2026-banner.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#b45309" -AccentColorHex "#fde047" `
    -BadgeText "RRB CEN 05/2026 — 590 POSTS" `
    -Line1 "RRB Paramedical Answer Key" `
    -Line2 "Response Sheet Out | Last Date 14 Dec" `
    -SubText "23 & 25 Nov CBT | Objection Fee Rs 50/Q | Download at rrbcdg.gov.in"

New-DiscoverBanner -FileName "icg-ac-01-2028-banner.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#047857" -AccentColorHex "#fde047" `
    -BadgeText "INDIAN COAST GUARD — 01/2028 BATCH" `
    -Line1 "ICG Assistant Commandant 2026" `
    -Line2 "170 Posts | Apply 14-27 Dec 2026" `
    -SubText "GD & Technical Branch | Age 21-25 Yrs | joinindiancoastguard.cdac.in"

New-DiscoverBanner -FileName "bpsc-tre-4-2026-27-banner.png" `
    -TopColorHex "#7f1d1d" -BottomColorHex "#991b1b" -AccentColorHex "#fde047" `
    -BadgeText "BPSC TRE 4.0 — ADVT. 15/2026 (33,320 POSTS)" `
    -Line1 "BPSC TRE 4.0 Exam Date 2027" `
    -Line2 "33,320 Posts | Syllabus & Admit Card" `
    -SubText "PRT, Middle, TGT & PGT | 150 MCQs (No Negative Marking) | bpsc.bihar.gov.in"

New-DiscoverBanner -FileName "bihar-stet-result-2026-banner.png" `
    -TopColorHex "#1e3a8a" -BottomColorHex "#0f172a" -AccentColorHex "#fde047" `
    -BadgeText "BSEB BIHAR STET 2026 RESULT & TRE 4.0" `
    -Line1 "Bihar STET 2026 Result Date" `
    -Line2 "Answer Key Out | Passing Marks & Cut-Off" `
    -SubText "Objection Till 12 Dec | Normalization & TRE 4.0 Eligibility | bsebstet.org"

New-DiscoverBanner -FileName "bpsc-arts-culture-2026-banner.png" `
    -TopColorHex "#7c2d12" -BottomColorHex "#9a3412" -AccentColorHex "#fde047" `
    -BadgeText "BPSC ADVT. 26/2026 — BIHAR GOVT JOB" `
    -Line1 "BPSC District Arts & Culture" `
    -Line2 "Officer 2026 | Pay Rs 35.4k-1.12L" `
    -SubText "Apply 23 Dec 2026 - 22 Jan 2027 | Fee Rs 100 | bpsc.bihar.gov.in"

New-DiscoverBanner -FileName "bssc-sports-trainer-postponed-2026-banner.png" `
    -TopColorHex "#991b1b" -BottomColorHex "#b91c1c" -AccentColorHex "#fde047" `
    -BadgeText "BSSC ADVT. 08/25 — OFFICIAL NOTICE" `
    -Line1 "BSSC Sports Trainer Exam" `
    -Line2 "15 Dec 2026 CBT Postponed" `
    -SubText "New Exam Date Soon at bssc.bihar.gov.in | Check Official Update"

New-DiscoverBanner -FileName "ibps-rrb-clerk-admit-2026-banner.png" `
    -TopColorHex "#064e3b" -BottomColorHex "#047857" -AccentColorHex "#fde047" `
    -BadgeText "IBPS CRP RRBs-XV — ADMIT CARD OUT" `
    -Line1 "IBPS RRB Clerk Admit Card" `
    -Line2 "Prelims Exam: 12 & 13 Dec 2026" `
    -SubText "Office Assistant (Multipurpose) Call Letter Download at ibps.in"

New-DiscoverBanner -FileName "ssc-chsl-tier1-admit-2026-banner.png" `
    -TopColorHex "#0f172a" -BottomColorHex "#1d4ed8" -AccentColorHex "#fde047" `
    -BadgeText "SSC CHSL 2026 — 2,536 POSTS" `
    -Line1 "SSC CHSL Tier-1 Admit Card" `
    -Line2 "Exam Live: 3-31 Dec 2026" `
    -SubText "LDC, JSA & DEO | Download Date-Wise Hall Ticket at ssc.gov.in"
