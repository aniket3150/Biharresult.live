function Add-FAQ {
    param($FilePath, $DisclaimerText, $FaqHtml)
    $c = Get-Content $FilePath -Raw
    $old = "<div class=`"disclaimer-box`">$DisclaimerText</div>"
    if ($c.Contains($old)) {
        $new = $FaqHtml + "`n      " + $old
        $c = $c.Replace($old, $new)
        [System.IO.File]::WriteAllText($FilePath, $c, [System.Text.Encoding]::UTF8)
        Write-Output "Done: $(Split-Path $FilePath -Leaf)"
    } else {
        Write-Output "SKIP (not found): $(Split-Path $FilePath -Leaf)"
    }
}

# DCECE Bihar Polytechnic
$f = "d:\portfolio\BiharResult.Live\posts\admit-card\dcece-bihar-polytechnic-admit-card-2026-download-out.html"
$c = Get-Content $f -Raw
if ($c -match 'disclaimer-box">(.*?)</div>') { Write-Output "DCECE Disclaimer: $($matches[1])" }

# Bihar Vidhan Sabha
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bihar-vidhan-sabha-recruitment-2026.html" `
    "This is an informational page, not a government website. Verify eligibility, fees, and instructions in the official recruitment notice." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>Who can apply for Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Candidates meeting the educational qualification, age limit and domicile requirements specified in the official Bihar Vidhan Sabha recruitment notice. Check the official notification for complete eligibility details.</p>
        </div>
        <div class="faq-item">
          <h3>What posts are available in Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Bihar Vidhan Sabha Recruitment 2026 includes JSA (Junior Secretariat Assistant) and Office Attendant posts. The official advertisement contains the complete post list and category-wise vacancy breakup.</p>
        </div>
        <div class="faq-item">
          <h3>What is the application mode for Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Application mode (online/offline) is as specified in the official Bihar Vidhan Sabha recruitment notification. Visit the official Bihar Vidhan Sabha website for the application form and submission instructions.</p>
        </div>
        <div class="faq-item">
          <h3>What is the selection process for Bihar Vidhan Sabha posts?</h3>
          <p>Selection typically includes Written Examination, Skill Test (where applicable) and Document Verification. Exact selection criteria are as per the official recruitment notice.</p>
        </div>
      </div>
"@

# BPBCC LDC
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpbcc-lower-division-clerk-recruitment-2026.html" `
    "This is an informational page, not a government website. Confirm requirements, the form, and submission address from the official BPBCC notice." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is BPBCC and what does LDC mean?</h3>
          <p>BPBCC stands for Bihar Pashudhan and Chara Vikas Corporation (Bihar Livestock and Fodder Development Corporation). LDC stands for Lower Division Clerk, which is a clerical/administrative post.</p>
        </div>
        <div class="faq-item">
          <h3>What is the salary for BPBCC LDC post?</h3>
          <p>The BPBCC LDC post carries approximately Rs 28,000 per month as per the official recruitment notification. Refer to the official BPBCC notice for exact pay scale and allowances.</p>
        </div>
        <div class="faq-item">
          <h3>How many posts are available in BPBCC LDC Recruitment 2026?</h3>
          <p>BPBCC LDC Recruitment 2026 offers 12 posts. Category-wise vacancy details are available in the official recruitment notification.</p>
        </div>
        <div class="faq-item">
          <h3>What is the application mode for BPBCC LDC 2026?</h3>
          <p>Application mode (online/offline), submission address, and application fee details are specified in the official BPBCC notice. Read the full advertisement before applying.</p>
        </div>
      </div>
"@

# BPSC Agriculture
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpsc-agriculture-department-recruitment-2026.html" `
    "BiharResult.Live is an informational website and is not a government website. Confirm eligibility, dates, fees, and application instructions in the official BPSC notification." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>How many posts are available in BPSC Agriculture Department Recruitment 2026?</h3>
          <p>BPSC Agriculture Department Recruitment 2026 offers 147 posts in the Agriculture Department, Government of Bihar. Category-wise vacancy details are in the official BPSC notification.</p>
        </div>
        <div class="faq-item">
          <h3>What is the minimum qualification for BPSC Agriculture Recruitment?</h3>
          <p>Candidates need a relevant agriculture or science degree from a recognized university. Specific qualifications vary by post. Refer to the official BPSC advertisement for complete eligibility criteria.</p>
        </div>
        <div class="faq-item">
          <h3>How to apply for BPSC Agriculture Department Recruitment 2026?</h3>
          <p>Apply online through BPSC official portal at bpsc.bihar.gov.in or bpsconline.bihar.gov.in within the application window specified in the official advertisement.</p>
        </div>
        <div class="faq-item">
          <h3>What is the selection process for BPSC Agriculture Recruitment?</h3>
          <p>Selection typically involves Preliminary Examination, Main Examination and Document Verification. Exact selection process is specified in the official BPSC recruitment notification.</p>
        </div>
      </div>
