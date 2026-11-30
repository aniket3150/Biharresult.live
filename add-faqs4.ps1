function Add-FAQ {
    param($FilePath, $DisclaimerText, $FaqHtml)
    $c = Get-Content $FilePath -Raw
    if ($c.Contains($DisclaimerText)) {
        $new = $FaqHtml + "`n      " + $DisclaimerText
        $c = $c.Replace($DisclaimerText, $new)
        [System.IO.File]::WriteAllText($FilePath, $c, [System.Text.Encoding]::UTF8)
        Write-Output "Done: $(Split-Path $FilePath -Leaf)"
    } else {
        Write-Output "SKIP: $(Split-Path $FilePath -Leaf)"
    }
}

# Bihar Vidhan Sabha
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bihar-vidhan-sabha-recruitment-2026.html" `
    "This is an informational page, not a government website. Verify eligibility, fees, and instructions in the official recruitment notices." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>Who can apply for Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Candidates meeting the educational qualification, age limit and domicile requirements specified in the official Bihar Vidhan Sabha recruitment notice. Check the official notification for complete eligibility details.</p>
        </div>
        <div class="faq-item">
          <h3>What posts are available in Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Bihar Vidhan Sabha Recruitment 2026 includes JSA (Junior Secretariat Assistant) and Office Attendant posts totaling 20 vacancies. The official advertisement contains the complete post list and category-wise vacancy breakup.</p>
        </div>
        <div class="faq-item">
          <h3>How to apply for Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Application mode (online/offline) is as specified in the official Bihar Vidhan Sabha recruitment notice. Visit the official Bihar Vidhan Sabha website for the application form and submission instructions.</p>
        </div>
        <div class="faq-item">
          <h3>What is the selection process for Bihar Vidhan Sabha posts?</h3>
          <p>Selection typically includes Written Examination, Skill Test (where applicable) and Document Verification. Exact selection criteria are as per the official recruitment notices.</p>
        </div>
      </div>
"@

# BPSC TRE 4.0
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpsc-tre-4-vacancy-2026.html" `
    '<div class="disclaimer-box" style="margin-top:16px;">This website is not an official government website. Verify all details from official sources before action.</div>' `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is BPSC TRE 4.0?</h3>
          <p>BPSC TRE 4.0 refers to the fourth phase of the Bihar Public Service Commission Teacher Recruitment Exercise for school teachers in Bihar, covering primary, middle and secondary school levels.</p>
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
          <p>As of the current update, the official BPSC TRE 4.0 notification has not been released. The release date will be announced on bpsc.bihar.gov.in. Check the official portal regularly for updates.</p>
        </div>
      </div>

"@

# BPSSC Havildar Instructor
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpssc-bihar-havildar-instructor-vacancy-2026-online-form.html" `
    "BiharResult.Live is an informational website and is not a government website. Confirm the latest result and PET instructions on the official BPSSC site." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is the BPSSC Havildar Instructor post?</h3>
          <p>Havildar Instructor is a training/instruction role in the Bihar Police. Recruitment is conducted by Bihar Police Subordinate Services Commission (BPSSC).</p>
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
          <p>Selection typically includes: Written Examination, Physical Efficiency Test (PET), Physical Measurement Test (PMT), Medical Examination, and Document Verification. Check the official BPSSC site for PET date and instructions.</p>
        </div>
      </div>
"@

# DCECE Polytechnic Admit Card
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\admit-card\dcece-bihar-polytechnic-admit-card-2026-download-out.html" `
    "This website is an informational portal. Always verify final information from the official website." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is DCECE Bihar Polytechnic?</h3>
          <p>DCECE (Diploma Certificate Entrance Competitive Examination) for Polytechnic is conducted by BCECEB for admission to diploma-level polytechnic courses in Bihar. The admit card is mandatory for the examination.</p>
        </div>
        <div class="faq-item">
          <h3>How to download DCECE Bihar Polytechnic Admit Card 2026?</h3>
          <p>Visit bceceboard.bihar.gov.in and click the DCECE Polytechnic Admit Card link. Enter your registration ID and date of birth, then download and print the admit card.</p>
        </div>
        <div class="faq-item">
          <h3>What documents to carry for DCECE Bihar Polytechnic exam?</h3>
          <p>Carry: Printed DCECE admit card, valid photo ID (Aadhaar/Voter ID), 2 passport-size photographs, and a ballpoint pen. No electronic devices allowed in the examination hall.</p>
        </div>
        <div class="faq-item">
          <h3>What is the eligibility for DCECE Bihar Polytechnic 2026?</h3>
          <p>Candidates must have passed 10th standard (Matriculation) with Mathematics and Science from a recognized board to be eligible for Bihar Polytechnic entrance examination.</p>
        </div>
      </div>
"@

Write-Output "All remaining FAQs done."
