# Add FAQs to remaining posts without FAQ sections

function Add-FAQ {
    param($FilePath, $DisclaimerText, $FaqHtml)
    $c = Get-Content $FilePath -Raw
    $old = "<div class=`"disclaimer-box`">$DisclaimerText</div>"
    if ($c.Contains($old)) {
        $new = $FaqHtml + "`n      " + $old
        $c = $c.Replace($old, $new)
        [System.IO.File]::WriteAllText($FilePath, $c, [System.Text.Encoding]::UTF8)
        Write-Output "Done: $FilePath"
    } else {
        Write-Output "SKIP (not found): $FilePath"
    }
}

# DCECE Bihar Polytechnic Admit Card
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\admit-card\dcece-bihar-polytechnic-admit-card-2026-download-out.html" `
    "This is an informational page, not a government website. Always verify admit card availability, exam dates and instructions from bceceboard.bihar.gov.in before attending the examination." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is DCECE Bihar Polytechnic?</h3>
          <p>DCECE (Diploma Certificate Entrance Competitive Examination) for Polytechnic is conducted by BCECEB (Bihar Combined Entrance Competitive Examination Board) for admission to diploma-level polytechnic courses in Bihar. The admit card is mandatory for appearing in the examination.</p>
        </div>
        <div class="faq-item">
          <h3>How to download DCECE Bihar Polytechnic Admit Card 2026?</h3>
          <p>Visit bceceboard.bihar.gov.in and click the DCECE Polytechnic Admit Card link. Enter your registration ID and date of birth, then download and print the admit card.</p>
        </div>
        <div class="faq-item">
          <h3>What documents to carry for DCECE Bihar Polytechnic exam?</h3>
          <p>Carry: Printed DCECE admit card, valid photo ID (Aadhaar/Voter ID), 2 passport-size photographs, and a ballpoint pen. No electronic devices allowed.</p>
        </div>
        <div class="faq-item">
          <h3>What is the eligibility for DCECE Bihar Polytechnic 2026?</h3>
          <p>Candidates must have passed 10th standard (Matriculation) with Mathematics and Science from a recognized board to be eligible for Bihar Polytechnic entrance examination.</p>
        </div>
      </div>
"@

# Bihar ECR Teacher Recruitment
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bihar-ecr-teacher-recruitment-2026.html" `
    "This is an informational page, not a government website. Verify the current interview schedule and required documents with East Central Railway before travelling." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>Who conducts ECR Inter College Teacher Walk-in Interviews?</h3>
          <p>East Central Railway (ECR), Pt. Deen Dayal Upadhyaya Division organizes contractual teacher walk-in interviews for ECR Inter College (CBSE), DDU, Chandauli, Uttar Pradesh.</p>
        </div>
        <div class="faq-item">
          <h3>What is the difference between PGT and TGT in ECR Teacher Recruitment?</h3>
          <p>PGT (Post Graduate Teacher) requires a postgraduate degree in the relevant subject and B.Ed. TGT (Trained Graduate Teacher) requires a graduate degree in the relevant subject, B.Ed. and CTET qualification.</p>
        </div>
        <div class="faq-item">
          <h3>Is this ECR Teacher engagement permanent?</h3>
          <p>No. This is a contractual engagement for the academic session 2026-27. It is not a permanent railway service position. Candidates must verify contractual terms from the official ECR notification.</p>
        </div>
        <div class="faq-item">
          <h3>How to register for ECR Inter College Teacher Walk-in Interview?</h3>
          <p>Candidates must fill the registration form at the Google Form link provided in the official ECR notice before attending the walk-in interview at ECR Inter College, DDU, Chandauli on the respective subject's interview date.</p>
        </div>
      </div>
"@

