import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { playNeoClickSound, playNeoHoverSound } from '../utils/uiSound';
import './account-settings-center.css';

type SectionId =
  | 'personal'
  | 'academic'
  | 'password'
  | 'security'
  | 'privacy'
  | 'research'
  | 'notifications';

const sections: {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  description: string;
}[] = [
  {
    id: 'personal',
    label: 'Personal information',
    icon: UserRound,
    description: 'Your account identity, workspace avatar, and contact details.',
  },
  {
    id: 'academic',
    label: 'Academic profile',
    icon: BookOpen,
    description: 'Your public researcher identity and academic links.',
  },
  {
    id: 'password',
    label: 'Password & authentication',
    icon: KeyRound,
    description: 'Update the credentials used to protect your account.',
  },
  {
    id: 'security',
    label: 'Security & sessions',
    icon: ShieldCheck,
    description: 'Review account protection, sign-in status, and workspace lifecycle.',
  },
  {
    id: 'privacy',
    label: 'Privacy & data control',
    icon: LockKeyhole,
    description: 'Understand how ResearchLens stores and processes your data.',
  },
  {
    id: 'research',
    label: 'Research preferences',
    icon: Fingerprint,
    description: 'Set defaults for your academic workflow.',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: Bell,
    description: 'Choose which workspace updates to receive.',
  },
];

type Props = {
  email: string;
  role?: string;
  name: string;
  institution: string;
  bio: string;
  avatarUrl: string;
  busy?: boolean;
  workspaceName?: string;
  canDeleteWorkspace?: boolean;
  workspaceBusy?: boolean;
  workspaceError?: string;
  preferences: {
    research?: Record<string, unknown>;
    notifications?: Record<string, boolean>;
  };
  onProfileChange: (field: 'name' | 'institution' | 'bio', value: string) => void;
  onSaveProfile: () => void;
  onPicture: (file: File) => void;
  onNavigate: (page: string) => void;
  onSavePreferences: (patch: Record<string, unknown>) => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onSignOut: () => void;
  onDeleteWorkspace?: () => void;
};

