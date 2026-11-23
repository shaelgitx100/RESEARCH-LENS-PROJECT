import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, ClipboardList, Copy, FileSearch, Lightbulb, LoaderCircle, Plus, Save, Search, Sparkles, Trash2, WandSparkles, X } from 'lucide-react';
import './research-questions.css';

type Project = { _id: string; title: string; topic?: string; description?: string; objectives?: string | string[] };
type Publication = { id: string; title: string; authors: string[]; year?: number; venue: string; doi: string; url: string; abstract: string; findings: string; limitations: string; futureWork: string; researchObjective: string };
type EvidenceContext = { project: { id: string; title: string; topic: string; problem: string; objectives: string }; gaps: { id: string; title: string; description: string; category: string }[]; publications: Publication[] };
type Question = { _id: string; projectId?: string; question: string; researchObjective?: string; relatedGapId?: string; supportingPaperIds?: string[]; motivation?: string; proposedMethodology?: string; status: 'draft' | 'saved' | 'archived' | string; origin?: 'researcher' | 'gemini'; createdAt?: string; updatedAt?: string };
type AiResult = { title: string; summary: string; sections: { heading: string; content: string }[]; recommendations: string[]; limitations: string[]; confidence: string };
type Props = { projects: Project[]; activeProjectId?: string; questions: Question[]; headers: Record<string, string>; onQuestionsChange: React.Dispatch<React.SetStateAction<any[]>>; onProjectChange: (id: string) => void; onNotify: (message: string) => void; onOpenProjects: () => void };

