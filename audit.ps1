$files = Get-ChildItem -Recurse -Filter *.html
$outPath = 'CONTENT-AUDIT-AND-SEO-IMPROVEMENTS.md'
$header = "## Content Audit Report`n`n| File | Title | Description | Words | Classification |
|---|---|---|---|---|"
Set-Content -Path $outPath -Value $header -Encoding UTF8
foreach ($file in $files) {
    $content = Get-Content $file.FullName -Raw
    $title = ''
    if ($content -match '<title>(.*?)</title>') { $title = $matches[1] }
    $desc = ''
    if ($content -match '<meta name="description" content="([^"]*)"') { $desc = $matches[1] }
    $hasPlaceholder = $content -match 'PLACEHOLDER|TODO|To Be Updated|TBD'
    $plain = $content -replace '<[^>]+>', '' -replace '\s+', ' '
    $words = ($plain.Trim().Split(' ') | Measure-Object).Count
    if (-not $title) { $class = 'Missing Title' }
    elseif ($hasPlaceholder) { $class = 'Needs Improvement' }
    elseif ($words -lt 150) { $class = 'Thin' }
    else { $class = 'High Quality' }
    $line = "| $($file.FullName) | $title | $desc | $words | $class |"
    Add-Content -Path $outPath -Value $line -Encoding UTF8
}
