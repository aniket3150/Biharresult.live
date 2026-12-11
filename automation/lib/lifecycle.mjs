/**
 * Examination Lifecycle State Machine, Coming Soon Credibility Classifier,
 * and 20-Category Pan-India + Bihar Classification Engine.
 */

export const LIFECYCLE_STAGES = {
  COMING_SOON: {
    key: "COMING_SOON",
    order: 10,
    label: "Coming Soon",
    defaultStatus: "Coming Soon — Official Notification Awaited",
    defaultBadge: "COMING SOON",
    isExpected: true
  },
  NOTIFICATION_RELEASED: {
    key: "NOTIFICATION_RELEASED",
    order: 20,
    label: "Notification Released",
    defaultStatus: "Notification Released",
    defaultBadge: "Notification Released",
    isExpected: false
  },
  APPLICATION_STARTED: {
    key: "APPLICATION_STARTED",
    order: 30,
    label: "Application Started",
    defaultStatus: "Applications Open",
    defaultBadge: "Apply Online",
    isExpected: false
  },
  APPLICATION_CLOSED: {
    key: "APPLICATION_CLOSED",
    order: 40,
    label: "Application Closed",
    defaultStatus: "Application Closed",
    defaultBadge: "Application Closed",
    isExpected: false
  },
  EXAM_DATE_ANNOUNCED: {
    key: "EXAM_DATE_ANNOUNCED",
    order: 45,
    label: "Exam Date Announced",
    defaultStatus: "Exam Date Released",
    defaultBadge: "Exam Date Out",
    isExpected: false
  },
  EXAM_CITY_INTIMATION: {
    key: "EXAM_CITY_INTIMATION",
    order: 50,
    label: "Exam City Intimation",
    defaultStatus: "Exam City Slip Released",
    defaultBadge: "Exam City Slip",
    isExpected: false
  },
  ADMIT_CARD_RELEASED: {
    key: "ADMIT_CARD_RELEASED",
    order: 55,
    label: "Admit Card Released",
    defaultStatus: "Admit Card Released",
    defaultBadge: "Admit Card Out",
    isExpected: false
  },
  EXAM_CONDUCTED: {
    key: "EXAM_CONDUCTED",
    order: 60,
    label: "Exam Conducted",
    defaultStatus: "Exam Conducted",
    defaultBadge: "Exam Conducted",
    isExpected: false
  },
  ANSWER_KEY_RELEASED: {
    key: "ANSWER_KEY_RELEASED",
    order: 70,
    label: "Answer Key Released",
    defaultStatus: "Answer Key Released",
    defaultBadge: "Answer Key Out",
    isExpected: false
  },
  RESULT_DECLARED: {
    key: "RESULT_DECLARED",
    order: 80,
    label: "Result Declared",
    defaultStatus: "Result Declared",
    defaultBadge: "Result Out",
    isExpected: false
  },
  CUTOFF_MARKS: {
    key: "CUTOFF_MARKS",
    order: 82,
    label: "Cut-off Marks Released",
    defaultStatus: "Cut-off Released",
    defaultBadge: "Cut-off Marks",
    isExpected: false
  },
  COUNSELLING: {
    key: "COUNSELLING",
    order: 84,
    label: "Counselling Update",
    defaultStatus: "Counselling Active",
    defaultBadge: "Counselling Update",
    isExpected: false
  },
  DOCUMENT_VERIFICATION: {
    key: "DOCUMENT_VERIFICATION",
    order: 86,
    label: "Document Verification",
    defaultStatus: "DV Schedule Released",
    defaultBadge: "DV Schedule",
    isExpected: false
  },
  INTERVIEW_UPDATE: {
    key: "INTERVIEW_UPDATE",
    order: 88,
    label: "Interview Update",
    defaultStatus: "Interview Schedule Released",
    defaultBadge: "Interview Update",
    isExpected: false
  },
  FINAL_MERIT_LIST: {
    key: "FINAL_MERIT_LIST",
    order: 90,
    label: "Final Merit List",
    defaultStatus: "Final Merit List Released",
    defaultBadge: "Final Merit List",
    isExpected: false
  }
};

const COMING_SOON_PATTERNS = [
  /\bcoming\s+soon\b/i,
  /\bexpected\s+(?:soon|notification|vacancy|recruitment|exam|shortly)\b/i,
  /\bofficial\s+notification\s+awaited\b/i,
  /\bnotification\s+(?:awaited|shortly|soon|expected)\b/i,
  /\bupcoming\s+(?:vacancy|vacancies|recruitment|notification|exam|bharti)\b/i,
  /\bshort\s+notice\b/i,
  /\btentative\s+(?:calendar|schedule|vacancy|notification)\b/i,
  /\bto\s+be\s+(?:released|announced|notified)\s+soon\b/i,
  /\bapplication\s+starting\s+soon\b/i,
  /\bapply\s+from\s+\d{1,2}\s+[a-z]+\b/i
];

