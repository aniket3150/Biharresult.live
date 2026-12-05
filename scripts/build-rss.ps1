$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$raw = [System.IO.File]::ReadAllText("js\posts-data.js", $utf8NoBom)

# Extract JSON array from `const postsData = [ ... ];`
$start = $raw.IndexOf('[')
$end = $raw.LastIndexOf(']')
if ($start -lt 0 -or $end -le $start) {
    throw "Could not parse postsData array in js/posts-data.js"
}
$jsonText = $raw.Substring($start, $end - $start + 1)
$posts = $jsonText | ConvertFrom-Json

function Escape-Xml([string]$s) {
    if ([string]::IsNullOrEmpty($s)) { return "" }
    return $s.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;').Replace("'", '&apos;')
}

function Format-Rfc2822([string]$dateStr) {
    try {
        $dt = [DateTime]::ParseExact($dateStr.Substring(0, 10), "yyyy-MM-dd", [System.Globalization.CultureInfo]::InvariantCulture)
        return $dt.ToString("ddd, dd MMM yyyy 09:00:00 +0530", [System.Globalization.CultureInfo]::InvariantCulture)
    } catch {
        return [DateTime]::UtcNow.ToString("ddd, dd MMM yyyy HH:mm:ss GMT", [System.Globalization.CultureInfo]::InvariantCulture)
    }
}

$topPosts = $posts | Select-Object -First 30
$nowRfc = [DateTime]::Now.ToString("ddd, dd MMM yyyy HH:mm:ss +0530", [System.Globalization.CultureInfo]::InvariantCulture)

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine('<?xml version="1.0" encoding="UTF-8"?>')
[void]$sb.AppendLine('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">')
[void]$sb.AppendLine('  <channel>')
[void]$sb.AppendLine('    <title>BiharResult.Live — Latest Sarkari Result, Govt Jobs, Admit Card &amp; Exam Updates</title>')
[void]$sb.AppendLine('    <link>https://biharresult.live/</link>')
[void]$sb.AppendLine('    <description>Verified Pan-India Sarkari Result, Bihar Board, BPSC, BSSC, SSC, UPSC, Railway RRB, UP Police, Admit Cards, Answer Keys, and Scholarships in Hindi &amp; English.</description>')
[void]$sb.AppendLine('    <language>en-in</language>')
[void]$sb.AppendLine("    <lastBuildDate>$nowRfc</lastBuildDate>")
[void]$sb.AppendLine('    <atom:link href="https://biharresult.live/rss.xml" rel="self" type="application/rss+xml" />')

foreach ($p in $topPosts) {
    $title = Escape-Xml $p.title
    $relUrl = ($p.url -replace '^/', '')
    $link = "https://biharresult.live/$relUrl"
    $cat = Escape-Xml ($p.category)
    $org = if ($p.organization) { $p.organization } else { "BiharResult.Live" }
    $status = if ($p.status) { $p.status } else { "Latest Update" }
    $state = if ($p.state) { $p.state } else { "All India" }
    $desc = Escape-Xml "$($p.title) — $status ($org, $state). Check official dates, eligibility, selection process, and direct official links on BiharResult.Live."
    $pubDate = Format-Rfc2822 $(if ($p.lastUpdated) { $p.lastUpdated } else { $p.date })

    [void]$sb.AppendLine('    <item>')
    [void]$sb.AppendLine("      <title>$title</title>")
    [void]$sb.AppendLine("      <link>$link</link>")
    [void]$sb.AppendLine("      <guid isPermaLink=`"true`">$link</guid>")
    [void]$sb.AppendLine("      <pubDate>$pubDate</pubDate>")
    [void]$sb.AppendLine("      <category>$cat</category>")
    [void]$sb.AppendLine("      <description>$desc</description>")
    [void]$sb.AppendLine('    </item>')
}

[void]$sb.AppendLine('  </channel>')
[void]$sb.AppendLine('</rss>')

[System.IO.File]::WriteAllText("rss.xml", $sb.ToString(), $utf8NoBom)
[xml]$verify = [System.IO.File]::ReadAllText("rss.xml", $utf8NoBom)
Write-Output "Generated rss.xml successfully: valid XML with $($verify.rss.channel.item.Count) items."