export default function AccountSettingsCenter(props: Props) {
  const [active, setActive] = useState<SectionId>('personal');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const passwordRules = useMemo(
    () => ({
      length: newPassword.length >= 10,
      letter: /[A-Za-z]/.test(newPassword),
      number: /\d/.test(newPassword),
      match: newPassword.length > 0 && newPassword === confirmPassword,
    }),
    [newPassword, confirmPassword],
  );

  const strength = Object.values(passwordRules).slice(0, 3).filter(Boolean).length;
  const activeSection = sections.find((section) => section.id === active)!;
  const initials = props.name.trim().slice(0, 1).toUpperCase() || 'R';

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    if (!passwordRules.length || !passwordRules.letter || !passwordRules.number) {
      setPasswordError('Use at least 10 characters, including a letter and a number.');
      return;
    }
    if (!passwordRules.match) {
      setPasswordError('The new passwords do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      await props.onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage('Password updated successfully.');
    } catch (error) {
      setPasswordError(
        error instanceof Error ? error.message : 'Password could not be changed.',
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <section className="account-center" aria-labelledby="account-center-title">
      <div className="account-center-stage">
        <header className="account-center-heading">
          <div className="account-center-heading-copy">
            <span className="account-center-kicker">
              <i className="account-center-kicker-dot" aria-hidden="true" />
              ACCOUNT CONTROL CENTER
            </span>
            <h1 id="account-center-title">
              Account Settings<span className="account-center-period">.</span>
            </h1>
            <p>
              Manage your identity, sign-in security, and research workspace preferences.
            </p>
          </div>
          <div className="account-center-heading-meta">
            <div className="account-center-identity-pill">
              <span className="account-center-mini-avatar" aria-hidden="true">
                {props.avatarUrl ? <img src={props.avatarUrl} alt="" /> : initials}
              </span>
              <div>
                <strong>{props.name || 'Researcher'}</strong>
                <small>{props.email}</small>
              </div>
            </div>
            <div className="account-center-status">
              <i aria-hidden="true" />
              <span>Account protected</span>
            </div>
          </div>
        </header>

        <div className="account-center-layout">
          <nav
            className="account-center-nav"
            aria-label="Account settings categories"
          >
            {sections.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                className={active === id ? 'active' : ''}
                aria-current={active === id ? 'page' : undefined}
                onClick={() => setActive(id)}
              >
                <span className="account-center-nav-icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <span className="account-center-nav-label">{label}</span>
                <ChevronRight size={14} className="account-center-nav-arrow" />
              </button>
            ))}
          </nav>

          <div className="account-center-main-column">
            <div className="account-center-content" key={active}>
              <div className="account-center-section-heading">
                <div>
                  <span>{activeSection.label.toUpperCase()}</span>
                  <h2>{activeSection.label}</h2>
                  <p>{activeSection.description}</p>
                </div>
              </div>

              {active === 'personal' && (
                <div className="account-center-card">
                  <div className="account-center-profile-photo">
                    <div className="account-center-avatar-ring">
                      <div className="account-center-avatar">
                        {props.avatarUrl ? (
                          <img src={props.avatarUrl} alt="Current profile" />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </div>
                    </div>
                    <div className="account-center-photo-copy">
                      <strong>Profile photo</strong>
                      <small>JPG, PNG, or WebP · up to 10 MB</small>
                    </div>
                    <label className="account-center-button secondary">
                      Change photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          const file = event.currentTarget.files?.[0];
                          if (file) props.onPicture(file);
                          event.currentTarget.value = '';
                        }}
                      />
                    </label>
                  </div>

                  <div className="account-center-fields">
                    <label>
                      Full name
                      <input
                        autoComplete="name"
                        value={props.name}
                        maxLength={100}
                        onChange={(event) =>
                          props.onProfileChange('name', event.target.value)
                        }
                      />
                    </label>
                    <label>
                      Email address
                      <input type="email" value={props.email} readOnly />
                      <small>
                        Email changes require verification and are not enabled yet.
                      </small>
                    </label>
                    <label>
                      Institution
                      <input
                        value={props.institution}
                        maxLength={160}
                        onChange={(event) =>
                          props.onProfileChange('institution', event.target.value)
                        }
                      />
                    </label>
                    <label>
                      Account role
                      <input value={props.role || 'researcher'} readOnly />
                    </label>
                    <label className="wide">
                      About you
                      <textarea
                        value={props.bio}
                        maxLength={1000}
                        rows={4}
                        onChange={(event) =>
                          props.onProfileChange('bio', event.target.value)
                        }
                      />
                    </label>
                  </div>

                  <div className="account-center-card-actions">
                    <span>Your details are saved to the selected workspace.</span>
                    <button
                      className="account-center-button neo-cta"
                      type="button"
                      onMouseEnter={() => {
                        if (!props.busy) playNeoHoverSound();
                      }}
                      onClick={() => {
                        playNeoClickSound();
                        props.onSaveProfile();
                      }}
                      disabled={props.busy}
                    >
                      {props.busy ? 'Saving…' : 'Save personal information'}
                    </button>
                  </div>
                </div>
              )}

              {active === 'academic' && (
                <div className="account-center-card account-center-info">
                  <span className="account-center-icon-orb" aria-hidden="true">
                    <BookOpen size={20} />
                  </span>
                  <div>
                    <h3>Your researcher profile</h3>
                    <p>
                      Academic background, research interests, biography, and scholarly
                      links are managed in your Researcher Profile.
                    </p>
                    <button
                      type="button"
                      className="account-center-button neo-cta"
                      onMouseEnter={() => playNeoHoverSound()}
                      onClick={() => {
                        playNeoClickSound();
                        props.onNavigate('My Profile');
                      }}
                    >
                      Open academic profile <ArrowUpRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {active === 'password' && (
                <div className="account-center-card">
                  <form className="account-center-password" onSubmit={savePassword}>
                    <div className="account-center-security-note">
                      <span className="account-center-icon-orb small" aria-hidden="true">
                        <ShieldCheck size={17} />
                      </span>
                      <span>
                        <strong>Use a strong, unique password</strong>
                        <small>
                          Your current password is verified before changes are saved.
                        </small>
                      </span>
                    </div>

                    <label>
                      Current password
                      <div className="account-center-password-input">
                        <input
                          type={showPasswords ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={currentPassword}
                          onChange={(event) => setCurrentPassword(event.target.value)}
                        />
                        <button
                          type="button"
                          aria-label={
                            showPasswords ? 'Hide passwords' : 'Show passwords'
                          }
                          onClick={() => setShowPasswords(!showPasswords)}
                        >
                          {showPasswords ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </label>

                    <label>
                      New password
                      <div className="account-center-password-input">
                        <input
                          type={showPasswords ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={newPassword}
                          onChange={(event) => setNewPassword(event.target.value)}
                        />
                        <button
                          type="button"
                          aria-label={
                            showPasswords ? 'Hide passwords' : 'Show passwords'
                          }
                          onClick={() => setShowPasswords(!showPasswords)}
                        >
                          {showPasswords ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </label>

                    <div
                      className="account-center-strength"
                      aria-label={`Password strength ${strength} of 3`}
                    >
                      <span className={`strength-${strength}`}>
                        <i />
                        <i />
                        <i />
                      </span>
                      <small>
                        {strength < 2
                          ? 'Add more variety'
                          : strength === 2
                            ? 'Good'
                            : 'Strong'}
                      </small>
                    </div>

                    <ul className="account-center-rules">
                      {[
                        [passwordRules.length, 'At least 10 characters'],
                        [passwordRules.letter, 'Contains a letter'],
                        [passwordRules.number, 'Contains a number'],
                      ].map(([ok, label]) => (
                        <li key={String(label)} className={ok ? 'valid' : ''}>
                          <span className="account-center-rule-badge" aria-hidden="true">
                            <Check size={11} />
                          </span>
                          {label}
                        </li>
                      ))}
                    </ul>

                    <label>
                      Confirm new password
                      <div className="account-center-password-input">
                        <input
                          type={showPasswords ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                        />
                      </div>
                      <small
                        className={
                          confirmPassword && !passwordRules.match ? 'field-error' : ''
                        }
                      >
                        {confirmPassword && !passwordRules.match
                          ? 'Passwords do not match.'
                          : 'Re-enter your new password.'}
                      </small>
                    </label>

                    {passwordError && (
                      <p className="account-center-feedback error" role="alert">
                        {passwordError}
                      </p>
                    )}
                    {passwordMessage && (
                      <p className="account-center-feedback success" role="status">
                        <Check size={14} />
                        {passwordMessage}
                      </p>
                    )}

                    <button
                      className="account-center-button neo-cta"
                      onMouseEnter={() => {
                        if (!(passwordBusy || !currentPassword || !passwordRules.match)) {
                          playNeoHoverSound();
                        }
                      }}
                      onClick={() => {
                        if (!(passwordBusy || !currentPassword || !passwordRules.match)) {
                          playNeoClickSound();
                        }
                      }}
                      disabled={
                        passwordBusy || !currentPassword || !passwordRules.match
                      }
                    >
                      {passwordBusy ? 'Updating password…' : 'Update password'}
                    </button>
                  </form>
                </div>
              )}

              {active === 'security' && (
                <div className="account-center-card account-center-security-list">
                  <div className="account-center-security-note">
                    <span className="account-center-icon-orb small" aria-hidden="true">
                      <MonitorSmartphone size={18} />
                    </span>
                    <span>
                      <strong>Current browser session</strong>
                      <small>
                        This device is signed in as {props.email}. Sign out here to end
                        this session.
                      </small>
                    </span>
                    <em>Current</em>
                  </div>
                  <div className="account-center-honest-state">
                    <ShieldCheck size={17} />
                    <p>
                      ResearchLens does not currently keep a server-side history of
                      devices or locations. Other-session review and remote revocation
                      are unavailable, so no session list is shown.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="account-center-button secondary"
                    onClick={props.onSignOut}
                  >
                    Sign out of this device
                  </button>
                </div>
              )}

              {active === 'privacy' && (
                <div className="account-center-card account-center-privacy">
                  <div className="account-center-privacy-block">
                    <span className="account-center-icon-orb small" aria-hidden="true">
                      <LockKeyhole size={17} />
                    </span>
                    <div>
                      <h3>Workspace data</h3>
                      <p>
                        Your papers, notes, projects, and profile details are scoped to
                        your account and selected workspace.
                      </p>
                    </div>
                  </div>
                  <div className="account-center-privacy-block">
                    <span className="account-center-icon-orb small" aria-hidden="true">
                      <CircleHelp size={17} />
                    </span>
                    <div>
                      <h3>AI-assisted research</h3>
                      <p>
                        When you request AI analysis, the selected paper content and
                        prompt are sent to Google Gemini for processing. Avoid
                        submitting confidential or restricted material unless you are
                        authorized to do so.
                      </p>
                    </div>
                  </div>
                  <div className="account-center-honest-state">
                    <Download size={17} />
                    <p>
                      Data export, profile-visibility controls, and account deletion
                      requests are not currently available. No un-enforced privacy
                      toggles are shown here.
                    </p>
                  </div>
                </div>
              )}

              {active === 'research' && (
                <div className="account-center-card account-center-fields">
                  <label>
                    Minimum papers for gap discovery
                    <select
                      value={Number(props.preferences.research?.minPapersForGaps || 3)}
                      onChange={(event) =>
                        props.onSavePreferences({
                          research: {
                            ...props.preferences.research,
                            minPapersForGaps: Number(event.target.value),
                          },
                        })
                      }
                    >
                      {[2, 3, 4, 5, 6, 8, 10].map((count) => (
                        <option key={count} value={count}>
                          {count} papers
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Preferred citation style
                    <select
                      value={String(props.preferences.research?.citationStyle || 'APA')}
                      onChange={(event) =>
                        props.onSavePreferences({
                          research: {
                            ...props.preferences.research,
                            citationStyle: event.target.value,
                          },
                        })
                      }
                    >
                      {['APA', 'MLA', 'Chicago'].map((style) => (
                        <option key={style}>{style}</option>
                      ))}
                    </select>
                  </label>

                  <label className="wide">
                    Default academic source
                    <select
                      value={String(
                        props.preferences.research?.defaultProvider || 'openalex',
                      )}
                      onChange={(event) =>
                        props.onSavePreferences({
                          research: {
                            ...props.preferences.research,
                            defaultProvider: event.target.value,
                          },
                        })
                      }
                    >
                      {[
                        ['openalex', 'OpenAlex'],
                        ['semanticscholar', 'Semantic Scholar'],
                        ['crossref', 'Crossref'],
                        ['arxiv', 'arXiv'],
                        ['pubmed', 'PubMed'],
                        ['doaj', 'DOAJ'],
                      ].map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="account-center-inline-note">
                    <Check size={15} /> Preferences save to your account when changed.
                  </div>
                </div>
              )}

              {active === 'notifications' && (
                <div className="account-center-card account-center-notifications">
                  {[
                    ['paperAnalyzed', 'Paper analysis completed'],
                    ['gapIdentified', 'Research gap identified'],
                    ['reportGenerated', 'Report generated'],
                    ['projectUpdated', 'Research project updated'],
                    ['libraryUpdated', 'Literature library updated'],
                    ['importFailed', 'Paper import failed'],
                  ].map(([key, label]) => {
                    const checked = props.preferences.notifications?.[key] !== false;
                    return (
                      <label key={key} className="account-center-switch-row">
                        <span className="account-center-switch-copy">
                          <strong>{label}</strong>
                          <small>Workspace activity update</small>
                        </span>
                        <span className="account-center-switch">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) =>
                              props.onSavePreferences({
                                notifications: {
                                  ...props.preferences.notifications,
                                  [key]: event.target.checked,
                                },
                              })
                            }
                          />
                          <span
                            className={`account-center-switch-track ${checked ? 'is-on' : ''}`}
                            aria-hidden="true"
                          >
                            <span className="account-center-switch-thumb" />
                          </span>
                        </span>
                      </label>
                    );
                  })}
                  <div className="account-center-inline-note">
                    <ShieldCheck size={15} /> Critical account-security notices remain
                    enabled.
                  </div>
                </div>
              )}
            </div>

            {props.onDeleteWorkspace && (
              <section
                className="account-center-danger-card"
                aria-labelledby="account-danger-title"
              >
                <div className="account-center-danger-head">
                  <span className="account-center-danger-orb" aria-hidden="true">
                    <AlertTriangle size={18} />
                  </span>
                  <div>
                    <span className="account-center-danger-kicker">DANGER ZONE</span>
                    <h2 id="account-danger-title">Delete my workspace</h2>
                  </div>
                </div>
                <p>
                  This permanently deletes{' '}
                  {props.workspaceName ? `“${props.workspaceName}”` : 'the current workspace'}{' '}
                  and its projects, papers, analyses, questions, reports, annotations,
                  and research notes. If this is your Personal Workspace, an empty
                  replacement will be created.
                </p>
                <div className="account-center-danger-actions">
                  <button
                    type="button"
                    className="account-center-button danger"
                    onClick={props.onDeleteWorkspace}
                    disabled={props.workspaceBusy || !props.canDeleteWorkspace}
                  >
                    <Trash2 size={14} />
                    {props.workspaceBusy ? 'Deleting workspace…' : 'Delete my workspace'}
                  </button>
                </div>
                {props.workspaceError && (
                  <p className="account-center-feedback error" role="alert">
                    {props.workspaceError}
                  </p>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