const RUMOUR_PATTERNS = [
  /\brumou?r\b/i,
  /\bviral\s+(?:notice|pdf|news|message)\b/i,
  /\bunconfirmed\b/i,
  /\bwhatsapp\s+forward\b/i,
  /\bsocial\s+media\s+claim\b/i,
  /\bspeculation\b/i,
  /\bfake\s+notice\b/i,
  /\bhearsay\b/i
];

const CORRECTION_PATTERNS = [
  /\bcorrigendum\b/i,
  /\baddendum\b/i,
  /\brevised\s+(?:notice|notification|vacancy|schedule|result|answer\s+key|date)\b/i,
  /\bcorrection\s+(?:notice|window|update)\b/i,
  /\bdate\s+extended\b/i,
  /\blast\s+date\s+extended\b/i,
  /\bmodified\s+schedule\b/i,
  /\bupdated\s+notification\b/i
];

export function isCorrectionNotice(text) {
  return CORRECTION_PATTERNS.some((re) => re.test(String(text || "")));
}

export function hasComingSoonSignal(text) {
  return COMING_SOON_PATTERNS.some((re) => re.test(String(text || "")));
}

export function hasRumourSignal(text) {
  return RUMOUR_PATTERNS.some((re) => re.test(String(text || "")));
}

/**
 * Infer the current examination lifecycle stage from candidate title, excerpt,
 * and structured facts. Never infers RESULT_DECLARED from speculative wording.
 */
export function inferLifecycleStage(candidate, facts = null) {
  const title = String(candidate?.title || "");
  const excerpt = String(candidate?.excerpt || "");
  const text = `${title} ${excerpt}`;
  const lower = text.toLowerCase();
  const titleLower = title.toLowerCase();

  // Check explicit Coming Soon first (unless official links already prove release)
  const hasExplicitApplyOrPdf = Boolean(
    facts?.officialLinks?.applyUrl ||
      facts?.officialLinks?.admitCardUrl ||
      facts?.officialLinks?.resultUrl ||
      facts?.officialLinks?.answerKeyUrl
  );
  if (candidate?.isComingSoon || (hasComingSoonSignal(text) && !hasExplicitApplyOrPdf)) {
    return "COMING_SOON";
  }

  if (/\bfinal\s+(?:merit\s+list|results?|selection\s+list)\b/i.test(titleLower)) {
    return "FINAL_MERIT_LIST";
  }
  if (/\b(?:interview\s+(?:schedule|call\s+letter|date|results?|update)|viva\s+voce)\b/i.test(titleLower)) {
    return "INTERVIEW_UPDATE";
  }
  if (/\b(?:document\s+verification|dv\s+(?:schedule|admit\s+card|list|notice))\b/i.test(titleLower)) {
    return "DOCUMENT_VERIFICATION";
  }
  if (/\b(?:counselling|seat\s+allotment|choice\s+filling|mop[- ]up)\b/i.test(titleLower)) {
    return "COUNSELLING";
  }
  if (/\bcut[- ]?off(?:\s+marks)?\b/i.test(titleLower)) {
    return "CUTOFF_MARKS";
  }
  if (/\b(?:results?|merit\s+list|score\s*card|shortlist)\b/i.test(titleLower) && !/\bcoming\s+soon|expected\b/i.test(titleLower)) {
    return "RESULT_DECLARED";
  }
  if (/\b(?:answer\s+key|response\s+sheet|objection\s+window)\b/i.test(titleLower)) {
    return "ANSWER_KEY_RELEASED";
  }
  if (/\b(?:admit\s+card|hall\s+ticket|call\s+letter)\b/i.test(titleLower)) {
    return "ADMIT_CARD_RELEASED";
  }
  if (/\b(?:exam\s+city|city\s+intimation|application\s+status)\b/i.test(titleLower)) {
    return "EXAM_CITY_INTIMATION";
  }
  if (/\b(?:exam\s+date|exam\s+schedule|date\s+sheet|time\s+table|calendar)\b/i.test(titleLower)) {
    return "EXAM_DATE_ANNOUNCED";
  }
  if (/\b(?:application\s+closed|last\s+date\s+over|registration\s+closed)\b/i.test(lower)) {
    return "APPLICATION_CLOSED";
  }
  if (/\b(?:online\s+form|apply\s+online|registration\s+started|applications?\s+open)\b/i.test(titleLower) || facts?.officialLinks?.applyUrl) {
    return "APPLICATION_STARTED";
  }
  return "NOTIFICATION_RELEASED";
}