"@

# BPSC TRE 4.0
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpsc-tre-4-vacancy-2026.html" `
    "This is an informational page, not a government website. The TRE 4.0 notification has not been officially issued as of this update. Verify from BPSC before applying." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is BPSC TRE 4.0?</h3>
          <p>BPSC TRE 4.0 refers to the fourth phase of the Bihar Public Service Commission Teacher Recruitment Exercise for school teachers in Bihar, covering primary, middle and secondary levels.</p>
        </div>
        <div class="faq-item">
          <h3>How many posts are expected in BPSC TRE 4.0?</h3>
          <p>The tentative vacancy count is approximately 46,595 posts. This is indicative — the exact count will be in the official BPSC TRE 4.0 notification when released.</p>
        </div>
        <div class="faq-item">
          <h3>What is the eligibility for BPSC TRE 4.0?</h3>
          <p>Eligibility varies by level (Primary, Middle, Secondary). Requirements include relevant academic qualifications and BTET/CTET qualification. Exact criteria will be in the official TRE 4.0 notification.</p>
        </div>
        <div class="faq-item">
          <h3>When will BPSC TRE 4.0 notification be released?</h3>
          <p>As of the current update, the official BPSC TRE 4.0 notification has not been released. The release date will be announced on bpsc.bihar.gov.in. Check the official portal regularly.</p>
        </div>
      </div>
"@

# BPSSC Havildar Instructor
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpssc-bihar-havildar-instructor-vacancy-2026-online-form.html" `
    "This website is not an official government website. Verify all important details from official sources before taking action." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is the BPSSC Havildar Instructor post?</h3>
          <p>Havildar Instructor is a training/instruction role in the Bihar Police. The post involves training police personnel. Recruitment is conducted by Bihar Police Subordinate Services Commission (BPSSC).</p>
        </div>
        <div class="faq-item">
          <h3>What qualifications are needed for BPSSC Havildar Instructor?</h3>
          <p>Educational qualifications and physical fitness standards are as per Bihar Police norms. Refer to the official BPSSC Havildar Instructor notification for complete eligibility criteria.</p>
        </div>
        <div class="faq-item">
          <h3>What is the salary for BPSSC Havildar Instructor post?</h3>
          <p>Salary is as per Bihar government pay matrix for the Havildar Instructor grade. Exact pay scale and allowances are specified in the official BPSSC recruitment notification.</p>
        </div>
        <div class="faq-item">
          <h3>What is the selection process for BPSSC Havildar Instructor?</h3>
          <p>Selection typically includes: Written Examination, Physical Efficiency Test (PET), Physical Measurement Test (PMT), Medical Examination, and Document Verification.</p>
        </div>
      </div>
"@

# CURAJ LDC
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\curaj-ldc-recruitment-2026.html" `
    "This is an informational page, not a government website. Review the current university notice and addendum for final instructions." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is CURAJ and what does LDC mean?</h3>
          <p>CURAJ stands for Central University of Rajasthan, located in Ajmer. LDC stands for Lower Division Clerk — an administrative/clerical post in central universities under the Ministry of Education.</p>
        </div>
        <div class="faq-item">
          <h3>How many posts are available in CURAJ LDC Recruitment 2026?</h3>
          <p>CURAJ LDC Recruitment 2026 has 2 posts. Despite the small number, candidates must fully meet all eligibility criteria specified in the official CURAJ notification.</p>
        </div>
        <div class="faq-item">
          <h3>What is the application deadline for CURAJ LDC 2026?</h3>
          <p>The last date to apply for CURAJ LDC Recruitment 2026 is 20 December 2026. Apply through the official CURAJ portal well before the deadline to avoid last-minute issues.</p>
        </div>
        <div class="faq-item">
          <h3>What is the minimum qualification for CURAJ LDC post?</h3>
          <p>Candidates must have passed 12th standard from a recognized board with proficiency in computer typing. Refer to the official CURAJ LDC notification for complete requirements.</p>
        </div>
      </div>
"@

Write-Output "All remaining FAQs processed."
