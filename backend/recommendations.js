/**
 * Scheme & loan scoring from profile + document vault (transparent, data-driven rules).
 */

const DEFAULT_SCHEME_DOC_RULES = [
  { keyword: 'udyam', label: 'Udyam Registration Certificate' },
  { keyword: 'pan', label: 'PAN Card' },
  { keyword: 'gst', label: 'GST Certificate / GSTIN evidence' },
];

const DEFAULT_LOAN_DOC_RULES = [
  { keyword: 'pan', label: 'PAN Card' },
  { keyword: 'gst', label: 'GST Certificate / return evidence' },
  { keyword: 'bank', label: 'Bank Statement (last 6 months)' },
];

function docHaystack(documents) {
  return (documents || [])
    .map((d) => `${d.name || ''} ${d.type || ''}`.toLowerCase())
    .join(' ');
}

export function findMissingDocs(documents, rules) {
  const hay = docHaystack(documents);
  const missing = [];
  for (const rule of rules || []) {
    if (!hay.includes(String(rule.keyword).toLowerCase())) {
      missing.push(rule.label);
    }
  }
  return missing;
}

export function schemeRequiredRules(scheme) {
  return scheme.requiredDocRules && scheme.requiredDocRules.length > 0
    ? scheme.requiredDocRules
    : DEFAULT_SCHEME_DOC_RULES;
}

function loanRules(loan) {
  return loan.requiredDocRules && loan.requiredDocRules.length > 0
    ? loan.requiredDocRules
    : DEFAULT_LOAN_DOC_RULES;
}

function industryBlob(profile) {
  return `${profile?.industry || ''} ${profile?.businessType || ''} ${profile?.description || ''}`.toLowerCase();
}

function employeeBand(profile) {
  const n = Number(profile?.employees);
  if (!Number.isFinite(n)) return 'unknown';
  if (n < 10) return 'micro';
  if (n < 50) return 'small';
  return 'mid';
}

/** MSME class from employees, with companySize label as tie-breaker when present. */
function companyScale(profile) {
  const cs = String(profile?.companySize || '').toLowerCase();
  if (/\bmicro\b/.test(cs) || cs.includes('micro enterprise')) {
    return 'micro';
  }
  if (/\bmedium\b/.test(cs) || cs.includes('medium enterprise')) {
    return 'mid';
  }
  if (/\bsmall\b/.test(cs) || cs.includes('small enterprise')) {
    return 'small';
  }
  return employeeBand(profile);
}

function sectorSignals(profile) {
  const ind = industryBlob(profile);
  return {
    tech: /information technology|software|saas|cloud|digital|\bit\b|technology|tech/.test(ind),
    manufacturing: /manufactur|factory|plant|production|oem|capex/.test(ind),
    retail: /retail|wholesale|trade|commerce|b2c|e-?commerce/.test(ind),
    services: /consult|services|agency|professional/.test(ind),
  };
}

function vintageYears(profile) {
  const y = Number(profile?.foundedYear);
  if (!Number.isFinite(y) || y < 1990) {
    return null;
  }
  const currentYear = new Date().getFullYear();
  return Math.max(0, currentYear - y);
}

function profileCredentialBoost(profile, reasons) {
  let bonus = 0;
  if ((profile?.udyamRegistration || '').trim().length >= 10) {
    bonus += 4;
    reasons.push('Udyam registration on your MSME profile strengthens typical lender desk checks.');
  }
  if ((profile?.pan || '').trim().length >= 8) {
    bonus += 2;
    reasons.push('PAN on profile aligns with KYC-heavy digital programmes.');
  }
  if (String(profile?.verificationStatus || '').toLowerCase().includes('complete')) {
    bonus += 2;
    reasons.push('Verification status on profile reads complete — common gate for grid pricing.');
  }
  return bonus;
}

