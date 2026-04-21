export const defaultWorkspaceState = {
  profile: {
    companyName: 'TechNova Solutions Pvt Ltd',
    shortName: 'TN',
    location: 'Bengaluru, Karnataka',
    businessType: 'Private Limited Company',
    industry: 'Information Technology',
    companySize: '11 - 50 Employees (Small)',
    udyamRegistration: 'UDYAM-KR-00-1234567',
    verificationStatus: 'Verification Complete',
    employees: 32,
    foundedYear: '2018',
    pan: 'AAACT1234F',
    website: 'https://technova.example',
    description:
      'Product engineering and cloud automation company serving manufacturing and retail MSMEs.',
  },
  settings: {
    companyName: 'TechNova Solutions Pvt Ltd',
    businessEmail: 'admin@technova.com',
    phone: '+91 98765 43210',
    timezone: 'Asia/Kolkata',
    notifications: {
      email: true,
      sms: false,
      digest: true,
    },
    security: {
      twoFactor: false,
      sessionTimeout: '30 minutes',
    },
    backup: {
      frequency: 'Weekly',
      retention: '90 days',
    },
    language: 'en',
    /** ISO-style workspace pack; only IN is implemented — more IDs unlock as catalogues ship. */
    complianceRegion: 'IN',
  },
  compliances: [
    {
      id: 'cmp-gstr1',
      title: 'GST Filing (GSTR-1)',
      desc: 'Monthly return for outward supplies.',
      date: '2026-03-15',
      status: 'PENDING',
      actionLabel: 'Open filing guide',
      route: '/guidance',
    },
    {
      id: 'cmp-epf',
      title: 'EPF Contribution',
      desc: 'Employees Provident Fund monthly deposit.',
      date: '2026-03-11',
      status: 'COMPLETED',
      actionLabel: 'View record',
      route: '/alerts',
    },
    {
      id: 'cmp-tds',
      title: 'TDS Payment',
      desc: 'Tax deducted at source for professional fees.',
      date: '2026-03-18',
      status: 'PENDING',
      actionLabel: 'Review payment',
      route: '/alerts',
    },
    {
      id: 'cmp-ptax',
      title: 'Professional Tax Payment',
      desc: 'State-level professional tax payment for Karnataka operations.',
      date: '2026-03-08',
      status: 'OVERDUE',
      actionLabel: 'Pay now',
      route: '/alerts',
    },
  ],
  alerts: [
    {
      id: 'alert-ptax',
      type: 'overdue',
      title: 'Professional Tax Payment Overdue',
      desc: 'The professional tax payment due on 2026-03-08 is overdue and late fees may apply.',
      date: '2026-03-08',
      action: 'Pay Now',
      status: 'OPEN',
      relatedComplianceId: 'cmp-ptax',
    },
    {
      id: 'alert-gstr1',
      type: 'warning',
      title: 'GST Filing (GSTR-1) Due Soon',
      desc: 'The March GSTR-1 return is due on 2026-03-15. Draft and supporting documents are ready for review.',
      date: '2026-03-15',
      action: 'Review Draft',
      status: 'OPEN',
      relatedComplianceId: 'cmp-gstr1',
    },
    {
      id: 'alert-guidance',
      type: 'info',
      title: 'Updated Data Privacy Guidance Available',
      desc: 'A new checklist covering vendor data processing and retention controls is available.',
      date: '2026-03-12',
      action: 'Read More',
      status: 'OPEN',
      relatedComplianceId: null,
    },
  ],
  guidance: {
    topic: 'GSTR-1 Filing',
    description:
      'Follow the guided checklist to prepare, validate, and submit your monthly outward supplies return.',
    relatedComplianceId: 'cmp-gstr1',
    portalUrl: 'https://www.gst.gov.in/',
    portalTitle: 'Official GST portal',
    portalDescription:
      'Use the government site to file GSTR-1 after your internal checklist is complete. Always verify the latest notices and due dates on the portal.',
    steps: [
      {
        id: 'step-1',
        num: 1,
        title: 'Gather sales records',
        desc: 'Collect invoices, debit notes, and export records for the filing period.',
        docs: ['Sales Register', 'Export Invoices'],
      },
      {
        id: 'step-2',
        num: 2,
        title: 'Validate GSTINs',
        desc: 'Review customer GSTIN values and ensure invoice numbers match your books.',
        docs: ['Customer Master', 'Invoice Summary'],
      },
      {
        id: 'step-3',
        num: 3,
        title: 'Prepare portal upload',
        desc: 'Map data to the portal template and verify taxable values before upload.',
        docs: ['Portal Template', 'Tax Summary'],
      },
      {
        id: 'step-4',
        num: 4,
        title: 'Submit and archive',
        desc: 'File the return on the portal and keep the acknowledgement in your document vault.',
        docs: ['Acknowledgement Copy'],
      },
    ],
    requiredDocs: [
      {
        id: 'doc-sales-register',
        name: 'Sales Register',
        status: 'ready',
        vaultHints: ['sales', 'invoice', 'gstr', 'gst'],
      },
      {
        id: 'doc-bank-statement',
        name: 'Bank Statement',
        status: 'ready',
        vaultHints: ['bank', 'statement', 'ca'],
      },
      {
        id: 'doc-export-records',
        name: 'Export Records',
        status: 'pending',
        vaultHints: ['export', 'shipping', 'lut'],
      },
      {
        id: 'doc-previous-return',
        name: 'Previous Return',
        status: 'ready',
        vaultHints: ['gstr', 'ack', 'return', 'gst'],
      },
    ],
  },
  schemes: [
    {
      id: 'scheme-cgs',
      title: 'Credit Guarantee Fund Trust for Micro and Small Enterprises (CGTMSE)',
      referenceCode: 'CGTMSE-CLGS (umbrella)',
      ministry: 'Ministry of MSME · MoF (credit guarantee architecture)',
      officialPortal:
        'Guarantee cover is booked through your lender’s MSME / SME desk — use the official CGTMSE lender manuals before sanction.',
      match: 86,
      baseMatchHint: 76,
      tags: ['FINANCING', 'MANUFACTURING'],
      eligibility:
        'Collateral-free / low-collateral term and working-capital facilities routed via member lending institutions for eligible MSMEs.',
      benefits:
        'Credit guarantee backing on eligible exposures reduces lender risk premium; combine with your bank’s MSME grid pricing.',
      status: 'RECOMMENDED',
      requiredDocRules: [
        { keyword: 'udyam', label: 'Udyam Registration Certificate' },
        { keyword: 'pan', label: 'PAN Card' },
        { keyword: 'gst', label: 'GST Certificate / GSTIN evidence' },
        { keyword: 'bank', label: 'Audited / CA-certified bank statement pack' },
      ],
    },
    {
      id: 'scheme-digital',
      title: 'Digital MSME & Technology Adoption (pilot-style workspace track)',
      referenceCode: 'MeitY-MSME-DIG-WS',
      ministry: 'Ministry of Electronics & IT (policy) · state nodal windows (execution)',
      officialPortal:
        'India’s digital MSME stack evolves by scheme cycle — use this card to assemble evidence, then verify the live notice on Digital India / MSME portals.',
      match: 88,
      baseMatchHint: 74,
      tags: ['TECHNOLOGY', 'DIGITIZATION'],
      eligibility:
        'Units modernising workflows with cloud, ERP, cybersecurity, or automation — strongest when invoices and vendor contracts exist in your vault.',
      benefits:
        'Reimbursement-style or capex-linked support (varies by tranche) plus vendor onboarding assistance in many state rollouts.',
      status: 'RECOMMENDED',
      requiredDocRules: [
        { keyword: 'udyam', label: 'Udyam Registration Certificate' },
        { keyword: 'pan', label: 'PAN Card' },
        { keyword: 'gst', label: 'GST Certificate / GSTIN evidence' },
      ],
    },
    {
      id: 'scheme-zed',
      title: 'Zero Defect Zero Effect (ZED) Certification — readiness track',
      referenceCode: 'ZED-QCI-MSME',
      ministry: 'Quality Council of India · Ministry of MSME',
      officialPortal:
        'ZED assessments are scheduled through the official ZED portal; subsidies depend on the active MSME circular.',
      match: 72,
      baseMatchHint: 68,
      tags: ['QUALITY', 'SUSTAINABILITY'],
      eligibility:
        'MSMEs targeting structured quality, energy, or safety maturity — auditors expect process evidence and baseline metrics.',
      benefits:
        'Subsidy on assessment/certification fees and preferential visibility in certain public procurement programmes.',
      status: 'RECOMMENDED',
      requiredDocRules: [
        { keyword: 'udyam', label: 'Udyam Registration Certificate' },
        { keyword: 'pan', label: 'PAN Card' },
      ],
    },
  ],
  loans: [
    {
      id: 'loan-hdfc-growth',
      bank: 'HDFC Bank',
      type: 'MSME Working Capital Grid',
      productCode: 'HDFC-WC-GRID-MSME',
      interest: '8.45% - 10.50%',
      minRate: 8.45,
      amount: 'Rs 10L - Rs 50L',
      maxAmountLakhs: 50,
      tenure: 'Up to 5 years',
      purpose: 'Working Capital',
      processingNote: 'Digital KYC + bureau refresh; relationship manager for > ₹25L.',
      features: ['Collateral relaxation under CGTMSE routes', 'Same-day in-principle for clean bureaus', 'Cash credit / WCDL mix'],
      logoText: 'HB',
      status: 'RECOMMENDED',
      baseFitHint: 74,
    },
    {
      id: 'loan-sidbi-speed',
      bank: 'SIDBI',
      type: 'SPEED Plus — equipment term sheet',
      productCode: 'SIDBI-SPEED-PLUS',
      interest: '6.75% onwards',
      minRate: 6.75,
      amount: 'Rs 25L - Rs 2Cr',
      maxAmountLakhs: 200,
      tenure: 'Up to 3 years',
      purpose: 'Machinery Purchase',
      processingNote: 'Technical vetting on asset quotations; CGTMSE overlay common.',
      features: ['Lower coupon for documented green / tech capex', 'Direct + co-lending with PSU banks', 'SIDBI Swavalamban linkage'],
      logoText: 'SI',
      status: 'RECOMMENDED',
      baseFitHint: 78,
    },
    {
      id: 'loan-sbi-term',
      bank: 'State Bank of India',
      type: 'SME Smart Score Term Loan',
      productCode: 'SBI-SMART-SCORE-TL',
      interest: '7.90% onwards',
      minRate: 7.9,
      amount: 'Rs 50L - Rs 3Cr',
      maxAmountLakhs: 300,
      tenure: 'Up to 7 years',
      purpose: 'Expansion Capital',
      processingNote: 'Smart Score uses GST + bureau + banking surrogates; audited financials above ₹1Cr exposure.',
      features: ['Hybrid CC + TL structures', 'Export packing credit stacking', 'Relationship pricing after 12 clean months'],
      logoText: 'SB',
      status: 'RECOMMENDED',
      baseFitHint: 72,
    },
  ],
  documents: [],
  assistantHistory: [
    {
      id: 'assistant-seed',
      role: 'assistant',
      text: 'Hello. Ask about filings, schemes, loans, or documents and I will respond with data from your workspace.',
      timestamp: '2026-03-12T09:00:00.000Z',
    },
  ],
  storageLimitBytes: 10737418240,
  lastSchemesScanAt: null,
  lastLoansComparedAt: null,
};

export function cloneDefaultWorkspace() {
  return JSON.parse(JSON.stringify(defaultWorkspaceState));
}

/** Stable demo org id bundled with seed store.json. */
export const SEED_DEMO_ORG_ID = 'org-seed';

export const seedData = {
  users: [
    {
      id: 'user-admin',
      name: 'Aarav Mehta',
      email: 'admin@technova.com',
      password: 'demo123',
      role: 'Administrator',
    },
  ],
  sessions: [],
  organizations: [
    {
      id: SEED_DEMO_ORG_ID,
      name: 'TechNova Workspace',
      type: 'team',
      createdAt: '2026-03-01T00:00:00.000Z',
    },
  ],
  organizationMembers: [
    { orgId: SEED_DEMO_ORG_ID, userId: 'user-admin', role: 'owner' },
  ],
  workspaces: {
    [SEED_DEMO_ORG_ID]: cloneDefaultWorkspace(),
  },
};
