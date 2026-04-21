import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import './LegalPages.css';

function LegalShell({ title, children }) {
  return (
    <div className="legal-page">
      <div className="legal-page-card card">
        <Link to="/login" className="legal-back">
          ← Sign in
        </Link>
        <h1>{title}</h1>
        <div className="legal-body text-secondary">{children}</div>
      </div>
    </div>
  );
}

export function PrivacyPolicy() {
  useEffect(() => {
    document.title = 'Privacy · CompliAssist';
  }, []);
  return (
    <LegalShell title="Privacy">
      <p>
        CompliAssist processes the business and compliance information you store in this workspace (including profile
        fields, document metadata, and usage of assistant features) to provide the service you see in the product.
      </p>
      <p>
        Your organisation controls access through accounts and passwords. Configure retention, backups, and data
        handling in line with your internal policies and applicable law. For product-specific data processing questions,
        contact your workspace administrator.
      </p>
    </LegalShell>
  );
}

export function TermsOfService() {
  useEffect(() => {
    document.title = 'Terms of use · CompliAssist';
  }, []);
  return (
    <LegalShell title="Terms of use">
      <p>
        CompliAssist is a compliance and programme intelligence workspace. It does not replace professional advisers,
        government portals, or lender systems. Outputs may be incomplete or outdated; always verify filings,
        circulars, and credit decisions through official channels.
      </p>
      <p>
        Use of AI-assisted features is subject to the policies of your model provider (for example OpenAI) and your
        organisation&apos;s acceptable-use rules. Misuse, unauthorised access, or attempts to probe or disrupt the
        service are prohibited.
      </p>
    </LegalShell>
  );
}
