import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Library, Search, Sparkles, X } from 'lucide-react';

type Feature = 'paper-summary' | 'methodology' | 'literature-review' | 'research-gap' | 'research-questions' | 'hypothesis' | 'research-proposal' | 'citation-analysis' | 'pdf-analysis' | 'research-assistant';
type Result = { title: string; summary: string; sections: { heading: string; content: string }[]; recommendations: string[]; evidence: { claim: string; quote: string; sourceLocation: string }[]; confidence: string; limitations: string[] };
type LibraryPaper = { _id?: string; title: string; authors?: string[]; publicationYear?: number; venue?: string; abstract?: string; source?: string };
const features: { id: Feature; label: string }[] = [
  { id: 'paper-summary', label: 'Paper summary' }, { id: 'methodology', label: 'Methodology analysis' },
  { id: 'literature-review', label: 'Literature review' }, { id: 'research-gap', label: 'Research gaps' },
  { id: 'research-questions', label: 'Research questions' }, { id: 'hypothesis', label: 'Hypothesis development' },
  { id: 'research-proposal', label: 'Research proposal' }, { id: 'citation-analysis', label: 'Citation analysis' },
  { id: 'pdf-analysis', label: 'PDF analysis' }, { id: 'research-assistant', label: 'Research assistant' },
];