# Bihar Vidhan Sabha Recruitment
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bihar-vidhan-sabha-recruitment-2026.html" `
    "This is an informational page, not a government website. Read the official Bihar Vidhan Sabha notification before applying." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>Who can apply for Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Eligible candidates as per the Bihar Vidhan Sabha official notification. Eligibility criteria including educational qualification, age and domicile requirements are specified in the official recruitment advertisement.</p>
        </div>
        <div class="faq-item">
          <h3>What posts are available in Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Bihar Vidhan Sabha Recruitment 2026 includes JSA (Junior Secretariat Assistant) and Office Attendant posts. Refer to the official recruitment notification for complete post details and category-wise vacancy breakup.</p>
        </div>
        <div class="faq-item">
          <h3>How to apply for Bihar Vidhan Sabha Recruitment 2026?</h3>
          <p>Applications are to be submitted as per the mode (online/offline) specified in the official Bihar Vidhan Sabha recruitment notification. Visit the official Bihar Vidhan Sabha website for the application form and instructions.</p>
        </div>
        <div class="faq-item">
          <h3>What is the selection process for Bihar Vidhan Sabha posts?</h3>
          <p>Selection process typically involves: Written Examination, Skill Test (where applicable), and Document Verification. Exact selection criteria are specified in the official recruitment notification.</p>
        </div>
      </div>
"@

# BPBCC LDC Recruitment
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpbcc-lower-division-clerk-recruitment-2026.html" `
    "This is an informational page, not a government website. Read the official BPBCC notification before applying." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is BPBCC and what does LDC mean?</h3>
          <p>BPBCC stands for Bihar Pashudhan and Chara Vikas Corporation (Bihar Livestock and Fodder Development Corporation). LDC stands for Lower Division Clerk, which is a clerical/administrative post.</p>
        </div>
        <div class="faq-item">
          <h3>What is the salary for BPBCC LDC post?</h3>
          <p>The BPBCC LDC post carries a salary of approximately Rs 28,000 per month as per the official recruitment notification. Refer to the official BPBCC notice for exact pay scale and allowances.</p>
        </div>
        <div class="faq-item">
          <h3>What is the minimum qualification for BPBCC LDC 2026?</h3>
          <p>Candidates must have passed 12th standard (Intermediate) from a recognized board. Computer typing proficiency may also be required. Check the official BPBCC notification for complete eligibility criteria.</p>
        </div>
        <div class="faq-item">
          <h3>How many posts are available in BPBCC LDC Recruitment 2026?</h3>
          <p>BPBCC LDC Recruitment 2026 offers 12 posts. Category-wise vacancy details are available in the official recruitment notification.</p>
        </div>
      </div>
"@

# BPSC Agriculture Department
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpsc-agriculture-department-recruitment-2026.html" `
    "This is an informational page, not a government website. Read the official BPSC notification before applying." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>How many posts are available in BPSC Agriculture Department Recruitment 2026?</h3>
          <p>BPSC Agriculture Department Recruitment 2026 offers 147 posts in the Agriculture Department, Government of Bihar. Category-wise vacancy details are available in the official BPSC notification.</p>
        </div>
        <div class="faq-item">
          <h3>What is the minimum qualification for BPSC Agriculture Recruitment?</h3>
          <p>Candidates must have a relevant degree in Agriculture or related sciences from a recognized university. Specific qualification requirements vary by post. Refer to the official BPSC advertisement for complete eligibility criteria.</p>
        </div>
        <div class="faq-item">
          <h3>How to apply for BPSC Agriculture Department Recruitment 2026?</h3>
          <p>Apply online through the BPSC official portal at bpsc.bihar.gov.in or bpsconline.bihar.gov.in within the application window specified in the official advertisement.</p>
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
          <p>BPSC TRE 4.0 refers to the fourth phase of the Bihar Public Service Commission Teacher Recruitment Exercise for school teachers in Bihar. It aims to fill government teacher vacancies across primary, middle and secondary schools.</p>
        </div>
        <div class="faq-item">
          <h3>How many posts are expected in BPSC TRE 4.0?</h3>
          <p>The tentative vacancy count for BPSC TRE 4.0 is approximately 46,595 posts. However, this figure is indicative and may change in the official notification. Verify the exact count from the official BPSC TRE 4.0 advertisement when released.</p>
        </div>
        <div class="faq-item">
          <h3>What is the eligibility for BPSC TRE 4.0?</h3>
          <p>Eligibility requirements vary by level (Primary, Middle, Secondary). General requirements include relevant academic qualifications and BTET/CTET qualification. Exact criteria will be specified in the official BPSC TRE 4.0 notification.</p>
        </div>
        <div class="faq-item">
          <h3>When will BPSC TRE 4.0 notification be released?</h3>
          <p>The official BPSC TRE 4.0 notification has not been released as of the current update. The exact release date will be announced by BPSC on bpsc.bihar.gov.in. Keep checking the official portal for updates.</p>
        </div>
      </div>