function ticketScaleFit(loan, profile, reasons) {
  const maxL = Number(loan.maxAmountLakhs);
  if (!Number.isFinite(maxL) || maxL <= 0) {
    return 0;
  }
  const scale = companyScale(profile);
  let delta = 0;
  if (scale === 'micro' || scale === 'unknown') {
    if (maxL <= 60) {
      delta += 6;
      reasons.push('Sanction band looks sized for a micro / lean MSME profile.');
    } else if (maxL >= 150) {
      delta -= 5;
      reasons.push('Higher-ticket programme — lenders often expect stronger financial depth than typical micro units.');
    }
  }
  if (scale === 'small') {
    if (maxL >= 25 && maxL <= 200) {
      delta += 4;
      reasons.push('Amount range sits in a common corridor for small enterprises like yours.');
    }
  }
  if (scale === 'mid') {
    if (maxL >= 120) {
      delta += 6;
      reasons.push('Larger ticket aligns with mid-scale headcount on your profile.');
    } else if (maxL <= 60) {
      delta += 2;
      reasons.push('Conservative ticket vs scale — useful as bridge or supplementary line.');
    }
  }
  return delta;
}

/**
 * @returns {{ matchScore: number, fitReasons: string[], missingDocs: string[] }}
 */
export function computeSchemeSignals(scheme, profile, documents) {
  const missingDocs = findMissingDocs(documents, schemeRequiredRules(scheme));
  const ind = industryBlob(profile);
  const reasons = [];
  let score = typeof scheme.baseMatchHint === 'number' ? scheme.baseMatchHint : 64;

  for (const tag of scheme.tags || []) {
    const t = String(tag).toLowerCase();
    if (t === 'technology' && ind.includes('technology')) {
      score += 7;
      reasons.push('Your industry (technology) aligns with this programme’s focus.');
    }
    if (t === 'digitization' && /software|cloud|saas|digital|automation/.test(ind)) {
      score += 5;
      reasons.push('Digital / automation footprint in your profile boosts this match.');
    }
    if (t === 'manufacturing' && ind.includes('manufactur')) {
      score += 6;
      reasons.push('Manufacturing orientation matches scheme targeting.');
    }
    if (t === 'financing' && /capital|credit|working|loan|expansion/.test(ind)) {
      score += 3;
      reasons.push('Financing intent in your business description supports this track.');
    }
    if (t === 'quality' || t === 'sustainability') {
      if (employeeBand(profile) === 'mid' || employeeBand(profile) === 'small') {
        score += 4;
        reasons.push('Team size suggests maturity for certification-style programmes.');
      }
    }
  }

  if ((profile?.udyamRegistration || '').trim().length > 8) {
    score += 4;
    reasons.push('Udyam registration is present on your MSME profile.');
  }

  if ((profile?.verificationStatus || '').toLowerCase().includes('complete')) {
    score += 2;
    reasons.push('Verification status reads as complete on your profile.');
  }

  score -= missingDocs.length * 12;
  score = Math.max(52, Math.min(96, Math.round(score)));

  if (reasons.length === 0) {
    reasons.push('Match is driven by your profile tags, industry wording, and vault evidence.');
  }

  return {
    matchScore: score,
    fitReasons: [...new Set(reasons)].slice(0, 5),
    missingDocs,
  };
}

/**
 * @returns {{ fitScore: number, fitReasons: string[], missingDocs: string[], purposeFit: 'strong'|'ok'|'weak' }}
 */
