param(
    [string]$Root = "d:\portfolio\BiharResult.Live",
    [string]$ExpectedVersion = ""
)

$ErrorActionPreference = "Stop"
if (-not $ExpectedVersion) {
    $idxRaw = Get-Content (Join-Path $Root "index.html") -Raw -Encoding UTF8
    if ($idxRaw -match 'css/style\.css\?v=([0-9a-zA-Z_-]+)') {
        $ExpectedVersion = $Matches[1]
    }
}
$htmlFiles = Get-ChildItem $Root -Recurse -Filter "*.html" | Where-Object { $_.Name -notlike "google*" -and $_.FullName -notmatch '\\(automation|reels-engine|generated-reels|node_modules)\\' }

$brokenLinks = @()
$invalidJsonLd = @()
$badSchema = @()
$missingDefer = @()
$oldCss = @()
$missingNav = @()
$missingPolicy = @()
$jobPostingCount = 0
$page2Noindex = 0

foreach ($f in $htmlFiles) {
    $rel = $f.FullName.Substring($Root.Length + 1)
    $raw = Get-Content $f.FullName -Raw -Encoding UTF8

    if ($rel -ne "404.html") {
        if ($raw -notmatch "style\.css\?v=$ExpectedVersion") { $oldCss += $rel }
        if ($raw -notmatch 'central-jobs\.html') { $missingNav += $rel }
        if ($raw -notmatch 'editorial-policy\.html') { $missingPolicy += $rel }
    }
    if ($raw -match 'js/(?:main|posts-data)\.js[^"]*"\s*>' -and $raw -notmatch 'js/(?:main|posts-data)\.js[^>]*defer') {
        $missingDefer += $rel
    }
    if ($raw -match 'https://biharresult\.live/jobs\.html') { $badSchema += $rel }
    if ($raw -match '"@type"\s*:\s*"JobPosting"') { $jobPostingCount++ }
    if ($rel -match '-page-2\.html$' -and $raw -match 'content="noindex, follow"') { $page2Noindex++ }

    # Validate JSON-LD
    $ldMatches = [regex]::Matches($raw, '<script type="application/ld\+json">([\s\S]*?)</script>')
    foreach ($lm in $ldMatches) {
        try { $null = $lm.Groups[1].Value | ConvertFrom-Json }
        catch { $invalidJsonLd += "$rel : $($_.Exception.Message)" }
    }

    # Validate internal links
    $hrefs = [regex]::Matches($raw, 'href="([^"]+)"')
    foreach ($m in $hrefs) {
        $h = $m.Groups[1].Value
        if ($h -match '^(https?:|mailto:|tel:|#|javascript:)') { continue }
        $cleanH = ($h -split '\?')[0] -split '#' | Select-Object -First 1
        if (-not $cleanH) { continue }
        $target = if ($cleanH.StartsWith("/")) { Join-Path $Root $cleanH.TrimStart("/") } else { [System.IO.Path]::GetFullPath((Join-Path $f.DirectoryName $cleanH)) }
        if (-not (Test-Path $target)) { $brokenLinks += "$rel -> $h" }
    }
}

$xmlOk = $true
try { [xml]$smXml = Get-Content (Join-Path $Root "sitemap.xml") -Raw -Encoding UTF8; $urlCount = $smXml.urlset.url.Count }
catch { $xmlOk = $false; $urlCount = 0 }

Write-Output "=== BIHARRESULT.LIVE QA CHECK ==="
Write-Output "Total content HTML files: $($htmlFiles.Count)"
Write-Output "Broken internal links: $($brokenLinks.Count)"
Write-Output "Invalid JSON-LD blocks: $($invalidJsonLd.Count)"
Write-Output "Broken /jobs.html schema URLs: $($badSchema.Count)"
Write-Output "Pages missing defer on main/posts-data JS: $($missingDefer.Count)"
Write-Output "Pages on outdated CSS version: $($oldCss.Count)"
Write-Output "Pages missing Pan-India nav: $($missingNav.Count)"
Write-Output "Pages missing Editorial Policy footer: $($missingPolicy.Count)"
Write-Output "Open job posts with JobPosting schema: $jobPostingCount"
Write-Output "Thin page-2 files with noindex, follow: $page2Noindex / 8"
Write-Output "sitemap.xml valid XML: $xmlOk ($urlCount URLs)"

if ($brokenLinks.Count -gt 0 -or $invalidJsonLd.Count -gt 0) {
    $brokenLinks | ForEach-Object { Write-Output "  BROKEN: $_" }
    $invalidJsonLd | ForEach-Object { Write-Output "  JSON-LD ERR: $_" }
    exit 1
}