/**
 * Evaluate whether a Coming Soon candidate has sufficient credible evidence to
 * publish with an explicit COMING SOON status (Section 4 & 16).
 */
export function evaluateComingSoonCredibility(candidate, verification) {
  const combined = `${candidate?.title || ""} ${candidate?.excerpt || ""}`;
  if (hasRumourSignal(combined)) {
    return {
      eligible: false,
      statusLabel: null,
      reason: "Rejected: speculative or rumour language detected (never publish rumours as Coming Soon)"
    };
  }

  // Never allow Coming Soon to claim a confirmed result without official proof
  if (/\bresult\s+(?:declared|out|released)\b/i.test(combined) && !verification?.verified) {
    return {
      eligible: false,
      statusLabel: null,
      reason: "Rejected: unverified result claim cannot be published even as Coming Soon"
    };
  }

  const sourcePriority = Number(candidate?.sourcePriority || (candidate?.reliability === "primary-official" ? 1 : 4));
  const isOfficialSource = sourcePriority <= 3 && Boolean(verification?.verified);
  const hasCredibleSecondaryWithAuthority =
    sourcePriority === 4 &&
    Boolean(verification?.authority) &&
    Boolean(verification?.officialUrl) &&
    Boolean(verification?.officialPortalReachable) &&
    Boolean(
      candidate?.credibleEvidence ||
        /\b(short\s+notice|calendar|requisition|approved|expected\s+notification|upcoming|official\s+announcement|tentative)\b/i.test(
          combined
        )
    );

  if (!isOfficialSource && !hasCredibleSecondaryWithAuthority) {
    return {
      eligible: false,
      statusLabel: null,
      reason: "Insufficient credible official evidence for Coming Soon publication (routed to review queue)"
    };
  }

  let statusLabel = "COMING SOON";
  let detailedStatus = "Coming Soon — Official Notification Awaited";
  if (/expected\s+notification/i.test(combined)) {
    statusLabel = "Expected Notification";
    detailedStatus = "Expected Notification — Official PDF Awaited";
  } else if (/official\s+notification\s+awaited|awaited/i.test(combined)) {
    statusLabel = "Official Notification Awaited";
    detailedStatus = "Official Notification Awaited";
  } else if (/expected\s+soon|starting\s+soon/i.test(combined)) {
    statusLabel = "Expected Soon";
    detailedStatus = "Expected Soon — Official Schedule Pending";
  }

  return {
    eligible: true,
    statusLabel,
    detailedStatus,
    credibilityTier: isOfficialSource ? "OFFICIAL_ANNOUNCEMENT" : "VERIFIED_AUTHORITY_EXPECTED",
    reason: isOfficialSource
      ? "Verified official department/board early announcement"
      : "Credible expected update linked to verified official conducting authority"
  };
}

/**
 * Determine whether an incoming update represents a valid lifecycle progression
 * or correction on an existing post.
 */
export function compareLifecycleTransition(currentStage, incomingStage, isCorrection = false) {
  const curr = LIFECYCLE_STAGES[currentStage] || { order: 20 };
  const next = LIFECYCLE_STAGES[incomingStage] || { order: 20 };

  if (currentStage === "COMING_SOON" && incomingStage !== "COMING_SOON") {
    return {
      shouldUpdate: true,
      transitionType: "COMING_SOON_UPGRADED",
      reason: `Upgrading Coming Soon post to ${next.label}`
    };
  }
  if (isCorrection) {
    return {
      shouldUpdate: true,
      transitionType: "CORRECTED",
      reason: `Official corrigendum / correction detected (${next.label})`
    };
  }
  if (next.order > curr.order) {
    return {
      shouldUpdate: true,
      transitionType: "STAGE_PROGRESSION",
      reason: `Lifecycle progression: ${curr.label || currentStage} -> ${next.label}`
    };
  }
  if (next.order === curr.order) {
    return {
      shouldUpdate: false,
      transitionType: "SAME_STAGE",
      reason: `Already at stage ${curr.label || currentStage}`
    };
  }
  return {
    shouldUpdate: false,
    transitionType: "OLDER_STAGE",
    reason: `Incoming stage ${next.label} is earlier than existing stage ${curr.label}`
  };
}

/**
 * Maps any of the 20 priority government exam update categories onto the exact
 * existing BiharResult.Live directory & category tag structure (without altering
 * existing site layout, folders, or URL conventions).
 */