export default function AiResearchWorkbench({ paperId, projectId, initialFeature = 'paper-summary', headers, libraryPapers = [], onGapSaved }: { paperId?: string; projectId?: string; initialFeature?: Feature; headers: Record<string, string>; libraryPapers?: LibraryPaper[]; onGapSaved?: (gap: any) => void }) {
  const [feature, setFeature] = useState<Feature>(initialFeature);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [paperSearch, setPaperSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionStart, setMentionStart] = useState<number | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [savingGap, setSavingGap] = useState(false);
  const [savedGap, setSavedGap] = useState(false);
  useEffect(() => { setResult(null); setSavedGap(false); }, [projectId]);
  const matchingPapers = libraryPapers.filter((paper) => {
    const query = paperSearch.trim().toLowerCase();
    return paper._id && (!query || `${paper.title} ${paper.authors?.join(' ') || ''} ${paper.venue || ''}`.toLowerCase().includes(query));
  }).slice(0, 100);
  const selectedPapers = libraryPapers.filter((paper) => paper._id && selectedPaperIds.includes(paper._id));
  const mentionMatches = libraryPapers.filter((paper) => {
    const query = mentionQuery.trim().toLowerCase();
    return paper._id && (!query || `${paper.title} ${paper.authors?.join(' ') || ''} ${paper.venue || ''} ${paper.source || ''}`.toLowerCase().includes(query));
  });
  const updatePrompt = (value: string, cursor: number) => {
    setPrompt(value); setResult(null); setSavedGap(false);
    const beforeCursor = value.slice(0, cursor);
    const match = /(?:^|\s)@([^@\n]*)$/.exec(beforeCursor);
    if (match) {
      setMentionStart(match.index + match[0].lastIndexOf('@'));
      setMentionQuery(match[1]);
      setMentionOpen(true);
    } else {
      setMentionOpen(false); setMentionQuery(''); setMentionStart(null);
    }
  };
  const attachMentionedPaper = (paper: LibraryPaper) => {
    const textarea = promptRef.current;
    const cursor = textarea?.selectionStart ?? prompt.length;
    const end = textarea?.selectionEnd ?? cursor;
    const start = mentionStart ?? cursor;
    const mention = `@${paper.title}`;
    const nextPrompt = `${prompt.slice(0, start)}${mention} ${prompt.slice(end)}`;
    setPrompt(nextPrompt); setResult(null); setSavedGap(false);
    setSelectedPaperIds((current) => current.includes(String(paper._id)) ? current : [...current, String(paper._id)]);
    setMentionOpen(false); setMentionQuery(''); setMentionStart(null);
    requestAnimationFrame(() => {
      if (!textarea) return;
      const nextCursor = start + mention.length + 1;
      textarea.focus(); textarea.setSelectionRange(nextCursor, nextCursor);
    });
  };
  const togglePaper = (paperId: string) => {
    setResult(null); setSavedGap(false);
    setSelectedPaperIds((current) => current.includes(paperId)
      ? current.filter((id) => id !== paperId)
      : current.length < 20 ? [...current, paperId] : current);
  };
  const run = async () => {
    setBusy(true); setError(''); setResult(null); setSavedGap(false);
    try {
      const selectedSources = selectedPaperIds;
      const response = await fetch(`/api/ai/features/${feature}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(paperId ? { paperId } : {}), ...(projectId ? { projectId } : {}), ...(selectedSources.length ? { paperIds: selectedSources } : {}), ...(prompt.trim() ? { topic: prompt.trim(), question: prompt.trim() } : {}) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || data?.message || `Request failed (${response.status}).`);
      setResult(data.result.result as Result);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'AI request failed.'); }
    finally { setBusy(false); }
  };
  const saveGapResult = async () => {
    if (!result || feature !== 'research-gap') return;
    setSavingGap(true); setError('');
    try {
      const response = await fetch('/api/research-gaps', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: result.title, description: result.summary, category: 'AI gap analysis', strength: result.confidence, ...(projectId ? { projectId } : {}), ...(selectedPaperIds.length ? { supportingPaperIds: selectedPaperIds } : {}), analysisResult: result }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || `Request failed (${response.status}).`);
      setSavedGap(true); onGapSaved?.(data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this gap analysis.'); }
    finally { setSavingGap(false); }
  };
  return <section className="panel ai-workbench">
    <h2>Research workbench</h2>
    <p>{feature === 'research-gap' ? 'Choose papers from your literature library to identify candidate gaps across the selected evidence. Outputs are saved to your account and require researcher review.' : 'Run focused research tasks on this saved paper or provide a topic. Outputs are saved to your account and require researcher review.'}</p>
    <div className="workbench-controls"><label>Research feature<select value={feature} onChange={(event) => { const next = event.target.value as Feature; setFeature(next); setResult(null); setSavedGap(false); if (next !== 'research-gap') setSelectedPaperIds([]); }}>{features.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      {feature === 'research-gap' && <div className="gap-library-picker">
        <div className="gap-library-picker-heading"><div><strong>Literature library sources</strong><small>Select up to 20 papers to ground this gap analysis.</small></div>
          <button type="button" className="button secondary" aria-expanded={pickerOpen} aria-controls="gap-library-menu" onClick={() => setPickerOpen((open) => !open)}><Library size={15}/>{pickerOpen ? 'Close library' : `Choose papers${selectedPaperIds.length ? ` · ${selectedPaperIds.length}` : ''}`}<ChevronDown size={14}/></button>
        </div>
        {selectedPapers.length > 0 && <div className="gap-selected-papers" aria-label="Selected source papers">{selectedPapers.map((paper) => <span className="gap-selected-paper" key={paper._id}>{paper.title}<button type="button" aria-label={`Remove ${paper.title} from gap analysis`} onClick={() => togglePaper(String(paper._id))}><X size={12}/></button></span>)}</div>}
        {pickerOpen && <div className="gap-library-menu" id="gap-library-menu">
          <label className="gap-library-search"><Search size={15}/><input aria-label="Search literature library papers" value={paperSearch} onChange={(event) => setPaperSearch(event.target.value)} placeholder="Search title, author, or venue"/></label>
          {libraryPapers.length === 0 ? <p className="gap-library-empty">Your literature library is empty. Save papers from Paper discovery or Recent releases first.</p>
            : matchingPapers.length === 0 ? <p className="gap-library-empty">No saved papers match that search.</p>
              : <div className="gap-library-options">{matchingPapers.map((paper) => {
                const id = String(paper._id);
                const checked = selectedPaperIds.includes(id);
                return <label className="gap-library-option" key={id}><input type="checkbox" checked={checked} disabled={!checked && selectedPaperIds.length >= 20} onChange={() => togglePaper(id)}/><span><strong>{paper.title}</strong><small>{paper.authors?.join(', ') || 'Authors unavailable'} · {paper.publicationYear || 'Year unavailable'} · {paper.venue || paper.source || 'Saved paper'}</small></span></label>;
              })}</div>}
        </div>}
        <small className="gap-library-scope">{selectedPaperIds.length ? 'Analysis will use only the selected library papers, plus the active project details.' : 'With no papers selected, analysis uses the active project’s available literature.'} Abstracts and extracted text are included when available.</small>
      </div>}
      <label className="workbench-prompt-label">Topic, question, or extra context<textarea ref={promptRef} value={prompt} onChange={(event) => updatePrompt(event.target.value, event.currentTarget.selectionStart)} onKeyDown={(event) => { if (event.key === 'Escape' && mentionOpen) { setMentionOpen(false); setMentionStart(null); } }} maxLength={4000} rows={3} placeholder="Type @ to attach a saved paper, or add a topic or question." /></label>
      {mentionOpen && <div className="workbench-mention-menu" role="listbox" aria-label="Saved papers to mention">
        <div className="workbench-mention-heading"><strong>{mentionQuery.trim() ? 'Matching saved papers' : 'Your saved papers'}</strong><span>{mentionMatches.length} {mentionMatches.length === 1 ? 'paper' : 'papers'}</span></div>
        {mentionMatches.length ? <div className="workbench-mention-options">{mentionMatches.map((paper) => {
          const id = String(paper._id);
          const attached = selectedPaperIds.includes(id);
          return <button type="button" role="option" aria-selected={attached} className="workbench-mention-option" key={id} onMouseDown={(event) => event.preventDefault()} onClick={() => attachMentionedPaper(paper)}>
            <span className="workbench-mention-at">@</span><span className="workbench-mention-copy"><strong>{paper.title}</strong><small>{paper.authors?.join(', ') || 'Authors unavailable'} · {paper.publicationYear || 'Year unavailable'} · {paper.venue || paper.source || 'Saved paper'}</small></span><span className="workbench-mention-state">{attached ? 'Attached' : 'Add'}</span>
          </button>;
        })}</div> : <p className="gap-library-empty">{libraryPapers.length ? 'No saved papers match that title.' : 'Your literature library is empty. Save papers to mention them here.'}</p>}
      </div>}
      {selectedPapers.length > 0 && <div className="workbench-attached-papers" aria-label="Attached saved papers"><span>Attached papers</span>{selectedPapers.map((paper) => <span className="workbench-attached-paper" key={paper._id}><Library size={12}/>{paper.title}<button type="button" aria-label={`Remove ${paper.title} attachment`} onClick={() => setSelectedPaperIds((current) => current.filter((id) => id !== paper._id))}><X size={12}/></button></span>)}</div>}
      <button className="button primary" onClick={() => void run()} disabled={busy || (!paperId && !projectId && !selectedPaperIds.length && !prompt.trim())}>{busy ? 'Working with Gemini…' : 'Run live analysis'} <Sparkles size={15}/></button></div>
    {error && <div className="alert" role="alert">{error}</div>}
    {result && <div className="ai-feature-result" aria-live="polite"><div className="ai-feature-title"><h3>{result.title}</h3><span>{result.confidence} confidence</span></div><p>{result.summary}</p>
      {result.sections.map((section, index) => <section key={`${section.heading}-${index}`}><h4>{section.heading}</h4><p>{section.content}</p></section>)}
      {result.recommendations.length > 0 && <section><h4>Recommendations</h4><ul>{result.recommendations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
      {result.evidence.length > 0 && <section><h4>Verified source evidence</h4>{result.evidence.map((item, index) => <blockquote key={index}><strong>{item.claim}</strong><br/>“{item.quote}”<small>{item.sourceLocation}</small></blockquote>)}</section>}
      {result.limitations.length > 0 && <section><h4>Limitations</h4><ul>{result.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
      {feature === 'research-gap' && <div className="gap-save-action">{savedGap ? <span role="status">Saved to your research gaps</span> : <button type="button" className="button primary" onClick={() => void saveGapResult()} disabled={savingGap}>{savingGap ? 'Saving result…' : 'Save gap results'}</button>}</div>}
    </div>}
  </section>;
}
