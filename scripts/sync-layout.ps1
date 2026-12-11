param(
    [string]$Root = "d:\portfolio\BiharResult.Live",
    [string]$Version = "20261130a"
)

$ErrorActionPreference = "Stop"

function Get-NavBlock([string]$prefix) {
return @"
  <nav class="main-nav" aria-label="Main navigation">
    <div class="container">
      <ul id="main-menu">
        <li><a href="${prefix}index.html">Home</a></li>
        <li><a href="${prefix}bihar-updates.html">Bihar Special</a></li>
        <li><a href="${prefix}latest-jobs.html">Latest Jobs</a></li>
        <li><a href="${prefix}latest-result.html">Results</a></li>
        <li><a href="${prefix}admit-card.html">Admit Card</a></li>
        <li><a href="${prefix}answer-key.html">Answer Key</a></li>
        <li><a href="${prefix}central-jobs.html">Central Exams</a></li>
        <li><a href="${prefix}entrance-exams.html">Entrance</a></li>
        <li><a href="${prefix}admission.html">Admissions</a></li>
        <li><a href="${prefix}scholarships.html">Scholarships</a></li>
        <li><a href="${prefix}state-exams.html">State Exams</a></li>
        <li><a href="${prefix}bihar-board.html">Bihar Board</a></li>
        <li><a href="${prefix}university.html">University</a></li>
      </ul>
    </div>
  </nav>
"@
}

function Get-FooterBlock([string]$prefix) {
return @"
  <footer>
    <div class="container footer-grid">
      <div class="footer-about">
        <div class="brand-wrap">
          <img src="${prefix}assets/logo/logo.svg" alt="BiharResult.Live" width="40" height="40" loading="lazy">
          <span class="brand-title" style="font-size: 1.15rem; color: #fff;">BiharResult.Live</span>
        </div>
        <p style="margin-top: 0.75rem; font-size: 0.88rem; line-height: 1.6; opacity: 0.9;">
          Independent Pan-India education and examination portal providing structured, verified updates for Government Jobs, Results, Admit Cards, Entrance Exams, and Scholarships.
        </p>
      </div>
      <div class="footer-links">
        <h3>Exam Hubs</h3>
        <ul>
          <li><a href="${prefix}bihar-updates.html">Bihar Special Hub</a></li>
          <li><a href="${prefix}latest-jobs.html">Latest Govt Jobs</a></li>
          <li><a href="${prefix}latest-result.html">Latest Results</a></li>
          <li><a href="${prefix}admit-card.html">Admit Cards</a></li>
          <li><a href="${prefix}central-jobs.html">Central Govt Exams</a></li>
          <li><a href="${prefix}entrance-exams.html">Entrance Exams</a></li>
          <li><a href="${prefix}scholarships.html">Scholarships</a></li>
          <li><a href="${prefix}state-exams.html">State-Wise Exams</a></li>
          <li><a href="${prefix}age-calculator.html">Age Calculator</a></li>
          <li><a href="${prefix}search.html">Smart Search</a></li>
        </ul>
      </div>
      <div class="footer-links">
        <h3>Trust &amp; Legal</h3>
        <ul>
          <li><a href="${prefix}about.html">About Us</a></li>
          <li><a href="${prefix}editorial-policy.html">Editorial Policy</a></li>
          <li><a href="${prefix}correction-policy.html">Correction Policy</a></li>
          <li><a href="${prefix}contact.html">Contact Us</a></li>
          <li><a href="${prefix}privacy-policy.html">Privacy Policy</a></li>
          <li><a href="${prefix}disclaimer.html">Disclaimer</a></li>
          <li><a href="${prefix}terms.html">Terms &amp; Conditions</a></li>
        </ul>
      </div>
      <div class="footer-social">
        <h3>Official Channels</h3>
        <p style="font-size: 0.85rem; margin-bottom: 0.75rem; opacity: 0.9;">Follow for daily verified exam and job alerts:</p>
        <div class="social-btns">
          <a href="https://www.instagram.com/biharresult.live/" class="social-btn instagram" target="_blank" rel="noopener noreferrer">Instagram</a>
          <a href="https://t.me/biharresultlive" class="social-btn telegram" target="_blank" rel="noopener noreferrer">Telegram</a>
          <a href="https://whatsapp.com/channel/0029Vb9gUBXGE56kppWg8C40" class="social-btn whatsapp" target="_blank" rel="noopener noreferrer">WhatsApp</a>
        </div>
      </div>
    </div>
    <div class="footer-bottom">
      <div class="container">
        <p>&copy; <span class="current-year">2026</span> BiharResult.Live &mdash; Independent Pan-India Education &amp; Examination Portal. Always verify from official sources.</p>
      </div>
    </div>
  </footer>
"@
}

$htmlFiles = Get-ChildItem $Root -Recurse -Filter "*.html" | Where-Object {
    $_.Name -notlike "google*" -and $_.Name -ne "404.html"
}

$updated = 0
foreach ($f in $htmlFiles) {
    $rel = $f.FullName.Substring($Root.Length + 1)
    $depth = ($rel -split '\\').Count - 1
    $prefix = if ($depth -eq 0) { "" } else { ("../" * $depth) }

    $raw = Get-Content $f.FullName -Raw -Encoding UTF8
    $orig = $raw

    # 1. Update tagline to Pan-India
    $raw = $raw -replace '<p class="brand-tagline">[^<]*</p>', '<p class="brand-tagline">Pan-India Sarkari Result, Govt Jobs, Admit Card &amp; Exam Portal</p>'

    # 2. Update CSS cache-bust version
    $raw = $raw -replace 'css/style\.css(\?v=[^"]*)?', "css/style.css?v=$Version"

    # 3. Sync Main Navigation
    $navHtml = Get-NavBlock $prefix
    $raw = [regex]::Replace($raw, '<nav class="main-nav"[\s\S]*?</nav>', $navHtml)

    # 4. Sync Footer
    $footerHtml = Get-FooterBlock $prefix
    $raw = [regex]::Replace($raw, '<footer\b[\s\S]*?</footer>', $footerHtml)

    # 5. Add defer and updated version to posts-data.js, main.js, latest-updates-manual.js, analytics.js
    $raw = [regex]::Replace($raw, '<script\s+src="([^"]*js/(?:posts-data|main|latest-updates-manual)\.js)(?:\?v=[^"]*)?"\s*>', "<script src=`"`$1?v=$Version`" defer>")
    $raw = [regex]::Replace($raw, '<script\s+src="([^"]*js/(?:posts-data|main|latest-updates-manual)\.js)(?:\?v=[^"]*)?"\s+defer\s*>', "<script src=`"`$1?v=$Version`" defer>")
    $raw = [regex]::Replace($raw, '<script\s+src="([^"]*analytics\.js)(?:\?v=[^"]*)?"(\s+defer)?\s*>', "<script src=`"`$1?v=$Version`" defer>")

    if ($raw -ne $orig) {
        Set-Content $f.FullName $raw -Encoding UTF8 -NoNewline
        $updated++
    }
}

Write-Output "Synced layout, Pan-India nav/footer, CSS version ($Version), and defer scripts on $updated HTML files."
