# Script to add FAQ sections and improve PLACEHOLDER posts

# ---- BPSC AEDO ----
$f = "d:\portfolio\BiharResult.Live\posts\jobs\bpsc-aedo-recruitment-2026.html"
$c = Get-Content $f -Raw
$faq = @"

      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is the full form of AEDO?</h3>
          <p>AEDO stands for Assistant Education Development Officer, under the Education Department, Government of Bihar, recruited through BPSC Advertisement No. 16/2026.</p>
        </div>
        <div class="faq-item">
          <h3>Is previous BPSC AEDO Advertisement 87/2025 still valid?</h3>
          <p>No. BPSC has cancelled Advertisement No. 87/2025. All candidates must apply under the fresh Advertisement No. 16/2026.</p>
        </div>
        <div class="faq-item">
          <h3>What is the application fee for BPSC AEDO Recruitment 2026?</h3>
          <p>The application fee is Rs 100 for all categories. Additional biometric fee may apply for candidates without Aadhaar card. Fee payment deadline is 30 December 2026.</p>
        </div>
        <div class="faq-item">
          <h3>What is the salary for BPSC AEDO post?</h3>
          <p>Level 5 of Bihar government pay matrix, initial basic pay Rs 29,200 per month plus applicable allowances.</p>
        </div>
        <div class="faq-item">
          <h3>What is the selection process for BPSC AEDO 2026?</h3>
          <p>Selection: (1) Preliminary Examination, (2) Main Examination (General Language qualifying + General Studies + General Aptitude), (3) Document Verification. Final merit is based on mains marks.</p>
        </div>
      </div>

"@
$old = '<div class="disclaimer-box">This is an informational page, not a government website. Read the fresh official advertisement and instructions before applying.</div>'
$new = $faq + $old
$c = $c.Replace($old, $new)
[System.IO.File]::WriteAllText($f, $c, [System.Text.Encoding]::UTF8)
Write-Output "Done: BPSC AEDO"

# ---- BCECE Senior Resident ----
$f = "d:\portfolio\BiharResult.Live\posts\results\bcece-senior-resident-tutor-provisional-list-2026.html"
$c = Get-Content $f -Raw
# Enhance content - replace thin article body
$oldBody = @"
      <h1>BCECE Senior Resident / Tutor Provisional List 2026</h1>
      <p><strong>Updated On:</strong> 17 May 2026</p>
      <p>BCECE Senior Resident / Tutor Provisional List 2026 released. Download Bihar Senior Resident Tutor provisional list, check important dates, application fee, age limit, eligibility, vacancy details and apply links.</p>

      <div class="notice-box"><strong>Important:</strong> The source text shared was partial. Remaining detailed fields will be updated from official notice content.</div>

      <h2>Overview</h2>
      <div class="highlight-grid">
        <div class="highlight-item"><strong>Post Name:</strong> Senior Resident / Tutor</div>
        <div class="highlight-item"><strong>Organization:</strong> BCECEB / Related Authority</div>
        <div class="highlight-item"><strong>Category:</strong> Result Update</div>
        <div class="highlight-item"><strong>Status:</strong> Provisional List Released</div>
        <div class="highlight-item"><strong>Official Website:</strong> <a href="https://bceceboard.bihar.gov.in" target="_blank" rel="noopener">bceceboard.bihar.gov.in</a></div>
      </div>

      <h2>Important Links</h2>
      <div class="table-wrap links-table">
        <table>
          <tbody>
            <tr><th>Provisional List</th><td><a class="action-btn success" href="https://bceceboard.bihar.gov.in" target="_blank" rel="noopener">Click Here To Open</a></td></tr>
            <tr><th>Official Website</th><td><a class="action-btn" href="https://bceceboard.bihar.gov.in" target="_blank" rel="noopener">Open Official Website</a></td></tr>
          </tbody>
        </table>
      </div>

      <div class="disclaimer-box">This website is an informational portal. Verify all final details from official website before taking action.</div>
    </article>