export function computeLoanSignals(loan, profile, documents) {
  const missingDocs = findMissingDocs(documents, loanRules(loan));
  const ind = industryBlob(profile);
  const sector = sectorSignals(profile);
  const reasons = [];
  let purposeFit = 'ok';
  let score = typeof loan.baseFitHint === 'number' ? loan.baseFitHint : 70;

  score += profileCredentialBoost(profile, reasons);
  score += ticketScaleFit(loan, profile, reasons);

  const purpose = String(loan.purpose || '').toLowerCase();
  const bt = String(profile?.businessType || '').toLowerCase();
  const vy = vintageYears(profile);

  if (purpose.includes('machinery')) {
    if (sector.manufacturing || ind.includes('manufacturing') || ind.includes('plant') || ind.includes('machinery')) {
      score += 14;
      purposeFit = 'strong';
      reasons.push('Equipment / capex purpose lines up with manufacturing signals in your MSME profile.');
    } else if (sector.tech || ind.includes('information technology') || ind.includes('software')) {
      score += 1;
      purposeFit = 'weak';
      reasons.push(
        'Machinery-led product is a weaker natural fit for a software-led profile — add capex evidence in the vault if this is real equipment spend.',
      );
    } else {
      purposeFit = 'ok';
      reasons.push('Machinery financing — upload quotations or asset schedules so lenders can validate capex intent.');
    }
    if ((loan.bank || '').toLowerCase().includes('sidbi') && (sector.manufacturing || ind.includes('manufactur'))) {
      score += 4;
      reasons.push('SIDBI equipment windows often align with manufacturing MSMEs like yours.');
    }
  }

  if (purpose.includes('working')) {
    if (sector.tech || sector.retail || sector.services || /service|software|retail|trade/.test(ind)) {
      score += 10;
      purposeFit = 'strong';
      reasons.push('Working capital fits operating cycles suggested by your industry and business type on profile.');
    } else {
      score += 5;
      reasons.push('Working capital supports payroll, inventory, and receivable cycles for your stated sector.');
    }
    if (bt.includes('propriet') || bt.includes('partnership')) {
      score += 2;
      reasons.push('Unincorporated structures often lean on WC lines — reflected in this fit.');
    }
    if (vy !== null && vy <= 4) {
      score += 3;
      reasons.push('Younger vintage on profile — WC lines are commonly used to smooth early growth cash flows.');
    }
  }

  if (purpose.includes('expansion')) {
    const scale = companyScale(profile);
    if (scale === 'mid' || scale === 'small' || employeeBand(profile) === 'mid' || employeeBand(profile) === 'small') {
      score += 7;
      purposeFit = scale === 'mid' ? 'strong' : 'ok';
      reasons.push('Expansion ticket is weighted toward your employee band and MSME class on profile.');
    } else {
      score += 3;
      reasons.push('Expansion programmes — keep projections and bank surrogates in the vault to support the story.');
    }
    if (bt.includes('private') && bt.includes('limited')) {
      score += 3;
      reasons.push('Private limited form factor on profile often maps to term-style growth capital reviews.');
    }
    if (vy !== null && vy >= 8) {
      score += 3;
      reasons.push('Longer operating vintage on profile supports expansion / term narratives.');
    }
  }

  if ((loan.bank || '').toLowerCase().includes('sidbi')) {
    score += 2;
    reasons.push('SIDBI programmes frequently stack with CGTMSE-style comfort for MSMEs.');
  }

  if ((loan.bank || '').toLowerCase().includes('sbi')) {
    score += 2;
    reasons.push('PSU SME desks may layer GST / bureau surrogates — your profile fields feed those signals.');
  }

  if ((loan.bank || '').toLowerCase().includes('hdfc') && sector.tech) {
    score += 3;
    reasons.push('Digital-first grids often see strong tech-sector MSME flows — your profile industry boosts this match.');
  }

  score -= missingDocs.length * 11;
  score = Math.max(38, Math.min(97, Math.round(score)));

  if (reasons.length === 0) {
    reasons.push('Fit score blends MSME profile, programme purpose, lender rules, and vault evidence.');
  }

  return {
    fitScore: score,
    fitReasons: [...new Set(reasons)].slice(0, 6),
    missingDocs,
    purposeFit,
  };
}

export function enrichSchemes(schemes, profile, documents) {
  return (schemes || []).map((scheme) => {
    const { matchScore, fitReasons, missingDocs } = computeSchemeSignals(scheme, profile, documents);
    return {
      ...scheme,
      match: matchScore,
      fitReasons,
      docGapLabels: missingDocs,
    };
  });
}

export function enrichLoans(loans, profile, documents) {
  return (loans || []).map((loan) => {
    const { fitScore, fitReasons, missingDocs, purposeFit } = computeLoanSignals(loan, profile, documents);
    return {
      ...loan,
      fitScore,
      fitReasons,
      docGapLabels: missingDocs,
      purposeFit,
    };
  });
}

