
import Link from "next/link";

type IconName = "shield" | "university" | "briefcase" | "student" | "zap" | "layers" | "lock" | "file" | "share" | "arrow" | "rocket" | "play" | "check" | "moon";

function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    university: <><path d="m3 10 9-7 9 7" /><path d="M4 10h16M5 20h14M7 10v10m5-10v10m5-10v10M3 20h18" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V4h8v3M3 12h18m-11 0v2h4v-2" /></>,
    student: <><path d="m2 10 10-6 10 6-10 6-10-6Z" /><path d="M6 13v5c4 3 8 3 12 0v-5m4-3v7" /></>,
    zap: <path d="m13 2-3 9H5l6 11 3-9h5L13 2Z" />,
    layers: <><path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 17l9 5 9-5" /></>,
    lock: <><rect x="4" y="10" width="16" height="12" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 5v3" /></>,
    file: <><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" /><path d="M13 2v7h7M8 14h8m-8 4h8" /></>,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m9 11 6-5m-6 8 6 4" /></>,
    arrow: <><path d="M5 12h14m-6-6 6 6-6 6" /></>,
    rocket: <><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6.05 11A22 22 0 0 1 12 15Z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0m1 7v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></>,
    play: <><path d="m7 4 13 8-13 8V4Z" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

const roles = [
  {
    title: "University",
    description: "Issue, manage, and revoke student credentials.",
    icon: "university" as const,
    href: "/university",
  },
  {
    title: "Company / Recruiter",
    description: "Lock what a job may ask for, then request proofs.",
    icon: "briefcase" as const,
    href: "/company",
  },
  {
    title: "Student",
    description: "Check recruiters and share only what matters.",
    icon: "student" as const,
    href: "/student",
  },
];

const features = [
  {
    title: "Mutual Verification",
    description: "Recruiters prove their authority first",
    icon: "shield" as const,
  },
  {
    title: "Job Policy Lock",
    description: "Every job's data rules are fixed onchain",
    icon: "lock" as const,
  },
  {
    title: "Privacy Firewall",
    description: "Blocks anything the job policy does not allow",
    icon: "layers" as const,
  },
  {
    title: "Privacy History",
    description: "Warns when your answers add up to too much",
    icon: "file" as const,
  },
];

const steps = [
  {
    number: "01",
    title: "Issue",
    description: "Your university signs your academic facts.",
    icon: "file" as const,
  },
  {
    number: "02",
    title: "Check",
    description: "You check the recruiter and the locked job policy.",
    icon: "shield" as const,
  },
  {
    number: "03",
    title: "Prove",
    description: "You share only the facts the policy allows.",
    icon: "share" as const,
  },
];