export function inferSectionAndCategories(title, wpCategoryIds = [], stage = null, authority = null) {
  const t = String(title || "").toLowerCase();
  const hasCat = (id) => Array.isArray(wpCategoryIds) && wpCategoryIds.includes(id);

  const extraTags = [];
  if (authority?.key) extraTags.push(authority.key);
  if (authority?.state === "Bihar" || /\bbihar|bpsc|bssc|btsc|bpssc|csbc|bseb|bcece\b/i.test(t)) {
    extraTags.push("Bihar");
  } else if (authority?.state === "All India" || /\bssc|upsc|rrb|railway|ibps|sbi|rbi|nta|neet|jee|cuet|ctet|cbse|army|navy|drdo|aiims|kvs\b/i.test(t)) {
    extraTags.push("Central Jobs");
  } else if (authority?.state) {
    extraTags.push("State Exams");
  }

  let base;
  if (t.includes("scholarship") || t.includes("kanya utthan") || t.includes("medhasoft") || hasCat(9)) {
    base = { folder: "scholarships", category: "Scholarships", breadcrumbName: "Scholarships", breadcrumbUrl: "scholarships.html" };
  } else if (t.includes("yojana") || t.includes("yojna") || t.includes("pm kisan") || t.includes("ayushman") || hasCat(8)) {
    base = { folder: "sarkari-yojana", category: "Sarkari Yojana", breadcrumbName: "Scholarships", breadcrumbUrl: "scholarships.html" };
  } else if (stage === "ANSWER_KEY_RELEASED" || t.includes("answer key") || t.includes("response sheet") || hasCat(4)) {
    base = { folder: "answer-key", category: "Answer Key", breadcrumbName: "Answer Key", breadcrumbUrl: "answer-key.html" };
  } else if (
    stage === "ADMIT_CARD_RELEASED" ||
    stage === "EXAM_CITY_INTIMATION" ||
    t.includes("admit card") ||
    t.includes("hall ticket") ||
    t.includes("exam city") ||
    t.includes("application status") ||
    hasCat(3)
  ) {
    base = { folder: "admit-card", category: "Admit Card", breadcrumbName: "Admit Card", breadcrumbUrl: "admit-card.html" };
  } else if (
    stage === "RESULT_DECLARED" ||
    stage === "FINAL_MERIT_LIST" ||
    stage === "CUTOFF_MARKS" ||
    t.includes("result") ||
    t.includes("merit list") ||
    t.includes("scorecard") ||
    t.includes("cut off") ||
    t.includes("cut-off") ||
    hasCat(6)
  ) {
    base = { folder: "results", category: "Result", breadcrumbName: "Latest Result", breadcrumbUrl: "latest-result.html" };
  } else if (
    stage === "COUNSELLING" ||
    t.includes("admission") ||
    t.includes("counselling") ||
    t.includes("entrance") ||
    /\b(neet|jee|cuet|polytechnic|deled|iticat|bcece|jeecup)\b/i.test(t) ||
    hasCat(2)
  ) {
    base = { folder: "admission", category: "Admission", breadcrumbName: "Admissions", breadcrumbUrl: "admission.html" };
    if (/\b(neet|jee|cuet|entrance|ctet|stet|gate|cat)\b/i.test(t)) extraTags.push("Entrance Exams");
  } else if (t.includes("syllabus") || t.includes("exam pattern") || hasCat(10)) {
    base = { folder: "syllabus", category: "Syllabus", breadcrumbName: "Syllabus", breadcrumbUrl: "syllabus.html" };
  } else if (t.includes("university") || t.includes("semester") || t.includes("ignou") || t.includes("lnmu") || t.includes("patliputra") || t.includes("brabu") || t.includes("magadh")) {
    base = { folder: "university", category: "University", breadcrumbName: "University", breadcrumbUrl: "university.html" };
  } else {
    base = { folder: "jobs", category: "Latest Jobs", breadcrumbName: "Latest Jobs", breadcrumbUrl: "latest-jobs.html" };
  }

  // Fine-grained category tags for the 20 priority exam update types
  if (stage === "EXAM_DATE_ANNOUNCED" || /\bexam\s+(?:date|schedule)\b/i.test(t)) extraTags.push("Exam Date");
  if (stage === "DOCUMENT_VERIFICATION") extraTags.push("Document Verification");
  if (stage === "INTERVIEW_UPDATE") extraTags.push("Interview");
  if (stage === "CUTOFF_MARKS") extraTags.push("Cut-off Marks");
  if (stage === "COMING_SOON") extraTags.push("Upcoming");

  const uniqueTags = [...new Set([base.category, ...extraTags].filter(Boolean))];
  return {
    ...base,
    categoryString: uniqueTags.join(",")
  };
}