export function persistSchemeMatches(draft) {
  const enriched = enrichSchemes(draft.schemes, draft.profile, draft.documents);
  const byId = new Map(enriched.map((s) => [s.id, s]));
  draft.schemes = draft.schemes.map((orig) => {
    const next = byId.get(orig.id);
    return {
      ...orig,
      match: next.match,
      fitReasons: next.fitReasons,
      docGapLabels: next.docGapLabels,
    };
  });
  draft.lastSchemesScanAt = new Date().toISOString();
}

export function persistLoanFitFields(draft) {
  const enriched = enrichLoans(draft.loans, draft.profile, draft.documents);
  const byId = new Map(enriched.map((l) => [l.id, l]));
  draft.loans = draft.loans.map((orig) => {
    const next = byId.get(orig.id);
    return {
      ...orig,
      fitScore: next.fitScore,
      fitReasons: next.fitReasons,
      docGapLabels: next.docGapLabels,
      purposeFit: next.purposeFit,
    };
  });
  draft.lastLoansComparedAt = new Date().toISOString();
}

export function unionSchemeMissingLabels(schemes, documents) {
  const labels = new Set();
  for (const scheme of schemes || []) {
    for (const label of findMissingDocs(documents, schemeRequiredRules(scheme))) {
      labels.add(label);
    }
  }
  return [...labels];
}

export function schemeEligibilityDecision(scheme, profile, documents) {
  const { matchScore, missingDocs } = computeSchemeSignals(scheme, profile, documents);
  const eligible = missingDocs.length === 0 && matchScore >= 70;
  return { eligible, matchScore, missingDocs };
}

export function loanEligibilityDecision(loan, profile, documents) {
  const { fitScore, missingDocs, purposeFit } = computeLoanSignals(loan, profile, documents);
  const eligible = missingDocs.length === 0;
  return { eligible, fitScore, missingDocs, purposeFit };
}

export function buildCompareLoansMessage(loans) {
  const ranked = [...(loans || [])].sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0));
  const top = ranked[0];
  const second = ranked[1];
  if (!top) {
    return 'No loan programmes are available in this workspace.';
  }
  let msg = `Ranked for your profile and vault: **${top.bank}** (${top.type}) leads with fit **${top.fitScore}/100** at ${top.interest}.`;
  if (second) {
    msg += ` Next: **${second.bank}** — ${second.fitReasons?.[0] || 'See card for rationale.'}`;
  }
  msg +=
    '\n\nFit scores update when you edit **MSME profile** fields (industry, employees, Udyam, PAN, company size) or upload PAN, GST, and bank statements to the vault.';
  return msg;
}

export function assistantSchemesDigest(data) {
  const schemes = enrichSchemes(data.schemes, data.profile, data.documents).sort((a, b) => b.match - a.match);
  const lines = schemes.map(
    (s) =>
      `• **${s.title}** — ${s.match}% match (${s.referenceCode || 'ref n/a'})\n  _${s.fitReasons?.[0] || 'Open Govt Schemes for rationale.'}_`,
  );
  const scan = data.lastSchemesScanAt
    ? `\n\n_Last eligibility scan run: **${data.lastSchemesScanAt}** (ISO)._`
    : '\n\n_Run **Refresh Eligibility Scan** on Govt Schemes to timestamp a new pass._';
  return lines.join('\n\n') + scan;
}

export function assistantLoansDigest(data) {
  const loans = enrichLoans(data.loans, data.profile, data.documents).sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0));
  const lines = loans.map(
    (l) =>
      `• **${l.bank}** — ${l.type} (${l.interest})\n  Fit **${l.fitScore}/100** · ${l.purposeFit?.toUpperCase() || 'OK'} purpose alignment\n  _${l.fitReasons?.[0] || 'See Loan Recommendations.'}_`,
  );
  return lines.join('\n\n');
}