export default function Home() {
  return (
    <main className="proofpair">
      {/* Navigation */}
      <header className="navbar">
        <div className="nav-container">
          <Link href="/" className="brand">
            <span className="brand-icon"><Icon name="shield" size={29} /></span>
            <span>ProofPair</span>
          </Link>

          <nav className="nav-links">
            <a className="nav-active" href="#home">Home</a>
            <a href="#how-it-works">How it Works</a>
            <a href="#features">Features</a>
            <a href="#roles">Roles</a>
          </nav>

          <div className="nav-actions">
            <span className="nav-theme"><Icon name="moon" size={19} /></span>
            <Link href="/student" className="sign-in">Sign In</Link>
            <Link href="#roles" className="nav-cta">
              Get Started <Icon name="arrow" size={17} />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="hero section-container" id="home">
        <div className="hero-content">
          <div className="eyebrow">
            <Icon name="shield" size={16} />
            Identity & Eligibility Verification Platform
          </div>

          <h1>
            ProofPair
            <span className="hero-heading">
              Prove <span className="gradient-text">eligibility.</span>
              <br className="desktop-break" /> Protect <span className="gradient-text">identity.</span>
            </span>
          </h1>

          <p className="hero-description">
            Employers prove their authority before candidates prove their eligibility.
            Each job&apos;s data rules are locked onchain, so anything extra is blocked.
          </p>

          <div className="hero-buttons">
            <Link href="#roles" className="primary-button">
              <Icon name="rocket" size={19} />
              Get Started
            </Link>
            <a href="#how-it-works" className="secondary-button">
              <Icon name="play" size={18} />
              See How It Works
            </a>
          </div>

          <div className="hero-points">
            <span><Icon name="check" /> Verified recruiters</span>
            <span><Icon name="check" /> Locked job policies</span>
            <span><Icon name="check" /> No personal data onchain</span>
          </div>
        </div>

        {/* CSS-based verification illustration */}
        <div className="hero-visual">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />

          <div className="floating-icon float-university">
            <Icon name="university" size={28} />
          </div>
          <div className="floating-icon float-briefcase">
            <Icon name="briefcase" size={28} />
          </div>
          <div className="floating-icon float-student">
            <Icon name="student" size={28} />
          </div>

          <div className="proof-card">
            <div className="proof-card-top">
              <span>VERIFIED PROOF</span>
              <span className="verified-check"><Icon name="check" size={15} /></span>
            </div>

            <div className="proof-card-body">
              <div className="profile-avatar">
                <Icon name="student" size={48} />
              </div>
              <div className="profile-lines">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="qr-code">
                <div className="qr-inner">
                  <span>▦</span>
                  <span>▦</span>
                  <span>▦</span>
                  <span>▦</span>
                </div>
              </div>
            </div>

            <div className="proof-card-footer">
              <span>Student Credential</span>
              <span className="proof-status">Verified</span>
            </div>
          </div>

          <div className="hero-shield">
            <Icon name="shield" size={65} />
          </div>
          <div className="visual-caption">Identity verified successfully</div>
        </div>
      </section>

      {/* Role selection */}
      <section className="roles-section section-container" id="roles">
        <div className="section-heading">
          <div>
            <h2>Choose Your Role</h2>
            <p>Get the right tools for your needs.</p>
          </div>
          <span className="section-label">GET STARTED</span>
        </div>

        <div className="role-grid">
          {roles.map((role, index) => (
            <Link
              href={role.href}
              className={`role-card ${index === 0 ? "role-highlight" : ""}`}
              key={role.title}
            >
              <div className="role-icon"><Icon name={role.icon} size={31} /></div>
              <div className="role-info">
                <h3>{role.title}</h3>
                <p>{role.description}</p>
              </div>
              <span className="role-arrow"><Icon name="arrow" size={22} /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="features-section section-container" id="features">
        <div className="features-intro">
          <h2>Why ProofPair?</h2>
          <p>Trust goes both ways.</p>
        </div>

        <div className="feature-grid">
          {features.map((feature) => (
            <div className="feature-item" key={feature.title}>
              <div className="feature-icon"><Icon name={feature.icon} size={27} /></div>
              <div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="workflow-section section-container" id="how-it-works">
        <div className="workflow-intro">
          <span className="section-label">SIMPLE WORKFLOW</span>
          <h2>How It Works</h2>
          <p>The recruiter is checked before you share anything.</p>
        </div>

        <div className="workflow-steps">
          {steps.map((step, index) => (
            <div className="workflow-group" key={step.number}>
              <div className="workflow-card">
                <span className="step-number">{step.number}</span>
                <div className="workflow-icon"><Icon name={step.icon} size={29} /></div>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </div>
              </div>
              {index !== steps.length - 1 && (
                <div className="workflow-arrow"><Icon name="arrow" size={23} /></div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bottom-cta section-container">
        <div>
          <span className="section-label">START WITH PROOFPAIR</span>
          <h2>Trust every credential.<br /><span className="gradient-text">Protect every identity.</span></h2>
          <p>Make verification simpler, safer, and more transparent.</p>
        </div>
        <Link href="#roles" className="primary-button">
          Explore ProofPair <Icon name="arrow" size={18} />
        </Link>
      </section>

      {/* Footer */}
      <footer className="footer section-container">
        <Link href="/" className="brand">
          <span className="brand-icon"><Icon name="shield" size={23} /></span>
          ProofPair
        </Link>
        <p>© 2026 ProofPair. Verify with confidence.</p>
        <a href="#home">Back to top ↑</a>
      </footer>
    </main>
  );
}