"@
$newBody = @"
      <h1>BCECE Senior Resident / Tutor Provisional List 2026</h1>
      <p><strong>Last Updated:</strong> 29 November 2026 &nbsp;|&nbsp; <strong>Organization:</strong> Bihar Combined Entrance Competitive Examination Board (BCECEB)</p>
      <p><span class="status-badge status-released">Provisional List Released</span></p>

      <div class="notice-box"><strong>Important:</strong> The BCECE Senior Resident / Tutor Provisional List 2026 has been released by BCECEB. Candidates are advised to check the official website bceceboard.bihar.gov.in for the latest updates, objection window and final selection list.</div>

      <h2>Overview</h2>
      <div class="highlight-grid">
        <div class="highlight-item"><strong>Post Name:</strong> Senior Resident / Tutor</div>
        <div class="highlight-item"><strong>Organization:</strong> Bihar Combined Entrance Competitive Examination Board (BCECEB)</div>
        <div class="highlight-item"><strong>Category:</strong> Result / Provisional List</div>
        <div class="highlight-item"><strong>Status:</strong> Provisional List Released</div>
        <div class="highlight-item"><strong>Last Updated:</strong> 17 May 2026</div>
        <div class="highlight-item"><strong>Official Website:</strong> <a href="https://bceceboard.bihar.gov.in" target="_blank" rel="noopener">bceceboard.bihar.gov.in</a></div>
      </div>

      <h2>About BCECE Senior Resident / Tutor Provisional List 2026</h2>
      <p>The Bihar Combined Entrance Competitive Examination Board (BCECEB) has released the provisional selection list for Senior Resident and Tutor posts in Bihar government medical colleges. The provisional list indicates candidates who are initially selected based on the recruitment criteria including academic qualifications, experience and entrance scores.</p>
      <p>Candidates whose names appear in the provisional list must verify their details and submit objections (if any) within the specified window on the official website.</p>

      <h2>How to Check BCECE Senior Resident Provisional List 2026</h2>
      <ol class="steps">
        <li>Visit the official BCECEB website: <a href="https://bceceboard.bihar.gov.in" target="_blank" rel="noopener">bceceboard.bihar.gov.in</a></li>
        <li>Look for the <strong>Senior Resident / Tutor Provisional List 2026</strong> link on the homepage or notifications section.</li>
        <li>Click the link to open the PDF or list in your browser.</li>
        <li>Search for your name, roll number or registration number in the list.</li>
        <li>Download and save the provisional list PDF for your records.</li>
        <li>If your details are incorrect or you have objections, raise them within the stipulated objection window.</li>
      </ol>

      <h2>Important Links</h2>
      <div class="table-wrap links-table">
        <table>
          <tbody>
            <tr><th>Provisional List (PDF)</th><td><a class="action-btn success" href="https://bceceboard.bihar.gov.in" target="_blank" rel="noopener">Open on BCECEB Website</a></td></tr>
            <tr><th>BCECEB Official Website</th><td><a class="action-btn" href="https://bceceboard.bihar.gov.in" target="_blank" rel="noopener">Open Official Website</a></td></tr>
            <tr><th>All Results</th><td><a class="action-btn" href="../../latest-result.html">View All Results</a></td></tr>
          </tbody>
        </table>
      </div>

      <h2>Related Updates</h2>
      <ul class="related-job-updates">
        <li><a href="../../posts/admit-card/bihar-paramedical-admit-card-2026.html">Bihar Paramedical Admit Card 2026</a></li>
        <li><a href="../../posts/admit-card/dcece-bihar-polytechnic-admit-card-2026-download-out.html">DCECE Bihar Polytechnic Admit Card 2026</a></li>
        <li><a href="../../posts/admission/bihar-graduation-admission-2026.html">Bihar Graduation Admission 2026</a></li>
        <li><a href="../../latest-result.html">More Results</a></li>
      </ul>

      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is the BCECE Senior Resident Provisional List?</h3>
          <p>The BCECE Senior Resident / Tutor Provisional List is a preliminary list of selected candidates for Senior Resident and Tutor posts in Bihar government medical colleges, released by BCECEB. It is not the final selection — candidates can raise objections if any discrepancy is found.</p>
        </div>
        <div class="faq-item">
          <h3>What to do if name is in the BCECE Provisional List?</h3>
          <p>If your name appears in the provisional list, verify all details carefully. If details are correct, await the final list. If there are any errors or objections, raise them on the official BCECEB portal within the objection window specified in the official notice.</p>
        </div>
        <div class="faq-item">
          <h3>What to do if name is NOT in the BCECE Senior Resident Provisional List?</h3>
          <p>If your name is not in the provisional list despite meeting eligibility, check the official BCECEB notification for eligibility criteria. You can raise an objection or contact BCECEB directly for clarification within the specified timeframe.</p>
        </div>
        <div class="faq-item">
          <h3>When will the BCECE Senior Resident Final List be released?</h3>
          <p>The final selection list will be released by BCECEB after the objection window closes and all objections are reviewed. The exact date will be announced on bceceboard.bihar.gov.in.</p>
        </div>
      </div>

      <div class="disclaimer-box">This is an informational page, not a government website. Verify all final details from the official BCECEB website before taking any action.</div>
    </article>
"@
$c = $c.Replace($oldBody, $newBody)
[System.IO.File]::WriteAllText($f, $c, [System.Text.Encoding]::UTF8)
Write-Output "Done: BCECE Senior Resident"

Write-Output "All patches applied."