const blankForm = { question: '', researchObjective: '', relatedGapId: '', supportingPaperIds: [] as string[], motivation: '', proposedMethodology: '', status: 'draft' as 'draft' | 'saved', origin: 'researcher' as 'researcher' | 'gemini' };
const responseMessage = async (response: Response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`); return body; };
const idOf = (question: Question) => String(question._id);

export default function ResearchQuestionsWorkspace({ projects, activeProjectId, questions, headers, onQuestionsChange, onProjectChange, onNotify, onOpenProjects }: Props) {
  const [projectId, setProjectId] = useState(activeProjectId || projects[0]?._id || '');
  const [evidence, setEvidence] = useState<EvidenceContext | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<AiResult | null>(null);
  const [aiAction, setAiAction] = useState('');
  const [aiCandidate, setAiCandidate] = useState<number | null>(null);
  const [form, setForm] = useState(blankForm);
  const [editingId, setEditingId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [savedSearch, setSavedSearch] = useState('');
  const [savedFilter, setSavedFilter] = useState('all');
  const [selectedCompare, setSelectedCompare] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);
  const headersKey = JSON.stringify(headers);
  const currentProject = projects.find(project => String(project._id) === String(projectId));
  const objectives = useMemo(() => {
    const value = evidence?.project.objectives || currentProject?.objectives || '';
    return (Array.isArray(value) ? value : String(value).split(/[\n;]+/)).map(item => item.trim()).filter(Boolean);
  }, [evidence, currentProject]);
  const projectQuestions = useMemo(() => questions.filter(question => String(question.projectId || '') === String(projectId)), [questions, projectId]);
  const unassignedQuestions = useMemo(() => questions.filter(question => !question.projectId), [questions]);
  const selectedQuestion = questions.find(question => idOf(question) === selectedId) || null;
  const visibleQuestions = projectQuestions.filter(question => {
    const matchesStatus = savedFilter === 'all' || (savedFilter === 'drafts' ? question.status === 'draft' : question.status === 'saved');
    return matchesStatus && question.question.toLowerCase().includes(savedSearch.trim().toLowerCase());
  });
  const supportingPublications = evidence?.publications.filter(paper => selectedQuestion?.supportingPaperIds?.includes(paper.id)) || [];
  const selectedGap = evidence?.gaps.find(gap => gap.id === selectedQuestion?.relatedGapId);
  const comparedQuestions = projectQuestions.filter(question => selectedCompare.includes(idOf(question)));

  useEffect(() => { if (activeProjectId && projects.some(project => String(project._id) === String(activeProjectId))) setProjectId(activeProjectId); }, [activeProjectId, projects]);
  useEffect(() => {
    if (!projectId) { setEvidence(null); return; }
    let active = true;
    setLoading(true); setLoadError(''); setEvidence(null); setAiResult(null); setAiError(''); setAiCandidate(null); setEditingId(''); setSelectedId(''); setSelectedCompare([]); setForm(blankForm);
    Promise.all([
      fetch(`/api/questions/context?projectId=${encodeURIComponent(projectId)}`, { headers }).then(responseMessage),
      fetch(`/api/questions?projectId=${encodeURIComponent(projectId)}`, { headers }).then(responseMessage),
    ]).then(([context, result]) => {
      if (!active) return;
      setEvidence(context);
      onQuestionsChange(current => {
        const refreshed = [...(result.items || []), ...(result.unassigned || [])] as Question[];
        const refreshedIds = new Set(refreshed.map(idOf));
        return [...current.filter(question => String(question.projectId || '') !== String(projectId) && !refreshedIds.has(idOf(question))), ...refreshed];
      });
    }).catch(error => { if (active) setLoadError(error.message || 'Could not load project evidence.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId, headersKey, onQuestionsChange, reloadVersion]);

  const runAi = async (action: 'generate' | 'evaluate' | 'refine' | 'compare') => {
    if (!projectId) return;
    const questionText = form.question.trim() || selectedQuestion?.question || '';
    if (action !== 'generate' && action !== 'compare' && !questionText) { setAiError('Add or select a question before asking Gemini to review it.'); return; }
    if (action === 'compare' && selectedCompare.length < 2) { setAiError('Select at least two saved questions to compare.'); return; }
    setAiBusy(true); setAiError(''); setAiResult(null); setAiCandidate(null); setAiAction(action);
    try {
      const result = await responseMessage(await fetch('/api/questions/ai', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, action, ...(questionText && action !== 'generate' && action !== 'compare' ? { question: questionText } : {}), ...(action === 'compare' ? { questionIds: selectedCompare } : {}) }) }));
      setAiResult(result.result as AiResult);
    } catch (error) { setAiError(error instanceof Error ? error.message : 'Gemini could not complete this request.'); }
    finally { setAiBusy(false); }
  };
  const refreshQuestions = async () => {
    const result = await responseMessage(await fetch(`/api/questions?projectId=${encodeURIComponent(projectId)}`, { headers }));
    onQuestionsChange(current => {
      const refreshed = [...(result.items || []), ...(result.unassigned || [])] as Question[];
      const refreshedIds = new Set(refreshed.map(idOf));
      return [...current.filter(question => String(question.projectId || '') !== String(projectId) && !refreshedIds.has(idOf(question))), ...refreshed];
    });
  };
  const assignLegacyQuestion = async (question: Question) => {
    try {
      await responseMessage(await fetch(`/api/questions/${encodeURIComponent(idOf(question))}`, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, status: 'draft' }) }));
      await refreshQuestions();
      onNotify('Legacy question assigned to this project as a draft.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not assign this question.'); }
  };
  const saveQuestion = async (status: 'draft' | 'saved' = form.status) => {
    if (!projectId || form.question.trim().length < 10) { setNotice('Write a complete research question of at least 10 characters.'); return; }
    setSaving(true); setNotice('');
    const payload = { projectId, question: form.question.trim(), researchObjective: form.researchObjective || undefined, relatedGapId: form.relatedGapId || undefined, supportingPaperIds: form.supportingPaperIds, motivation: form.motivation.trim() || undefined, proposedMethodology: form.proposedMethodology.trim() || undefined, status, origin: form.origin };
    try {
      const path = editingId ? `/api/questions/${encodeURIComponent(editingId)}` : '/api/questions';
      const updatePayload = { ...(!selectedQuestion?.projectId ? { projectId } : {}), question: payload.question, researchObjective: form.researchObjective || null, relatedGapId: form.relatedGapId || null, supportingPaperIds: payload.supportingPaperIds, motivation: form.motivation.trim() || null, proposedMethodology: form.proposedMethodology.trim() || null, status };
      await responseMessage(await fetch(path, { method: editingId ? 'PATCH' : 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(editingId ? updatePayload : payload) }));
      await refreshQuestions(); setEditingId(''); setSelectedId(''); setForm(blankForm); setNotice(''); onNotify(status === 'saved' ? 'Question saved to this project.' : 'Draft saved.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save the research question.'); }
    finally { setSaving(false); }
  };
  const editQuestion = (question: Question) => {
    setSelectedId(idOf(question)); setEditingId(idOf(question)); setForm({ question: question.question || '', researchObjective: question.researchObjective || '', relatedGapId: question.relatedGapId || '', supportingPaperIds: question.supportingPaperIds || [], motivation: question.motivation || '', proposedMethodology: question.proposedMethodology || '', status: question.status === 'saved' ? 'saved' : 'draft', origin: question.origin || 'researcher' }); setNotice('');
  };
  const deleteQuestion = async (question: Question) => {
    if (!window.confirm('Delete this research question? This cannot be undone.')) return;
    try { await responseMessage(await fetch(`/api/questions/${encodeURIComponent(idOf(question))}`, { method: 'DELETE', headers })); await refreshQuestions(); if (selectedId === idOf(question)) setSelectedId(''); if (editingId === idOf(question)) { setEditingId(''); setForm(blankForm); } onNotify('Question deleted.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Could not delete the question.'); }
  };
  const duplicateQuestion = async (question: Question) => {
    try { await responseMessage(await fetch('/api/questions', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, question: `${question.question} (copy)`, researchObjective: question.researchObjective, relatedGapId: question.relatedGapId, supportingPaperIds: question.supportingPaperIds || [], motivation: question.motivation, proposedMethodology: question.proposedMethodology, status: 'draft', origin: 'researcher' }) })); await refreshQuestions(); onNotify('Question duplicated as a draft.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Could not duplicate the question.'); }
  };
  const selectCandidate = (candidate: string, index: number) => { setForm({ ...blankForm, question: candidate.replace(/^\s*(?:Q\d+[.:)]?\s*)/, ''), origin: 'gemini' }); setEditingId(''); setAiCandidate(index); setNotice('Review and edit this Gemini proposal before saving it.'); };
  const toggleCompare = (id: string) => setSelectedCompare(current => current.includes(id) ? current.filter(item => item !== id) : current.length < 6 ? [...current, id] : current);

  if (!projects.length) return <div className="rq-workspace"><header className="rq-heading"><div><div className="rq-eyebrow">RESEARCH WORKSPACE <span>/</span> QUESTION DESIGN</div><h1>Research Questions<span>.</span></h1><p>Transform research opportunities into focused, evidence-grounded questions.</p></div></header><section className="rq-empty"><ClipboardList size={25}/><h2>Start with a research project</h2><p>Questions need a project topic and evidence context. Create or open a project to begin.</p><button className="button primary" onClick={onOpenProjects}>Open research projects</button></section></div>;

  return <div className="rq-workspace">
    <header className="rq-heading"><div><div className="rq-eyebrow">RESEARCH WORKSPACE <span>/</span> QUESTION DESIGN</div><h1>Research Questions<span>.</span></h1><p>Transform research opportunities into focused, evidence-grounded questions.</p></div>
      {projects.length > 1 && <label className="rq-project-select"><span>Current project</span><span className="rq-select-wrap"><select value={projectId} onChange={event => { setProjectId(event.target.value); onProjectChange(event.target.value); }} aria-label="Select research project">{projects.map(project => <option key={project._id} value={project._id}>{project.title}</option>)}</select><ChevronDown size={15}/></span></label>}
    </header>
    {loadError && <div className="rq-alert" role="alert">{loadError}<button onClick={() => setReloadVersion(value => value + 1)} type="button">Retry</button></div>}
    <div className="rq-layout">
      <section className="rq-column rq-evidence-column">
        <article className="rq-card rq-evidence-card">
          <div className="rq-card-heading"><div><span className="rq-kicker"><FileSearch size={14}/> CURRENT PROJECT EVIDENCE</span><h2>{currentProject?.title || 'Project context'}</h2></div><span className="rq-evidence-count">{evidence?.publications.length || 0} sources</span></div>
          {loading ? <div className="rq-skeleton"><i/><i/><i/></div> : evidence ? <>
            <div className="rq-context-item"><strong>Research topic</strong><p>{evidence.project.topic || 'No topic has been added to this project.'}</p></div>
            <div className="rq-context-item"><strong>Research problem</strong><p>{evidence.project.problem || 'No problem statement is available yet.'}</p></div>
            <div className="rq-context-item"><strong>Objectives</strong>{objectives.length ? <ul>{objectives.map((objective, index) => <li key={`${objective}-${index}`}>{objective}</li>)}</ul> : <p>No objectives have been added yet.</p>}</div>
            <div className="rq-evidence-subhead"><Lightbulb size={15}/><strong>Identified research gaps</strong></div>
            {evidence.gaps.length ? <div className="rq-gap-list">{evidence.gaps.slice(0, 4).map(gap => <button key={gap.id} className="rq-gap-chip" onClick={() => setForm(value => ({ ...value, relatedGapId: gap.id }))}><strong>{gap.title}</strong><span>{gap.description}</span></button>)}</div> : <p className="rq-muted-note">No project gaps saved yet. Questions can still be drafted from the available topic and literature.</p>}
            <div className="rq-evidence-subhead"><BookOpen size={15}/><strong>Literature findings</strong><span>{evidence.publications.length} publications</span></div>
            {evidence.publications.length ? <div className="rq-publication-list">{evidence.publications.slice(0, 5).map(paper => <article key={paper.id} className="rq-publication"><strong>{paper.title}</strong><small>{paper.authors.slice(0, 3).join(', ') || 'Authors unavailable'}{paper.year ? ` · ${paper.year}` : ''}{paper.venue ? ` · ${paper.venue}` : ''}</small>{paper.findings && <p><b>Finding:</b> {paper.findings}</p>}{paper.limitations && <p><b>Limitation:</b> {paper.limitations}</p>}{!paper.findings && paper.abstract && <p>{paper.abstract}</p>}<label><input type="checkbox" checked={form.supportingPaperIds.includes(paper.id)} disabled={!form.supportingPaperIds.includes(paper.id) && form.supportingPaperIds.length >= 20} onChange={() => setForm(value => ({ ...value, supportingPaperIds: value.supportingPaperIds.includes(paper.id) ? value.supportingPaperIds.filter(id => id !== paper.id) : [...value.supportingPaperIds, paper.id] }))}/><span>Link as supporting source</span></label></article>)}</div> : <p className="rq-muted-note">Add publications to this project to ground questions in literature.</p>}
            {!evidence.project.topic && !evidence.project.problem && objectives.length === 0 && evidence.gaps.length === 0 && evidence.publications.length === 0 && <div className="rq-missing-context">Project evidence is missing. Add a topic, objectives, research gap, or publications before generating grounded suggestions.</div>}
          </> : null}
        </article>
        <article className="rq-card rq-builder-card">
          <div className="rq-card-heading"><div><span className="rq-kicker"><ClipboardList size={14}/> QUESTION BUILDER</span><h2>{editingId ? 'Edit question' : 'Draft a research question'}</h2></div>{editingId && <button className="rq-icon-button" aria-label="Cancel editing" onClick={() => { setEditingId(''); setForm(blankForm); }}><X size={16}/></button>}</div>
          <label className="rq-field"><span>Question text</span><textarea value={form.question} maxLength={2000} onChange={event => setForm(value => ({ ...value, question: event.target.value }))} placeholder="What relationship, mechanism, or outcome will your study investigate?"/><small>{form.question.length}/2000 characters</small></label>
          <div className="rq-form-grid"><label className="rq-field"><span>Research objective</span><select value={form.researchObjective} onChange={event => setForm(value => ({ ...value, researchObjective: event.target.value }))}><option value="">Select an objective (optional)</option>{objectives.map((objective, index) => <option key={`${objective}-${index}`} value={objective}>{objective}</option>)}{form.researchObjective && !objectives.includes(form.researchObjective) && <option value={form.researchObjective}>{form.researchObjective}</option>}</select></label>
            <label className="rq-field"><span>Related research gap</span><select value={form.relatedGapId} onChange={event => setForm(value => ({ ...value, relatedGapId: event.target.value }))}><option value="">No linked gap</option>{evidence?.gaps.map(gap => <option key={gap.id} value={gap.id}>{gap.title}</option>)}</select></label></div>
          <div className="rq-form-grid"><label className="rq-field"><span>Question state</span><select value={form.status} onChange={event => setForm(value => ({ ...value, status: event.target.value as 'draft' | 'saved' }))}><option value="draft">Draft</option><option value="saved">Saved · researcher approved</option></select></label>
            <label className="rq-field"><span>Researcher rationale <small>optional</small></span><input value={form.motivation} maxLength={5000} onChange={event => setForm(value => ({ ...value, motivation: event.target.value }))} placeholder="Why does this question matter?"/></label></div>
          <label className="rq-field"><span>Potential approach <small>optional</small></span><textarea rows={2} value={form.proposedMethodology} maxLength={5000} onChange={event => setForm(value => ({ ...value, proposedMethodology: event.target.value }))} placeholder="Add a possible method or dataset to consider."/></label>
          {form.origin === 'gemini' && <div className="rq-ai-provenance"><Sparkles size={14}/> Gemini-generated proposal · edit and approve before saving.</div>}
          {notice && <div className="rq-inline-note" role="status">{notice}</div>}
          <div className="rq-builder-actions"><button className="button secondary" onClick={() => void saveQuestion('draft')} disabled={saving}><Save size={14}/>{saving ? 'Saving…' : 'Save draft'}</button><button className="button primary" onClick={() => void saveQuestion('saved')} disabled={saving}><Check size={14}/>{saving ? 'Saving…' : 'Approve & save'}</button></div>
        </article>
      </section>

      <section className="rq-column rq-ai-column">
        <article className="rq-card rq-tools-card"><div className="rq-card-heading"><div><span className="rq-kicker"><Sparkles size={14}/> GEMINI RESEARCH TOOLS</span><h2>Research assistant</h2></div><span className="rq-provider-pill">Google Gemini</span></div><p className="rq-intro">Use your project’s supplied objectives, gaps, and saved literature. Every result is an interpretation or proposal for researcher review.</p>
          <div className="rq-tool-grid"><button onClick={() => void runAi('generate')} disabled={aiBusy || loading}><WandSparkles size={16}/><span><strong>Generate questions</strong><small>Explore evidence-linked alternatives</small></span></button><button onClick={() => void runAi('evaluate')} disabled={aiBusy || loading}><FileSearch size={16}/><span><strong>Evaluate question</strong><small>Review clarity and feasibility</small></span></button><button onClick={() => void runAi('refine')} disabled={aiBusy || loading}><Sparkles size={16}/><span><strong>Refine question</strong><small>Improve scope and wording</small></span></button><button onClick={() => void runAi('compare')} disabled={aiBusy || loading}><ClipboardList size={16}/><span><strong>Compare questions</strong><small>Compare selected saved items</small></span></button></div>
          {aiBusy && <div className="rq-ai-loading" role="status"><LoaderCircle size={17}/><span>Gemini is reviewing project evidence…</span></div>}
          {aiError && <div className="rq-alert" role="alert">{aiError}</div>}
          {aiResult && <div className="rq-ai-result" aria-live="polite"><div className="rq-ai-result-head"><div><span className="rq-kicker">{aiAction.toUpperCase()} · GEMINI INTERPRETATION</span><h3>{aiResult.title}</h3></div><button className="rq-icon-button" aria-label="Dismiss Gemini result" onClick={() => { setAiResult(null); setAiCandidate(null); }}><X size={15}/></button></div><p>{aiResult.summary}</p>
            {aiAction === 'generate' && aiResult.recommendations.length > 0 && <div className="rq-candidates"><strong>Editable candidate questions</strong>{aiResult.recommendations.map((candidate, index) => <article key={`${index}-${candidate}`} className={aiCandidate === index ? 'is-selected' : ''}><span>{String(index + 1).padStart(2, '0')}</span><p>{candidate}</p><button onClick={() => selectCandidate(candidate, index)}><Plus size={13}/> Edit this proposal</button></article>)}</div>}
            {aiResult.sections.map((section, index) => <section className="rq-ai-section" key={`${section.heading}-${index}`}><h4>{section.heading}</h4><p>{section.content}</p></section>)}
            {aiAction !== 'generate' && aiResult.recommendations.map((recommendation, index) => <div className="rq-ai-recommendation" key={`${index}-${recommendation}`}><span>Recommendation</span><p>{recommendation}</p>{aiAction === 'refine' && index === 0 && <button onClick={() => { setForm(value => ({ ...value, question: recommendation.replace(/^\s*(?:Q\d+[.:)]?\s*)/, ''), origin: 'gemini' })); setEditingId(''); setAiCandidate(index); }}><Check size={13}/> Review in question builder</button>}</div>)}
            {aiResult.limitations.length > 0 && <div className="rq-ai-limits"><strong>Interpretation limits</strong><ul>{aiResult.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
            <div className="rq-source-label">Source-supported context is shown in the evidence panel. Gemini recommendations are interpretations and are not saved until you approve them.</div>
          </div>}
          {!aiResult && <div className="rq-ai-empty"><Sparkles size={17}/><span>Choose a tool to work from this project’s evidence. Generated suggestions stay editable until you save them.</span></div>}
        </article>
        <article className="rq-card rq-trace-card"><div className="rq-card-heading"><div><span className="rq-kicker"><BookOpen size={14}/> QUESTION EVIDENCE MAP</span><h2>{selectedQuestion ? 'Supporting trace' : 'Select a saved question'}</h2></div></div>
          {selectedQuestion ? <><div className="rq-trace-question"><span className={`rq-status ${selectedQuestion.status}`}>{selectedQuestion.status}</span><p>{selectedQuestion.question}</p></div>{selectedQuestion.researchObjective && <div className="rq-trace-item"><strong>Research objective</strong><p>{selectedQuestion.researchObjective}</p></div>}{selectedGap && <div className="rq-trace-item"><strong>Associated gap · source record</strong><p>{selectedGap.title}</p><small>{selectedGap.description}</small></div>}{supportingPublications.length ? supportingPublications.map(paper => <div key={paper.id} className="rq-trace-item"><strong>Publication · source record</strong><p>{paper.title}</p><small>{paper.authors.join(', ')}{paper.year ? ` · ${paper.year}` : ''}{paper.doi ? ` · DOI: ${paper.doi}` : ''}</small>{paper.findings && <blockquote><b>Reported finding:</b> {paper.findings}</blockquote>}{paper.limitations && <blockquote><b>Reported limitation:</b> {paper.limitations}</blockquote>}</div>) : <p className="rq-muted-note">No publication references are linked to this question yet.</p>}<div className="rq-source-label">Publication details and reported findings come from saved project records. Gemini interpretations are labeled separately.</div></> : <p className="rq-muted-note">Choose a saved question to inspect its linked objectives, gaps, and publications.</p>}
        </article>
      </section>

      <aside className="rq-column rq-saved-column"><article className="rq-card rq-saved-card"><div className="rq-card-heading"><div><span className="rq-kicker"><ClipboardList size={14}/> YOUR QUESTION LIBRARY</span><h2>Saved & drafts</h2></div><span className="rq-evidence-count">{projectQuestions.length}</span></div>
        {unassignedQuestions.length > 0 && <section className="rq-unassigned" aria-label="Unassigned legacy questions"><div><strong>Unassigned workspace questions</strong><small>These older questions have no project link. Assign one to add it to this project and preserve its saved evidence links.</small></div>{unassignedQuestions.map(question => <article key={idOf(question)}><button className="rq-question-open" onClick={() => setSelectedId(idOf(question))}><span className="rq-row-copy"><span className={`rq-status ${question.status}`}>{question.status}</span><strong>{question.question}</strong><small>Created {question.createdAt ? new Date(question.createdAt).toLocaleDateString() : 'date unavailable'}</small></span></button><div className="rq-legacy-actions"><button className="rq-assign-button" onClick={() => editQuestion(question)}>Review & assign</button><button className="rq-legacy-delete" onClick={() => void deleteQuestion(question)}>Delete</button></div></article>)}</section>}
        <label className="rq-search"><Search size={15}/><input value={savedSearch} onChange={event => setSavedSearch(event.target.value)} placeholder="Search questions" aria-label="Search saved questions"/></label>
        <div className="rq-filter-tabs" role="group" aria-label="Filter questions">{[['all', 'All'], ['drafts', 'Drafts'], ['saved', 'Saved']].map(([key, label]) => <button key={key} className={savedFilter === key ? 'active' : ''} onClick={() => setSavedFilter(key)}>{label}</button>)}</div>
        {visibleQuestions.length ? <div className="rq-question-list">{visibleQuestions.map((question, index) => <article key={idOf(question)} className={`rq-question-row ${selectedId === idOf(question) ? 'selected' : ''}`}><button className="rq-question-open" onClick={() => setSelectedId(idOf(question))}><span className="rq-row-number">{String(index + 1).padStart(2, '0')}</span><span className="rq-row-copy"><span className={`rq-status ${question.status}`}>{question.status}</span><strong>{question.question}</strong>{question.researchObjective && <small>Objective · {question.researchObjective}</small>}<small>Project · {currentProject?.title || 'Current project'}{question.supportingPaperIds?.length ? ` · ${question.supportingPaperIds.length} source${question.supportingPaperIds.length === 1 ? '' : 's'}` : ''}</small><small>Created {question.createdAt ? new Date(question.createdAt).toLocaleDateString() : 'date unavailable'} · Updated {question.updatedAt ? new Date(question.updatedAt).toLocaleDateString() : 'date unavailable'}</small></span></button><label className="rq-compare-check" title="Select for comparison"><input type="checkbox" checked={selectedCompare.includes(idOf(question))} onChange={() => toggleCompare(idOf(question))} aria-label={`Compare question ${index + 1}`}/></label><div className="rq-row-actions"><button aria-label="Edit question" onClick={() => editQuestion(question)}><FileSearch size={14}/></button><button aria-label="Duplicate question" onClick={() => void duplicateQuestion(question)}><Copy size={14}/></button><button aria-label="Delete question" onClick={() => void deleteQuestion(question)}><Trash2 size={14}/></button></div></article>)}</div> : <div className="rq-saved-empty"><ClipboardList size={20}/><strong>{savedSearch ? 'No matching questions' : 'No questions saved yet'}</strong><span>Write a question or generate a proposal, then save it here.</span></div>}
        {selectedCompare.length > 0 && <div className="rq-compare-bar"><span>{selectedCompare.length} selected · up to 6</span><button onClick={() => void runAi('compare')} disabled={aiBusy || selectedCompare.length < 2}>Compare with Gemini</button><button aria-label="Clear selected comparisons" onClick={() => setSelectedCompare([])}><X size={14}/></button></div>}
      </article><div className="rq-review-note"><Sparkles size={14}/><span>Gemini proposals are suggestions. Researcher review is required before they become saved questions.</span></div></aside>
    </div>
  </div>;
}
