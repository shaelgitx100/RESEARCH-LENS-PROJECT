import { useMemo, useState, type KeyboardEvent } from 'react';
import {
  ArrowUpRight, BarChart3, Bell, BookOpen, Building2, Check, FileText,
  FolderKanban, Globe, GraduationCap, Lightbulb, Link2, MapPin, Network,
  Palette, Plus, Save, SlidersHorizontal, Sparkles, UserRound, X,
} from 'lucide-react';
import './researcher-profile.css';

export type ProfilePreferences = {
  citationStyle: 'APA' | 'IEEE' | 'MLA' | 'Chicago';
  readingLayout: 'comfortable' | 'compact';
  aiResponseStyle: 'balanced' | 'concise' | 'detailed';
  researchNotifications: boolean;
};

export type AcademicLinks = {
  googleScholar: string;
  orcid: string;
  researchGate: string;
  institutionalProfile: string;
  github: string;
  personalWebsite: string;
};

export type ResearcherProfileData = {
  name: string;
  headline: string;
  institution: string;
  bio: string;
  country: string;
  city: string;
  personalWebsite: string;
  faculty: string;
  department: string;
  degreeProgram: string;
  specialization: string;
  academicLevel: string;
  enrollmentYear: number | null;
  expectedGraduationYear: number | null;
  researchDomain: string;
  currentResearchFocus: string;
  personalInterests: string[];
  researchInterests: string[];
  researchKeywords: string[];
  researchMethodologies: string[];
  researchObjectives: string[];
  academicLinks: AcademicLinks;
  profilePreferences: ProfilePreferences;
};

export type ResearchActivity = {
  papers: number;
  projects: number;
  analyses: number;
  notes: number;
  comparisons: number;
};

export const emptyResearcherProfile: ResearcherProfileData = {
  name: '', headline: '', institution: '', bio: '', country: '', city: '', personalWebsite: '',
  faculty: '', department: '', degreeProgram: '', specialization: '', academicLevel: '',
  enrollmentYear: null, expectedGraduationYear: null, researchDomain: '', currentResearchFocus: '',
  personalInterests: [], researchInterests: [], researchKeywords: [], researchMethodologies: [], researchObjectives: [],
  academicLinks: { googleScholar: '', orcid: '', researchGate: '', institutionalProfile: '', github: '', personalWebsite: '' },
  profilePreferences: { citationStyle: 'APA', readingLayout: 'comfortable', aiResponseStyle: 'balanced', researchNotifications: true },
};

const profileTabs = [
  { id: 'overview', label: 'Overview', icon: UserRound },
  { id: 'personal', label: 'Personal information', icon: UserRound },
  { id: 'academic', label: 'Academic background', icon: GraduationCap },
  { id: 'research', label: 'Research identity', icon: Lightbulb },
  { id: 'connections', label: 'Academic connections', icon: Link2 },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
] as const;
type ProfileTab = typeof profileTabs[number]['id'];

function TagEditor({ label, value, onChange, placeholder }: { label: string; value: string[]; onChange: (value: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const next = draft.trim().replace(/,$/, '');
    if (next && !value.some((item) => item.toLocaleLowerCase() === next.toLocaleLowerCase()) && value.length < 40) onChange([...value, next]);
    setDraft('');
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add(); }
    if (event.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
  };
  return <div className="research-profile-field"><span className="research-profile-label">{label}</span><div className="research-tagbox"><div className="research-tags">{value.map((item, index) => <span className="research-tag" key={`${item}-${index}`}>{item}<button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}><X size={13}/></button></span>)}</div><div className="research-tag-entry"><input value={draft} maxLength={100} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder={placeholder}/><button className="research-add-tag" type="button" aria-label={`Add ${label}`} onClick={add} disabled={!draft.trim()}><Plus size={16}/></button></div></div><small className="research-field-help">Press Enter or comma to add an item.</small></div>;
}

function ProfileField({ label, value, onChange, placeholder, type = 'text', maxLength, disabled = false }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; type?: string; maxLength?: number; disabled?: boolean }) {
  return <label className="research-profile-field"><span className="research-profile-label">{label}</span><input type={type} value={value} maxLength={maxLength} placeholder={placeholder} disabled={disabled} onChange={(event) => onChange(event.target.value)}/></label>;
}

