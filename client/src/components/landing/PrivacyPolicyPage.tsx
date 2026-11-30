import { ArrowLeft } from 'lucide-react';
import { ResearchLensMark } from './Navbar';
import './landing.css';

interface PrivacyPolicyPageProps {
  onBack: () => void;
}

export default function PrivacyPolicyPage({ onBack }: PrivacyPolicyPageProps) {
  const year = new Date().getFullYear();

  return (
    <div className="rl-landing">
      <header className="rl-nav is-scrolled">
        <div className="rl-container rl-nav-inner">
          <button
            type="button"
            className="rl-brand rl-brand-animated"
            style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
            onClick={onBack}
            aria-label="Back to ResearchLens"
          >
            <ResearchLensMark size={26} />
            <span className="rl-brand-wordmark">
              research<span className="rl-brand-accent">lens</span>
            </span>
          </button>

          <button type="button" className="rl-btn rl-btn-secondary" onClick={onBack}>
            <ArrowLeft size={15} /> Back to Home
          </button>
        </div>
      </header>

      <main style={{ padding: '64px 0 88px' }}>
        <article className="rl-container" style={{ maxWidth: 760 }}>
          <div className="rl-eyebrow" style={{ marginBottom: 14 }}>
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            LEGAL &amp; PRIVACY
          </div>
          <h1 className="rl-h1" style={{ fontSize: 'clamp(2rem, 3.6vw, 2.75rem)', marginBottom: 12 }}>
            Privacy Policy
          </h1>
          <p
            style={{
              fontFamily: 'var(--rl-font-mono)',
              fontSize: '0.84rem',
              color: 'var(--rl-text-muted)',
              paddingBottom: 28,
              marginBottom: 36,
              borderBottom: '1px solid var(--rl-border)',
            }}
          >
            ResearchLens · Last Updated: December 1, 2026
          </p>

          <div className="rl-policy-body" style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>1. Introduction</h2>
              <p className="rl-lead">
                ResearchLens is an AI-powered academic research intelligence platform designed to support scholarly
                discovery, research paper analysis, literature comparison, research gap identification, citation
                exploration, and academic research analytics.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                This Privacy Policy describes how ResearchLens collects, processes, uses, stores, and discloses
                information obtained through its website, applications, and associated services (collectively, the
                &ldquo;Platform&rdquo;).
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                We are committed to respecting the privacy of our users and handling personal information responsibly.
                This Policy applies to individuals who access or use the Platform.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                By accessing or using ResearchLens, you acknowledge that you have read and understood this Privacy
                Policy.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>2. Categories of Information Collected</h2>
              <p className="rl-lead">
                ResearchLens may collect the following categories of information, depending on the services and
                functionalities you use.
              </p>

              <h3 className="rl-num" style={{ marginTop: 16, marginBottom: 8 }}>2.1 Personal and Account Information</h3>
              <p className="rl-lead">
                When registering for or maintaining an account, users may be required to provide certain information,
                including:
              </p>
              <ul style={{ color: 'var(--rl-text-muted)', paddingLeft: 20, marginTop: 8 }}>
                <li>Full name or display name.</li>
                <li>Email address.</li>
                <li>Authentication credentials.</li>
                <li>Account preferences and profile information.</li>
                <li>Other information voluntarily provided during account registration or use.</li>
              </ul>

              <h3 className="rl-num" style={{ marginTop: 16, marginBottom: 8 }}>2.2 Research and User-Submitted Content</h3>
              <p className="rl-lead">
                To provide academic research functionalities, ResearchLens may process materials submitted by users,
                including:
              </p>
              <ul style={{ color: 'var(--rl-text-muted)', paddingLeft: 20, marginTop: 8 }}>
                <li>Academic papers and PDF documents.</li>
                <li>Research abstracts and full-text content.</li>
                <li>Publication titles and author information.</li>
                <li>Digital Object Identifiers (DOIs) and publication metadata.</li>
                <li>Research objectives, notes, and related academic materials.</li>
                <li>Content submitted for literature comparison or AI-assisted analysis.</li>
              </ul>
              <p className="rl-lead" style={{ marginTop: 8 }}>
                Users are responsible for ensuring that they possess the necessary rights and authorization to submit
                such materials.
              </p>

              <h3 className="rl-num" style={{ marginTop: 16, marginBottom: 8 }}>2.3 Technical and Usage Information</h3>
              <p className="rl-lead">The Platform may collect certain technical information automatically, including:</p>
              <ul style={{ color: 'var(--rl-text-muted)', paddingLeft: 20, marginTop: 8 }}>
                <li>IP address and connection information.</li>
                <li>Browser type and version.</li>
                <li>Device and operating system information.</li>
                <li>Platform access logs.</li>
                <li>Usage activity and interaction records.</li>
                <li>Diagnostic information and error reports.</li>
              </ul>
              <p className="rl-lead" style={{ marginTop: 8 }}>
                Such information may be used for operational, security, analytical, and service-improvement purposes.
              </p>

              <h3 className="rl-num" style={{ marginTop: 16, marginBottom: 8 }}>2.4 Communications</h3>
              <p className="rl-lead">
                Where users contact ResearchLens, we may process the information contained in their communications,
                including email addresses, inquiries, feedback, and support requests.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>3. Purposes of Information Processing</h2>
              <p className="rl-lead">
                Information collected through ResearchLens may be processed for the following purposes:
              </p>
              <ol style={{ color: 'var(--rl-text-muted)', paddingLeft: 20, marginTop: 8 }}>
                <li>To register, authenticate, and manage user accounts.</li>
                <li>To provide access to academic research tools and platform functionalities.</li>
                <li>To process and manage user-submitted research materials.</li>
                <li>To facilitate AI-assisted academic analysis and literature comparison.</li>
                <li>To support research gap exploration and citation network visualization.</li>
                <li>To maintain user workspaces and application preferences.</li>
                <li>To monitor system performance and diagnose technical issues.</li>
                <li>To maintain platform security and prevent unauthorized activity.</li>
                <li>To respond to user inquiries and provide technical assistance.</li>
                <li>To comply with applicable legal and regulatory obligations.</li>
              </ol>
              <p className="rl-lead" style={{ marginTop: 8 }}>
                Information shall be processed for purposes reasonably connected with the operation and provision of
                ResearchLens.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>4. Artificial Intelligence Processing</h2>
              <p className="rl-lead">
                ResearchLens incorporates artificial intelligence technologies to facilitate academic research
                activities.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                When users access AI-powered functionalities, relevant submitted information may be transmitted to
                third-party AI service providers, including Google Gemini, where configured, for processing and
                generation of requested outputs.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                Depending on the functionality used, such information may include research paper content, abstracts,
                publication metadata, research objectives, and other relevant contextual information.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                AI-generated outputs may include research summaries, methodological observations, comparisons, findings,
                limitations, contributions, and potential research directions.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                Users acknowledge that artificial intelligence systems may produce inaccurate, incomplete, or misleading
                outputs. All AI-generated results must be independently reviewed and verified before being relied upon
                for academic, professional, or publication-related purposes.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                The processing and retention of information by external AI providers are also subject to their
                respective policies and contractual terms.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>5. Data Storage and Information Security</h2>
              <p className="rl-lead">
                ResearchLens may utilize third-party infrastructure, hosting environments, and database services to
                maintain the Platform and process associated information.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                We seek to implement reasonable technical and organizational measures designed to protect information
                against unauthorized access, alteration, disclosure, loss, or destruction.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                Such measures may include access restrictions, authentication mechanisms, protected server-side
                operations, secure communication protocols, and system monitoring, where implemented.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                Notwithstanding these measures, no electronic transmission or storage system can be guaranteed to be
                completely secure. Accordingly, ResearchLens does not warrant absolute information security.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>6. Disclosure to Third Parties</h2>
              <p className="rl-lead">ResearchLens does not intend to sell users&apos; personal information.</p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                Information may be disclosed to or processed by third-party service providers where reasonably necessary
                to operate, maintain, or improve the Platform. Such providers may include:
              </p>
              <ul style={{ color: 'var(--rl-text-muted)', paddingLeft: 20, marginTop: 8 }}>
                <li><strong style={{ color: 'var(--rl-text)' }}>Google Gemini:</strong> For AI-assisted processing and analysis, where configured.</li>
                <li><strong style={{ color: 'var(--rl-text)' }}>MongoDB Atlas:</strong> For database hosting and storage, where utilized.</li>
                <li><strong style={{ color: 'var(--rl-text)' }}>Vercel:</strong> For application hosting and deployment, where utilized.</li>
                <li><strong style={{ color: 'var(--rl-text)' }}>Academic data providers:</strong> For retrieving scholarly publication information and related metadata, where integrated.</li>
              </ul>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                The categories of information processed depend on the relevant functionality and the actual services
                configured within ResearchLens. Information may also be disclosed where required by applicable law,
                lawful governmental requests, judicial proceedings, or where reasonably necessary to protect the rights,
                property, security, or integrity of ResearchLens and its users. Third-party services operate
                independently and are subject to their own privacy policies and applicable terms.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>7. Data Retention and Deletion</h2>
              <p className="rl-lead">
                ResearchLens may retain personal information and user-submitted content for as long as reasonably
                necessary to provide its services, maintain user accounts, fulfill legitimate operational requirements,
                and satisfy applicable legal obligations.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                Retention periods may vary according to the nature, purpose, and legal requirements associated with the
                relevant information. Where supported by the Platform, users may request the deletion of their accounts
                or associated information through available account controls or by contacting ResearchLens.
              </p>
              <p className="rl-lead" style={{ marginTop: 10 }}>
                Users acknowledge that deletion from the Platform may not immediately remove information retained in
                backups, archival systems, or third-party services, where separate retention requirements or technical
                limitations apply. Deletion requests shall be handled in accordance with applicable law and the
                technical capabilities of the Platform.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>8. User Privacy Rights</h2>
              <p className="rl-lead">
                Subject to applicable law, users may be entitled to exercise certain rights concerning their personal
                information, including:
              </p>
              <ul style={{ color: 'var(--rl-text-muted)', paddingLeft: 20, marginTop: 8 }}>
                <li>Requesting access to personal information.</li>
                <li>Requesting correction of inaccurate or incomplete information.</li>
                <li>Requesting deletion of personal information.</li>
                <li>Objecting to or requesting restrictions on certain processing activities.</li>
                <li>Withdrawing consent where processing is based on consent.</li>
                <li>Requesting information concerning relevant data-processing practices.</li>
              </ul>
              <p className="rl-lead" style={{ marginTop: 8 }}>
                Requests concerning personal information may be submitted through the contact information provided in
                this Policy. ResearchLens may require reasonable verification of identity before processing such
                requests.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>9. Cookies and Similar Technologies</h2>
              <p className="rl-lead">
                ResearchLens may use cookies, local storage, and similar technologies to facilitate essential platform
                operations. These technologies may support authentication, session management, user preferences,
                security, and technical performance. Where required by applicable law, appropriate information and
                consent mechanisms will be provided for non-essential tracking technologies.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>10. Children&apos;s Privacy</h2>
              <p className="rl-lead">
                ResearchLens is intended for individuals who are legally permitted to use the Platform under applicable
                law. ResearchLens does not knowingly seek to collect personal information from children where such
                collection is prohibited by applicable law. If we become aware that personal information has been
                collected in violation of applicable children&apos;s privacy requirements, we will take appropriate steps
                to address the matter.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>11. International Data Transfers</h2>
              <p className="rl-lead">
                ResearchLens may engage service providers that operate or maintain infrastructure outside the
                user&apos;s country of residence. Consequently, information may be transferred to, processed, or stored in
                other jurisdictions. Where applicable, such processing shall be subject to relevant legal requirements
                and appropriate safeguards.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>12. Amendments to This Policy</h2>
              <p className="rl-lead">
                ResearchLens reserves the right to amend or update this Privacy Policy to reflect changes in its
                services, technology, operational practices, or applicable legal requirements. Any revised version shall
                be published on this page together with an updated revision date. Where required by applicable law,
                users shall receive appropriate notice of material changes.
              </p>
            </section>

            <section>
              <h2 className="rl-h3" style={{ marginBottom: 10 }}>13. Contact Information</h2>
              <p className="rl-lead">
                For inquiries, concerns, or requests relating to this Privacy Policy or the processing of personal
                information, please contact the ResearchLens workspace administrator.
              </p>
            </section>

            <div
              style={{
                paddingTop: 24,
                borderTop: '1px solid var(--rl-border)',
                fontFamily: 'var(--rl-font-mono)',
                fontSize: '0.82rem',
                color: 'var(--rl-text-muted)',
              }}
            >
              End of Privacy Policy · &copy; {year} ResearchLens
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