"@

# BPSSC ASI Technical
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpssc-bihar-asi-technical-vacancy-2026-online-form-22-posts.html" `
    "This website is not an official government website. Verify all important details from official sources before taking action." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is BPSSC ASI Technical post?</h3>
          <p>ASI Technical (Assistant Sub-Inspector Technical) is a police technical post in Bihar Police. The recruitment is conducted by Bihar Police Subordinate Services Commission (BPSSC).</p>
        </div>
        <div class="faq-item">
          <h3>How many posts are available in BPSSC ASI Technical Vacancy 2026?</h3>
          <p>BPSSC Bihar ASI Technical Vacancy 2026 has 22 posts. Category-wise vacancy breakup is available in the official BPSSC recruitment notification.</p>
        </div>
        <div class="faq-item">
          <h3>What is the selection process for BPSSC ASI Technical post?</h3>
          <p>Selection process for BPSSC ASI Technical includes: Written Examination (Prelims and/or Mains), Physical Test, and Document Verification. Exact selection steps are specified in the official BPSSC notification.</p>
        </div>
        <div class="faq-item">
          <h3>How to apply for BPSSC ASI Technical 2026?</h3>
          <p>Apply online through the official BPSSC website at bpssc.bih.nic.in within the specified application period. Carry all required documents and photo for form filling.</p>
        </div>
      </div>
"@

# BPSSC Havildar Instructor
Add-FAQ `
    "d:\portfolio\BiharResult.Live\posts\jobs\bpssc-bihar-havildar-instructor-vacancy-2026-online-form.html" `
    "This is an informational page, not a government website. Read the official BPSSC notification carefully before applying." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is the BPSSC Havildar Instructor post?</h3>
          <p>Havildar Instructor is a training/instruction role in the Bihar Police. The post involves training police personnel. Recruitment is conducted by Bihar Police Subordinate Services Commission (BPSSC).</p>
        </div>
        <div class="faq-item">
          <h3>What qualifications are needed for BPSSC Havildar Instructor?</h3>
          <p>Educational qualifications including 10th or 12th standard, plus relevant physical fitness standards as per Bihar Police norms. Refer to the official BPSSC Havildar Instructor notification for complete eligibility criteria.</p>
        </div>
        <div class="faq-item">
          <h3>What is the salary for BPSSC Havildar Instructor post?</h3>
          <p>The salary is as per Bihar government pay matrix for Havildar Instructor grade. Exact pay scale and allowances are specified in the official BPSSC recruitment notification.</p>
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
    "This is an informational page, not a government website. Read the official CURAJ notification before applying." `
    @"
      <h2>Frequently Asked Questions</h2>
      <div class="faq-section">
        <div class="faq-item">
          <h3>What is CURAJ and what does LDC mean?</h3>
          <p>CURAJ stands for Central University of Rajasthan, located in Ajmer, Rajasthan. LDC stands for Lower Division Clerk, which is an administrative/clerical post in central universities.</p>
        </div>
        <div class="faq-item">
          <h3>How many posts are available in CURAJ LDC Recruitment 2026?</h3>
          <p>CURAJ LDC Recruitment 2026 has 2 posts. Despite the small number of vacancies, candidates must meet all eligibility criteria specified in the official CURAJ notification.</p>
        </div>
        <div class="faq-item">
          <h3>What is the application deadline for CURAJ LDC 2026?</h3>
          <p>The last date to apply for CURAJ LDC Recruitment 2026 is 20 December 2026. Apply through the official CURAJ portal well before the deadline.</p>
        </div>
        <div class="faq-item">
          <h3>What is the minimum qualification for CURAJ LDC post?</h3>
          <p>Candidates must have passed 12th standard (Intermediate) from a recognized board with proficiency in computer typing. Refer to the official CURAJ LDC notification for complete eligibility requirements.</p>
        </div>
      </div>
"@

Write-Output "All FAQs added successfully."