function ProfileTextarea({ label, value, onChange, placeholder, maxLength }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; maxLength?: number }) {
  return <label className="research-profile-field"><span className="research-profile-label">{label}</span><textarea value={value} maxLength={maxLength} placeholder={placeholder} onChange={(event) => onChange(event.target.value)}/></label>;
}

function AcademicConnectionField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="research-profile-connection-field"><div className="research-profile-connection-heading"><span><Link2 size={15}/>{label}</span><small className={value ? 'connected' : ''}>{value ? 'Linked' : 'Not linked'}</small></div><div className="research-profile-connection-input"><input type="url" value={value} maxLength={500} placeholder="https://" onChange={(event) => onChange(event.target.value)}/><button type="button" onClick={() => onChange('')} disabled={!value} aria-label={`Remove ${label} link`}>Remove</button></div></div>;
}

export default function ResearcherProfile({
  profile, savedProfile, email, avatarUrl, activity, loading, saving, error, workspaceName,
  workspaces, onChange, onSave, onCancel, onChangePicture, onNavigate, onSwitchWorkspace,
}: {
  profile: ResearcherProfileData;
  savedProfile: ResearcherProfileData;
  email: string;
  avatarUrl: string;
  activity: ResearchActivity;
  loading: boolean;
  saving: boolean;
  error: string;
  workspaceName: string;
  workspaces: { _id: string; name: string; isDefault?: boolean }[];
  onChange: (profile: ResearcherProfileData) => void;
  onSave: () => void;
  onCancel: () => void;
  onChangePicture: (file: File) => void;
  onNavigate: (page: string) => void;
  onSwitchWorkspace: (workspaceId: string) => void;
}) {
  const [tab, setTab] = useState<ProfileTab>('overview');
  const dirty = useMemo(() => JSON.stringify(profile) !== JSON.stringify(savedProfile), [profile, savedProfile]);
  const completion = useMemo(() => {
    const checks = [profile.name, profile.headline, profile.bio, profile.institution, profile.department, profile.degreeProgram, profile.researchDomain, profile.researchInterests.length > 0];
    return Math.round(checks.filter(Boolean).length / checks.length * 100);
  }, [profile]);
  const update = <K extends keyof ResearcherProfileData>(key: K, value: ResearcherProfileData[K]) => onChange({ ...profile, [key]: value });
  const setAcademicLink = (key: keyof AcademicLinks, value: string) => update('academicLinks', { ...profile.academicLinks, [key]: value });
  const setPreference = <K extends keyof ProfilePreferences>(key: K, value: ProfilePreferences[K]) => update('profilePreferences', { ...profile.profilePreferences, [key]: value });
  const changeTab = (next: ProfileTab) => {
    if (dirty && !window.confirm('You have unsaved profile changes. Discard them and switch sections?')) return;
    if (dirty) onCancel();
    setTab(next);
  };
  const navigate = (destination: string) => {
    if (dirty && !window.confirm('You have unsaved profile changes. Discard them and leave this section?')) return;
    if (dirty) onCancel();
    onNavigate(destination);
  };

  const pictureAction = <label className="research-profile-picture-button">Change photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) onChangePicture(file); event.currentTarget.value = ''; }}/></label>;

  return <section className="researcher-profile-page" aria-labelledby="researcher-profile-title">
    <header className="research-profile-heading"><div><span className="research-profile-eyebrow">ACADEMIC IDENTITY</span><h1 id="researcher-profile-title">Researcher Profile</h1><p>Manage your academic identity, research interests, and professional presence.</p></div><div className="research-profile-heading-actions">{dirty&&<button type="button" className="research-profile-cancel" onClick={onCancel} disabled={saving}>Cancel</button>}<button type="button" className="research-profile-save" onClick={onSave} disabled={loading||saving||!dirty}><Save size={16}/>{saving?'Saving…':'Save changes'}</button></div></header>
    <nav className="research-profile-tabs" aria-label="Researcher profile sections" role="tablist">{profileTabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => changeTab(id)}><Icon size={16}/><span>{label}</span></button>)}</nav>
    {loading&&<div className="research-profile-loading" role="status">Loading your academic identity…</div>}
    {error&&<div className="research-profile-error" role="alert">{error}</div>}
    {!loading&&tab === 'overview'&&<>
      <article className="research-profile-hero">
        <div className="research-profile-hero-main"><div className="research-profile-avatar">{avatarUrl?<img src={avatarUrl} alt={`${profile.name || 'Researcher'} profile photo`}/>:<span>{profile.name.trim().split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'RL'}</span>}</div><div className="research-profile-hero-copy"><span className="research-profile-status"><i/> PRIVATE RESEARCHER PROFILE</span><h2>{profile.name || 'Your academic identity'}</h2><p className="research-profile-headline">{profile.headline || 'Add a professional headline to introduce your research.'}</p><div className="research-profile-meta">{profile.institution&&<span><Building2 size={15}/>{profile.institution}{profile.department?` · ${profile.department}`:''}</span>}{(profile.city||profile.country)&&<span><MapPin size={15}/>{[profile.city,profile.country].filter(Boolean).join(', ')}</span>}{profile.academicLevel&&<span><GraduationCap size={15}/>{profile.academicLevel}</span>}</div><div className="research-profile-hero-actions">{pictureAction}<button type="button" className="research-profile-edit" onClick={() => setTab('personal')}>Edit profile <ArrowUpRight size={15}/></button></div></div></div>
        <div className="research-profile-completion"><div className="research-profile-completion-top"><span>Profile completeness</span><strong>{completion}%</strong></div><div className="research-profile-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion}><span style={{ width: `${completion}%` }}/></div><small>{completion===100?'Your core academic identity is ready.':'Add your headline, background, and interests to build your profile.'}</small></div>
      </article>
      <div className="research-profile-overview-grid">
        <article className="research-profile-card research-profile-about"><div className="research-profile-card-heading"><span>ABOUT ME</span><UserRound size={17}/></div><h3>Researcher introduction</h3><p>{profile.bio || 'Add a short biography to introduce your academic background and research interests.'}</p>{profile.personalWebsite&&<a className="research-profile-inline-link" href={profile.personalWebsite} target="_blank" rel="noreferrer"><Globe size={15}/>Personal website <ArrowUpRight size={13}/></a>}</article>
        <article className="research-profile-card"><div className="research-profile-card-heading"><span>ACADEMIC SNAPSHOT</span><GraduationCap size={18}/></div><div className="research-profile-snapshot"><div><small>Institution</small><strong>{profile.institution||'Not added'}</strong></div><div><small>Department</small><strong>{profile.department||'Not added'}</strong></div><div><small>Degree</small><strong>{profile.degreeProgram||'Not added'}</strong></div><div><small>Academic level</small><strong>{profile.academicLevel||'Not added'}</strong></div></div></article>
        <article className="research-profile-card"><div className="research-profile-card-heading"><span>RESEARCH INTERESTS</span><Lightbulb size={17}/></div>{profile.researchInterests.length?<div className="research-profile-interest-list">{profile.researchInterests.map((interest) => <span className="research-profile-interest" key={interest}>{interest}</span>)}</div>:<p className="research-profile-empty-copy">Add topics that describe your research interests.</p>}</article>
        <article className="research-profile-card research-profile-focus"><div className="research-profile-card-heading"><span>CURRENT RESEARCH FOCUS</span><Sparkles size={17}/></div><h3>{profile.researchDomain||'Research domain not set'}</h3><p>{profile.currentResearchFocus||'Describe the question or direction you are currently exploring.'}</p></article>
      </div>
      <section className="research-profile-activity"><div className="research-profile-section-heading"><div><span className="research-profile-eyebrow">YOUR WORKSPACE</span><h2>Research activity</h2></div><span>Activity in {workspaceName || 'this workspace'}</span></div><div className="research-profile-stats">{[
        { label: 'Saved papers', value: activity.papers, icon: BookOpen }, { label: 'Research projects', value: activity.projects, icon: FolderKanban },
        { label: 'Paper analyses', value: activity.analyses, icon: BarChart3 }, { label: 'Research notes', value: activity.notes, icon: FileText }, { label: 'Literature comparisons', value: activity.comparisons, icon: Network },
      ].map(({ label, value, icon: Icon }) => <article className="research-profile-stat" key={label}><Icon size={18}/><strong>{value}</strong><span>{label}</span></article>)}</div></section>
    </>}
    {!loading&&tab === 'personal'&&<section className="research-profile-form-panel"><div className="research-profile-panel-heading"><div><span className="research-profile-eyebrow">PERSONAL INFORMATION</span><h2>Your public-facing details</h2><p>Your account email is read-only here. Contact support to change your sign-in address.</p></div></div><div className="research-profile-picture-row"><div className="research-profile-avatar small">{avatarUrl?<img src={avatarUrl} alt="Current profile photo"/>:<span>{profile.name.trim().slice(0,1).toUpperCase()||'R'}</span>}</div><div><strong>Profile photograph</strong><small>Use a clear, professional image. JPG, PNG, or WebP up to 10 MB.</small></div>{pictureAction}</div><div className="research-profile-form-grid"><ProfileField label="Full name" value={profile.name} maxLength={100} placeholder="Your name" onChange={(value) => update('name', value)}/><ProfileField label="Professional headline" value={profile.headline} maxLength={180} placeholder="Student researcher · Computer science" onChange={(value) => update('headline', value)}/><ProfileField label="Email address" value={email} disabled onChange={() => {}}/><ProfileField label="Country" value={profile.country} maxLength={100} placeholder="Country or region" onChange={(value) => update('country', value)}/><ProfileField label="City" value={profile.city} maxLength={100} placeholder="City" onChange={(value) => update('city', value)}/><ProfileField label="Personal website" value={profile.personalWebsite} maxLength={500} type="url" placeholder="https://example.org" onChange={(value) => update('personalWebsite', value)}/><ProfileTextarea label="Biography" value={profile.bio} maxLength={1000} placeholder="A short introduction to your academic path and research interests." onChange={(value) => update('bio', value)}/><div className="research-profile-span-2"><TagEditor label="Personal interests" value={profile.personalInterests} onChange={(value) => update('personalInterests', value)} placeholder="Add a personal interest"/></div></div></section>}
    {!loading&&tab === 'academic'&&<section className="research-profile-form-panel"><div className="research-profile-panel-heading"><div><span className="research-profile-eyebrow">ACADEMIC BACKGROUND</span><h2>Your education and affiliation</h2><p>Academic affiliation is optional and can be updated at any time.</p></div></div><div className="research-profile-form-grid">{[
      ['Institution / University', 'institution', 'University or research organization'], ['Faculty', 'faculty', 'Faculty or school'], ['Department', 'department', 'Department or research group'], ['Degree program', 'degreeProgram', 'Program or qualification'], ['Major / Specialization', 'specialization', 'Area of specialization'], ['Academic level', 'academicLevel', 'Student, researcher, faculty, independent researcher'],
    ].map(([label, key, placeholder]) => <ProfileField key={key} label={label} value={profile[key as keyof ResearcherProfileData] as string} maxLength={160} placeholder={placeholder} onChange={(value) => update(key as keyof ResearcherProfileData, value as never)}/>)}<ProfileField label="Enrollment year" value={profile.enrollmentYear?.toString()||''} type="number" placeholder="e.g. 2023" onChange={(value) => update('enrollmentYear', value ? Number(value) : null)}/><ProfileField label="Expected graduation year" value={profile.expectedGraduationYear?.toString()||''} type="number" placeholder="e.g. 2027" onChange={(value) => update('expectedGraduationYear', value ? Number(value) : null)}/></div></section>}
    {!loading&&tab === 'research'&&<section className="research-profile-form-panel"><div className="research-profile-panel-heading"><div><span className="research-profile-eyebrow">RESEARCH IDENTITY</span><h2>Define your research direction</h2><p>Keep these details specific. They help you maintain a coherent academic profile.</p></div></div><div className="research-profile-form-grid"><ProfileField label="Primary research domain" value={profile.researchDomain} maxLength={160} placeholder="e.g. Artificial intelligence" onChange={(value) => update('researchDomain', value)}/><div className="research-profile-span-2"><TagEditor label="Research interests" value={profile.researchInterests} onChange={(value) => update('researchInterests', value)} placeholder="Add a research topic"/></div><div className="research-profile-span-2"><TagEditor label="Research keywords" value={profile.researchKeywords} onChange={(value) => update('researchKeywords', value)} placeholder="Add an academic keyword"/></div><div className="research-profile-span-2"><TagEditor label="Research methodologies" value={profile.researchMethodologies} onChange={(value) => update('researchMethodologies', value)} placeholder="Experimental, qualitative, mixed methods…"/></div><div className="research-profile-span-2"><ProfileTextarea label="Current research focus" value={profile.currentResearchFocus} maxLength={2000} placeholder="Describe the problem, question, or direction you are working on." onChange={(value) => update('currentResearchFocus', value)}/></div><div className="research-profile-span-2"><TagEditor label="Research objectives" value={profile.researchObjectives} onChange={(value) => update('researchObjectives', value)} placeholder="Add an objective"/></div></div></section>}
    {!loading&&tab === 'connections'&&<section className="research-profile-form-panel"><div className="research-profile-panel-heading"><div><span className="research-profile-eyebrow">ACADEMIC CONNECTIONS</span><h2>Professional links</h2><p>Links are displayed as external references. They do not grant ResearchLens access to private accounts.</p></div></div><div className="research-profile-form-grid">{([
      ['Google Scholar', 'googleScholar'], ['ORCID', 'orcid'], ['ResearchGate', 'researchGate'], ['Institutional profile', 'institutionalProfile'], ['GitHub', 'github'], ['Personal website', 'personalWebsite'],
    ] as const).map(([label, key]) => <AcademicConnectionField key={key} label={label} value={profile.academicLinks[key]} onChange={(value) => setAcademicLink(key, value)}/>)}</div><div className="research-profile-link-preview">{Object.entries(profile.academicLinks).filter(([, url]) => url).map(([key, url]) => <a key={key} href={url} target="_blank" rel="noreferrer"><Link2 size={15}/><span>{key.replace(/([A-Z])/g, ' $1')}</span><ArrowUpRight size={13}/></a>)}</div></section>}
    {!loading&&tab === 'preferences'&&<section className="research-profile-form-panel"><div className="research-profile-panel-heading"><div><span className="research-profile-eyebrow">PROFILE PREFERENCES</span><h2>Research defaults</h2><p>Choose defaults for this workspace. Appearance and typography controls remain in the existing settings page.</p></div></div><div className="research-profile-form-grid"><label className="research-profile-field"><span className="research-profile-label">Default citation style</span><select value={profile.profilePreferences.citationStyle} onChange={(event) => setPreference('citationStyle', event.target.value as ProfilePreferences['citationStyle'])}>{['APA','IEEE','MLA','Chicago'].map((item) => <option key={item}>{item}</option>)}</select></label><label className="research-profile-field"><span className="research-profile-label">Paper-reading layout</span><select value={profile.profilePreferences.readingLayout} onChange={(event) => setPreference('readingLayout', event.target.value as ProfilePreferences['readingLayout'])}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label><label className="research-profile-field"><span className="research-profile-label">AI response preference</span><select value={profile.profilePreferences.aiResponseStyle} onChange={(event) => setPreference('aiResponseStyle', event.target.value as ProfilePreferences['aiResponseStyle'])}><option value="balanced">Balanced</option><option value="concise">Concise</option><option value="detailed">Detailed</option></select></label><label className="research-profile-toggle"><span><Bell size={17}/><span><strong>Research release notifications</strong><small>Receive new-release alerts in this workspace.</small></span></span><input type="checkbox" checked={profile.profilePreferences.researchNotifications} onChange={(event) => setPreference('researchNotifications', event.target.checked)}/></label><div className="research-profile-preference-links"><div><Palette size={17}/><span><strong>Appearance & typography</strong><small>Manage display theme and reading font.</small></span><button type="button" onClick={() => navigate('Appearance')}>Open settings <ArrowUpRight size={13}/></button></div><label><span><Building2 size={17}/><span><strong>Default workspace</strong><small>Your current profile is saved to this workspace.</small></span></span><select aria-label="Switch workspace" value={workspaces.find((item) => item.name === workspaceName)?._id||''} onChange={(event) => { const selected = workspaces.find((item) => item._id === event.target.value); if (selected&&selected.name!==workspaceName) { if(dirty&&!window.confirm('You have unsaved profile changes. Discard them and switch workspaces?')) { event.currentTarget.value=workspaces.find((item)=>item.name===workspaceName)?._id||''; return; } if(dirty)onCancel(); onSwitchWorkspace(selected._id); } }}><option value="">{workspaceName || 'Current workspace'}</option>{workspaces.filter((item) => item.name !== workspaceName).map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label></div></div><div className="research-profile-note"><Check size={15}/> Preferences are saved with this workspace profile.</div></section>}
  </section>;
}
