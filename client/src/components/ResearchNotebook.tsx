import { useEffect, useMemo, useRef, useState } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, BookOpen, Bold, Check, Clock3, Download, FileText, Italic, List, Printer, Quote, Sparkles } from 'lucide-react';
import type { LiteratureSynthesisHandoff, SynthesisAnalysis } from './literatureSynthesisTypes';

type NotebookSection = { id: string; title: string; content: string };
type Notebook = {
  sections: NotebookSection[];
  citationStyle: 'APA' | 'MLA' | 'Chicago';
  version: number;
  updatedAt?: string;
};
type NotebookPaper = {
  _id?: string;
  projectId?: string;
  title: string;
  authors?: string[];
  publicationYear?: number;
  venue?: string;
  doi?: string;
  publicationUrl?: string;
  abstract?: string;
  extractedText?: string;
};
type Props = {
  project: { _id: string; title: string; topic?: string; description?: string };
  papers: NotebookPaper[];
  headers: Record<string, string>;
  onDiscover: () => void;
  synthesisHandoff?: LiteratureSynthesisHandoff | null;
  onSynthesisHandoffConsumed?: () => void;
};
type ApiFailure = Error & { status?: number; payload?: any };

async function readResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: any;
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = {}; }
  if (!response.ok) {
    const error = new Error(payload.error || `Request failed (${response.status}).`) as ApiFailure;
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  if (!text.trim()) throw new Error('The server returned an empty notebook response.');
  return payload as T;
}

function surname(author?: string) {
  if (!author?.trim()) return 'Author unavailable';
  const value = author.trim();
  if (value.includes(',')) return value.split(',')[0].trim();
  return value.split(/\s+/).filter(Boolean).at(-1) || value;
}

function inTextCitation(paper: NotebookPaper, style: Notebook['citationStyle']) {
  const author = surname(paper.authors?.[0]);
  const year = paper.publicationYear || 'n.d.';
  if (style === 'MLA') return `(${author})`;
  if (style === 'Chicago') return `(${author} ${year})`;
  return `(${author}, ${year})`;
}

function bibliographyEntry(paper: NotebookPaper, style: Notebook['citationStyle']) {
  const authors = paper.authors?.length ? paper.authors.join(', ') : 'Author unavailable';
  const year = paper.publicationYear || 'n.d.';
  const venue = paper.venue ? ` ${paper.venue}.` : '';
  const identifier = paper.doi ? ` https://doi.org/${paper.doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')}` : paper.publicationUrl ? ` ${paper.publicationUrl}` : '';
  if (style === 'MLA') return `${authors}. "${paper.title}."${venue} ${paper.publicationYear || 'n.d.'}.${identifier}`.trim();
  if (style === 'Chicago') return `${authors}. "${paper.title}."${venue} ${year}.${identifier}`.trim();
  return `${authors} (${year}). ${paper.title}.${venue}${identifier}`.trim();
}

function safeSourceUrl(paper: NotebookPaper) {
  const value = paper.publicationUrl || (paper.doi ? `https://doi.org/${paper.doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')}` : '');
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch { return ''; }
}

function wordCount(value: string) {
  const plain = value.replace(/<[^>]*>/g, ' ').replace(/[#>*_`~-]/g, ' ');
  return plain.trim() ? plain.trim().split(/\s+/).length : 0;
}

const allowedEditorTags = new Set(['P', 'DIV', 'BR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'SPAN']);
function escapeHtml(value: string) { return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function markdownInline(text: string) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>').replace(/_([^_]+)_/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}
function markdownToHtml(value: string) {
  const lines = value.split(/\r?\n/);
  const out: string[] = []; let list: 'ul' | 'ol' | null = null;
  const closeList = () => { if (list) out.push(`</${list}>`); list = null; };
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    if (bullet || ordered) { const next = bullet ? 'ul' : 'ol'; if (list !== next) { closeList(); list = next; out.push(`<${next}>`); } out.push(`<li>${markdownInline((bullet || ordered)![1])}</li>`); continue; }
    closeList();
    if (heading) out.push(`<h${heading[1].length}>${markdownInline(heading[2])}</h${heading[1].length}>`);
    else if (quote) out.push(`<blockquote><p>${markdownInline(quote[1])}</p></blockquote>`);
    else if (line.trim()) out.push(`<p>${markdownInline(line)}</p>`);
    else out.push('<p><br></p>');
  }
  closeList();
  return out.join('');
}
function sanitizeNotebookHtml(value: string) {
  const source = /<\/?[a-z][^>]*>/i.test(value) ? value : markdownToHtml(value);
  const parsed = new DOMParser().parseFromString(source, 'text/html');
  const clean = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return markdownInline(node.textContent || '');
    if (!(node instanceof Element)) return '';
    const children = Array.from(node.childNodes).map(clean).join('');
    if (!allowedEditorTags.has(node.tagName)) return children;
    let attrs = '';
    if (node.tagName === 'SPAN' || node.tagName === 'DIV' || node.tagName === 'P' || /^H[1-6]$/.test(node.tagName) || node.tagName === 'BLOCKQUOTE') {
      const style = node.getAttribute('style') || '';
      const declarations: string[] = [];
      const color = /(?:^|;)\s*color\s*:\s*(#[\da-f]{3,8}|(?:rgb|hsl)a?\([\d.% ,/-]+\)|[a-z]{1,20})\s*(?:;|$)/i.exec(style)?.[1];
      const size = /(?:^|;)\s*font-size\s*:\s*(\d{1,2}(?:\.\d+)?(?:px|pt|em|rem|%))\s*(?:;|$)/i.exec(style)?.[1];
      const align = /(?:^|;)\s*text-align\s*:\s*(left|center|right|justify)\s*(?:;|$)/i.exec(style)?.[1] || (['left', 'center', 'right', 'justify'].includes(node.getAttribute('align') || '') ? node.getAttribute('align') : undefined);
      const family = /(?:^|;)\s*font-family\s*:\s*([\w ,'-]{1,80})\s*(?:;|$)/i.exec(style)?.[1];
      if (color) declarations.push(`color:${color}`); if (size) declarations.push(`font-size:${size}`); if (align) declarations.push(`text-align:${align}`); if (family) declarations.push(`font-family:${family}`);
      if (declarations.length) attrs = ` style="${escapeHtml(declarations.join(';'))}"`;
    }
    if (node.tagName === 'OL') { const start = Number(node.getAttribute('start')); if (start > 1 && start < 10000) attrs = ` start="${start}"`; }
    return `<${node.tagName.toLowerCase()}${attrs}>${children}</${node.tagName.toLowerCase()}>`;
  };
  return Array.from(parsed.body.childNodes).map(clean).join('');
}

export default function ResearchNotebook({ project, papers, headers, onDiscover, synthesisHandoff, onSynthesisHandoffConsumed }: Props) {
  const [notebook, setNotebook] = useState<Notebook | null>(null);
  const [activeSectionId, setActiveSectionId] = useState('title-abstract');
  const [status, setStatus] = useState<'loading' | 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict'>('loading');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [aiDraft, setAiDraft] = useState<{ text: string; evidence: { claim: string; quote: string; sourceLocation: string }[]; limitations: string[] } | null>(null);
  const [aiError, setAiError] = useState('');
  const [handoffNotice, setHandoffNotice] = useState('');
  const [pendingHandoff, setPendingHandoff] = useState<LiteratureSynthesisHandoff | null>(null);
  const [confirmReload, setConfirmReload] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const editorSelectionRef = useRef<Range | null>(null);
  const processedHandoffRef = useRef('');
  const revisionRef = useRef(0);
  const savedRevisionRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const authorization = headers.Authorization;
  const workspaceId = headers['X-Workspace-Id'];
  const requestHeaders = useMemo(() => ({
    Authorization: authorization,
    ...(workspaceId ? { 'X-Workspace-Id': workspaceId } : {}),
  }), [authorization, workspaceId]);
  const projectId = project._id;
  const sourcePapers = papers.filter((paper) => String(paper.projectId) === projectId);
  const usableSources = sourcePapers.filter((paper) => (paper.extractedText || paper.abstract || '').trim().length >= 80);
  const activeSection = notebook?.sections.find((section) => section.id === activeSectionId) || notebook?.sections[0];
  const totalWords = notebook?.sections.reduce((total, section) => total + wordCount(section.content), 0) || 0;

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setError('');
    setNotebook(null);
    setAiDraft(null);
    setActiveSectionId('title-abstract');
    revisionRef.current = 0;
    savedRevisionRef.current = 0;
    fetch(`/api/projects/${encodeURIComponent(projectId)}/notebook`, { headers: requestHeaders })
      .then(readResponse<Notebook>)
      .then((data) => {
        if (!active) return;
        setNotebook(data);
        setActiveSectionId(data.sections[0]?.id || 'title-abstract');
        setStatus('saved');
      })
      .catch((cause: Error) => {
        if (!active) return;
        setError(cause.message || 'Could not load this research notebook.');
        setStatus('error');
      });
    return () => { active = false; };
  }, [projectId, requestHeaders, loadAttempt]);

  useEffect(() => {
    if (!notebook || status === 'loading' || status === 'conflict' || revisionRef.current <= savedRevisionRef.current) return;
    if (saveInFlightRef.current) return;
    const snapshot = notebook;
    const revision = revisionRef.current;
    const timer = window.setTimeout(async () => {
      saveInFlightRef.current = true;
      let saveSucceeded = false;
      setStatus('saving');
      setError('');
      try {
        const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/notebook`, {
          method: 'PUT',
          headers: { ...requestHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: snapshot.version, citationStyle: snapshot.citationStyle, sections: snapshot.sections }),
        });
        const saved = await readResponse<Notebook>(response);
        saveSucceeded = true;
        savedRevisionRef.current = revision;
        setNotebook((current) => current ? { ...current, version: saved.version, updatedAt: saved.updatedAt } : current);
        setStatus(revisionRef.current === revision ? 'saved' : 'unsaved');
      } catch (cause) {
        const failure = cause as ApiFailure;
        setError(failure.message || 'Could not save your notebook.');
        setStatus(failure.status === 409 ? 'conflict' : 'error');
      } finally {
        saveInFlightRef.current = false;
        if (saveSucceeded && revisionRef.current > savedRevisionRef.current) setRetry((value) => value + 1);
      }
    }, 750);
    return () => window.clearTimeout(timer);
  }, [notebook, projectId, requestHeaders, retry, status]);

  const updateNotebook = (update: (current: Notebook) => Notebook) => {
    if (status === 'conflict') return;
    revisionRef.current += 1;
    setStatus('unsaved');
    setNotebook((current) => current ? update(current) : current);
  };
  useEffect(() => {
    if (!notebook || !synthesisHandoff || synthesisHandoff.projectId !== projectId
      || processedHandoffRef.current === synthesisHandoff.id) return;
    if (status === 'conflict') {
      processedHandoffRef.current = synthesisHandoff.id;
      setHandoffNotice('Resolve the notebook version conflict before transferring literature synthesis. Your synthesis remains saved in Literature Review.');
      onSynthesisHandoffConsumed?.();
      return;
    }
    processedHandoffRef.current = synthesisHandoff.id;
    setPendingHandoff(synthesisHandoff);
  }, [notebook, synthesisHandoff, projectId, onSynthesisHandoffConsumed, status]);

  const transferSynthesis = () => {
    if (!notebook || !pendingHandoff) return;
    if (status === 'conflict') {
      setHandoffNotice('Resolve the notebook version conflict before transferring literature synthesis. Your synthesis remains saved in Literature Review.');
      setPendingHandoff(null);
      onSynthesisHandoffConsumed?.();
      return;
    }
    const sourceById = new Map(pendingHandoff.sources.map((source) => [source.id, source]));
    const citationFor = (paperId: string, title: string) => {
      const source = sourceById.get(paperId);
      if (!source) return title;
      const notebookPaper: NotebookPaper = {
        title: source.title,
        authors: source.authors,
        publicationYear: source.year,
      };
      return `${source.title} ${inTextCitation(notebookPaper, notebook.citationStyle)}`;
    };
    const formatAnalysis = (analysis: SynthesisAnalysis) => [
      `### ${analysis.title}`,
      `AI-generated interpretation (researcher-approved; verify before publication): ${analysis.summary}`,
      ...analysis.sections.map((section) => `${section.heading}\n${section.content}`),
      ...(analysis.evidence.length ? [
        'Source evidence (quoted passages preserved):',
        ...analysis.evidence.map((item) => {
          const sourceDocument = sourceById.get(item.paperId)?.sourceDocument || 'Saved source text';
          return `> “${item.quote}”\n> — ${citationFor(item.paperId, item.paperTitle)}; source document: ${sourceDocument}; ${item.sourceLocation || 'Not explicitly stated in the source'}`;
        }),
      ] : []),
      ...(analysis.limitations.length ? [`AI analysis limitations: ${analysis.limitations.join(' ')}`] : []),
    ].join('\n\n');

    const themesText = pendingHandoff.themes.map((theme) => {
      const sources = theme.paperIds.map((id) => sourceById.get(id)).filter(Boolean);
      return [
        `### ${theme.title}`,
        theme.description || 'Theme description not provided.',
        ...(sources.length ? [`Supporting publications: ${sources.map((source) => citationFor(source!.id, source!.title)).join('; ')}`] : []),
      ].join('\n');
    }).join('\n\n');
    const analyses = pendingHandoff.analyses;
    const thematic = analyses.filter((item) => ['thematic-synthesis', 'research-trends'].includes(item.kind));
    const methods = analyses.filter((item) => item.kind === 'methodology-patterns');
    const discussion = analyses.filter((item) => ['findings-comparison', 'contradictions'].includes(item.kind));
    const limitations = analyses.filter((item) => item.kind === 'limitations');
    const gaps = analyses.filter((item) => item.kind === 'research-gaps');
    const additions: Record<string, string> = {
      background: [themesText, ...thematic.map(formatAnalysis)].filter(Boolean).join('\n\n'),
      methodology: methods.map(formatAnalysis).join('\n\n'),
      discussion: [
        ...discussion.map(formatAnalysis),
        pendingHandoff.notes.trim() ? `### Researcher notes\n${pendingHandoff.notes.trim()}` : '',
      ].filter(Boolean).join('\n\n'),
      limitations: limitations.map(formatAnalysis).join('\n\n'),
      'problem-statement': gaps.map(formatAnalysis).join('\n\n'),
    };
    const nextSections = notebook.sections.map((section) => {
      const addition = additions[section.id];
      if (!addition) return section;
      const existing = sanitizeNotebookHtml(section.content);
      return { ...section, content: `${existing}${existing ? '<p><br></p>' : ''}${markdownToHtml(addition)}` };
    });
    const tooLarge = nextSections.find((section) => section.content.length > 50000);
    if (tooLarge) {
      setHandoffNotice(`The transfer would exceed the 50,000-character limit for “${tooLarge.title}”. The synthesis remains saved in Literature Review; shorten that notebook section and try again.`);
      setPendingHandoff(null);
      onSynthesisHandoffConsumed?.();
      return;
    }
    updateNotebook((current) => ({ ...current, sections: nextSections }));
    setActiveSectionId('background');
    setHandoffNotice('Literature synthesis appended to the Academic Editor. Existing notebook content was preserved.');
    setPendingHandoff(null);
    onSynthesisHandoffConsumed?.();
  };
  const cancelSynthesisTransfer = () => {
    setPendingHandoff(null);
    onSynthesisHandoffConsumed?.();
  };
  const updateSection = (sectionId: string, content: string) => {
    updateNotebook((current) => ({
      ...current,
      sections: current.sections.map((section) => section.id === sectionId ? { ...section, content } : section),
    }));
    setAiDraft(null);
  };
  const currentContent = activeSection?.content || '';
  useEffect(() => { if (editorRef.current) editorRef.current.innerHTML = sanitizeNotebookHtml(currentContent); }, [activeSection?.id]);
  const captureEditorSelection = () => { const selection = window.getSelection(); if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) editorSelectionRef.current = selection.getRangeAt(0).cloneRange(); };
  const restoreEditorSelection = () => { const selection = window.getSelection(); if (selection && editorSelectionRef.current && editorRef.current?.contains(editorSelectionRef.current.commonAncestorContainer)) { selection.removeAllRanges(); selection.addRange(editorSelectionRef.current); } };
  const commitEditor = () => { if (activeSection && editorRef.current) updateSection(activeSection.id, sanitizeNotebookHtml(editorRef.current.innerHTML)); };
  const runEditorCommand = (command: string, value?: string) => {
    if (status === 'conflict' || !editorRef.current) return;
    editorRef.current.focus(); restoreEditorSelection();
    document.execCommand(command, false, value);
    captureEditorSelection();
    commitEditor();
  };
  const applyInlineStyle = (property: 'color' | 'font-size' | 'font-family', value: string) => {
    if (status === 'conflict' || !editorRef.current) return;
    const editor = editorRef.current; editor.focus(); restoreEditorSelection();
    const selection = window.getSelection();
    if (!selection) return;
    let range = selection.rangeCount ? selection.getRangeAt(0) : document.createRange();
    if (!editor.contains(range.commonAncestorContainer)) { range.selectNodeContents(editor); }
    if (range.collapsed) {
      let block: Node = range.startContainer;
      while (block.parentNode && block.parentNode !== editor && !/^(P|DIV|H[1-6]|LI|BLOCKQUOTE)$/.test((block as Element).tagName || '')) block = block.parentNode;
      if (block !== editor && block.parentNode) range.selectNodeContents(block);
    }
    const wrapper = document.createElement('span'); wrapper.style.setProperty(property, value);
    try { wrapper.appendChild(range.cloneContents()); selection.removeAllRanges(); selection.addRange(range); document.execCommand('insertHTML', false, wrapper.outerHTML); } catch { return; }
    captureEditorSelection();
    commitEditor();
  };
  const insertAtCursor = (value: string) => { if (status !== 'conflict') runEditorCommand('insertText', value); };
  const setHeading = (level: number) => runEditorCommand('formatBlock', `h${level}`);
  const setAlignment = (alignment: 'left' | 'center' | 'right' | 'justify') => runEditorCommand(`justify${alignment[0].toUpperCase()}${alignment.slice(1)}`);
  const addCitation = (paper: NotebookPaper) => {
    if (!activeSection || activeSection.id === 'references' || status === 'conflict') return;
    insertAtCursor(`${inTextCitation(paper, notebook?.citationStyle || 'APA')} `);
  };
  const changeCitationStyle = (citationStyle: Notebook['citationStyle']) => {
    updateNotebook((current) => ({ ...current, citationStyle }));
  };
  const requestAiDraft = async () => {
    if (!activeSection || !usableSources.length) return;
    setGenerating(true);
    setAiError('');
    setAiDraft(null);
    const feature = activeSection.id === 'methodology' ? 'methodology' : activeSection.id === 'background' ? 'literature-review' : 'research-proposal';
    try {
      const response = await fetch(`/api/ai/features/${feature}`, {
        method: 'POST',
        headers: { ...requestHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          question: `Draft only the "${activeSection.title}" section for the research paper "${project.title}". Use only the supplied project publications as evidence. Do not invent findings, facts, citations, or references. Cite only supplied sources by their supplied author and year; mark missing information as not reported. Clearly label proposed work as a proposal.`,
        }),
      });
      const payload = await readResponse<any>(response);
      const result = payload.result?.result;
      if (!result) throw new Error('The writing service returned no draft.');
      const text = [result.summary, ...(result.sections || []).map((section: any) => `${section.heading}\n${section.content}`)]
        .filter(Boolean).join('\n\n');
      setAiDraft({ text, evidence: result.evidence || [], limitations: result.limitations || [] });
    } catch (cause: any) {
      setAiError(cause.message || 'Could not draft this section.');
    } finally {
      setGenerating(false);
    }
  };
  const insertAiDraft = () => {
    if (!aiDraft || !activeSection || activeSection.id === 'references') return;
    const existing = sanitizeNotebookHtml(currentContent);
    updateSection(activeSection.id, `${existing}${existing ? '<p><br></p>' : ''}${markdownToHtml(aiDraft.text)}`);
    setAiDraft(null);
  };
  const reloadLatest = () => {
    if (status === 'conflict') setConfirmReload(true);
  };
  const loadLatest = async () => {
    setConfirmReload(false);
    setStatus('loading');
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/notebook`, { headers: requestHeaders });
      const data = await readResponse<Notebook>(response);
      setNotebook(data);
      setActiveSectionId(data.sections[0]?.id || 'title-abstract');
      revisionRef.current = 0;
      savedRevisionRef.current = 0;
      setError('');
      setStatus('saved');
    } catch (cause: any) {
      setError(cause.message || 'Could not reload the latest notebook.');
      setStatus('error');
    }
  };
  const exportMarkdown = () => {
    if (!notebook) return;
    const content = [
      `# ${project.title}`,
      project.topic ? `\n${project.topic}` : '',
      ...notebook.sections.filter((section) => section.id !== 'references')
        .map((section) => `\n## ${section.title}\n\n${section.content ? new DOMParser().parseFromString(sanitizeNotebookHtml(section.content), 'text/html').body.innerText : '_Not drafted yet._'}`),
      '\n## References',
      ...(sourcePapers.length ? sourcePapers.map((paper) => `\n- ${bibliographyEntry(paper, notebook.citationStyle)}`) : ['\n_No project sources saved._']),
    ].join('\n');
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${project.title.trim().replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'research-paper'}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const statusLabel = status === 'loading' ? 'Loading notebook' : status === 'saving' ? 'Saving changes' : status === 'unsaved' ? 'Unsaved changes' : status === 'error' ? 'Save needs attention' : status === 'conflict' ? 'Version conflict' : 'All changes saved';

  if (status === 'loading' && !notebook) return <div className="notebook-loading" role="status"><span className="loader-spinner"/> Opening your project notebook…</div>;
  if (!notebook) return <section className="panel notebook-load-error"><h2>Notebook unavailable</h2><p>{error}</p><button className="button secondary" onClick={() => setLoadAttempt((value) => value + 1)}>Try again</button></section>;

  return <section className="research-notebook-page" aria-label={`${project.title} research notebook`}>
    <div className="notebook-topbar">
      <div className="notebook-document-label"><span className="notebook-document-icon"><FileText size={17}/></span><div><strong>Research paper notebook</strong><small>{project.title}</small></div></div>
      <div className="notebook-topbar-actions">
        <span className={`notebook-save-state ${status}`} role="status">{status === 'saved' ? <Check size={14}/> : status === 'saving' || status === 'unsaved' ? <Clock3 size={14}/> : <span className="notebook-status-dot"/>}{statusLabel}</span>
        <button type="button" className="button secondary notebook-tool-button" onClick={exportMarkdown}><Download size={15}/> Export .md</button>
        <button type="button" className="button secondary notebook-tool-button" onClick={() => window.print()}><Printer size={15}/> Print / PDF</button>
      </div>
    </div>
    {error && <div className={`notebook-notice ${status === 'conflict' ? 'warning' : 'error'}`} role="alert"><span>{error}</span>{status === 'conflict' ? <button className="button secondary" onClick={() => void reloadLatest()}>Reload latest</button> : status === 'error' && <button className="button secondary" onClick={() => setRetry((value) => value + 1)}>Retry save</button>}</div>}
    {handoffNotice && <div className="notebook-notice" role="status">{handoffNotice}</div>}
    {pendingHandoff && <div className="notebook-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) cancelSynthesisTransfer(); }}>
      <div className="notebook-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="notebook-transfer-title" aria-describedby="notebook-transfer-description">
        <h2 id="notebook-transfer-title">Continue in Academic Editor?</h2>
        <p id="notebook-transfer-description">Append {pendingHandoff.themes.length} research theme(s), {pendingHandoff.analyses.length} approved analysis/analyses, source evidence, and researcher notes to this notebook? Existing text will be preserved.</p>
        <div><button type="button" className="button secondary" onClick={cancelSynthesisTransfer}>Cancel</button><button type="button" className="button primary" disabled={status === 'conflict'} onClick={transferSynthesis}>Append synthesis</button></div>
      </div>
    </div>}
    {confirmReload && <div className="notebook-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmReload(false); }}>
      <div className="notebook-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="notebook-reload-title" aria-describedby="notebook-reload-description">
        <h2 id="notebook-reload-title">Reload the latest notebook?</h2>
        <p id="notebook-reload-description">Your local unsaved edits will be discarded and replaced with the latest saved version.</p>
        <div><button type="button" className="button secondary" onClick={() => setConfirmReload(false)}>Cancel</button><button type="button" className="button primary" onClick={() => void loadLatest()}>Reload notebook</button></div>
      </div>
    </div>}
    <div className="notebook-layout">
      <nav className="notebook-outline" aria-label="Paper sections">
        <div className="notebook-panel-heading"><span>MANUSCRIPT</span><strong>Paper outline</strong></div>
        <div className="notebook-outline-items">{notebook.sections.map((section, index) => <button key={section.id} type="button" className={`notebook-outline-item ${section.id === activeSection?.id ? 'active' : ''}`} aria-current={section.id === activeSection?.id ? 'page' : undefined} onClick={() => { setActiveSectionId(section.id); setAiDraft(null); }}><span className="notebook-outline-number">{String(index + 1).padStart(2, '0')}</span><span>{section.title}</span></button>)}</div>
        <div className="notebook-outline-footer"><BookOpen size={15}/><span>Evidence-led writing<br/><small>Sources stay tied to this project</small></span></div>
      </nav>
      <div className="notebook-paper-column">
        <div className="notebook-page-meta"><span>WHITE PAPER · WORKING DRAFT</span><span>{totalWords.toLocaleString()} words</span></div>
        <article className="notebook-paper">
          <div className="notebook-paper-brand"><span>RESEARCHLENS</span><span>PROJECT NOTEBOOK</span></div>
          <h1>{project.title}</h1>
          {project.topic && <p className="notebook-paper-topic">{project.topic}</p>}
          <div className="notebook-paper-rule"/>
          <header className="notebook-section-heading"><div><span>SECTION {String(notebook.sections.findIndex((section) => section.id === activeSection?.id) + 1).padStart(2, '0')} / {String(notebook.sections.length).padStart(2, '0')}</span><h2>{activeSection?.title}</h2></div><label className="notebook-citation-style">Citation style<select aria-label="Citation style" value={notebook.citationStyle} disabled={status === 'conflict'} onChange={(event) => changeCitationStyle(event.target.value as Notebook['citationStyle'])}><option>APA</option><option>MLA</option><option>Chicago</option></select></label></header>
          {activeSection?.id === 'references' ? <div className="notebook-bibliography" aria-label="Project bibliography">{sourcePapers.length ? sourcePapers.map((paper, index) => <div className="notebook-reference" key={paper._id || `${paper.title}-${index}`}><span className="notebook-reference-number">[{index + 1}]</span><p>{bibliographyEntry(paper, notebook.citationStyle)}</p>{safeSourceUrl(paper) && <a href={safeSourceUrl(paper)} target="_blank" rel="noreferrer">Open source</a>}</div>) : <div className="notebook-empty-references"><BookOpen size={20}/><p>No sources are linked to this project yet.</p><button type="button" className="button secondary" onClick={onDiscover}>Find and add literature</button></div>}</div> : <>
            <div className="notebook-editor-toolbar" role="toolbar" aria-label="Rich-text formatting">
              <button type="button" aria-label="Bold selected text" title="Bold (Ctrl+B)" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => runEditorCommand('bold')}><Bold size={15}/></button>
              <button type="button" aria-label="Italicize selected text" title="Italic (Ctrl+I)" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => runEditorCommand('italic')}><Italic size={15}/></button>
              <select aria-label="Heading level" title="Heading level" disabled={status === 'conflict'} value="" onMouseDown={captureEditorSelection} onChange={(event) => { restoreEditorSelection(); if (event.target.value) setHeading(Number(event.target.value)); event.currentTarget.value = ''; }}><option value="">Heading</option>{[1,2,3,4,5,6].map(level => <option key={level} value={level}>H{level}</option>)}</select>
              <button type="button" aria-label="Bulleted list" title="Bulleted list" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => runEditorCommand('insertUnorderedList')}><List size={16}/></button>
              <button type="button" aria-label="Numbered list" title="Numbered list" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => runEditorCommand('insertOrderedList')}>1.</button>
              <button type="button" aria-label="Block quote" title="Block quote" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => runEditorCommand('formatBlock', 'blockquote')}><Quote size={15}/></button>
              <span className="notebook-toolbar-divider"/>
              <button type="button" aria-label="Align left" title="Align left" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => setAlignment('left')}><AlignLeft size={15}/></button>
              <button type="button" aria-label="Align center" title="Align center" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => setAlignment('center')}><AlignCenter size={15}/></button>
              <button type="button" aria-label="Align right" title="Align right" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => setAlignment('right')}><AlignRight size={15}/></button>
              <button type="button" aria-label="Justify text" title="Justify text" disabled={status === 'conflict'} onMouseDown={(event) => { captureEditorSelection(); event.preventDefault(); }} onClick={() => setAlignment('justify')}><AlignJustify size={15}/></button>
              <label className="notebook-format-control" title="Text color">Color<input aria-label="Text color" type="color" defaultValue="#313a3a" disabled={status === 'conflict'} onMouseDown={captureEditorSelection} onChange={(event) => applyInlineStyle('color', event.target.value)}/></label>
              <select aria-label="Font family" title="Font family" defaultValue="" disabled={status === 'conflict'} onMouseDown={captureEditorSelection} onChange={(event) => { restoreEditorSelection(); if (event.target.value) applyInlineStyle('font-family', event.target.value); event.target.value = ''; }}><option value="">Font</option><option value="Georgia,serif">Serif</option><option value="Arial,sans-serif">Arial</option><option value="'Courier New',monospace">Monospace</option></select>
              <select aria-label="Font size" title="Font size" defaultValue="" disabled={status === 'conflict'} onMouseDown={captureEditorSelection} onChange={(event) => { restoreEditorSelection(); if (event.target.value) applyInlineStyle('font-size', `${event.target.value}px`); event.target.value = ''; }}><option value="">Size</option>{[12,14,16,18,20,24,28,32].map(size => <option key={size} value={size}>{size}px</option>)}</select>
              <span className="notebook-toolbar-divider"/>
              <button type="button" className="notebook-ai-button" onClick={() => void requestAiDraft()} disabled={generating || usableSources.length === 0 || status === 'conflict'} title={usableSources.length ? 'Draft a source-grounded section for review' : 'Add source text to this project to enable AI drafting'}><Sparkles size={14}/>{generating ? 'Drafting…' : 'Draft with AI'}</button>
            </div>
            <label className="notebook-editor-label" htmlFor="notebook-section-editor">{activeSection?.title} draft</label>
            <div id="notebook-section-editor" ref={editorRef} className="notebook-editor" contentEditable={status !== 'conflict'} role="textbox" aria-multiline="true" aria-label={`${activeSection?.title} draft`} data-placeholder={`Begin drafting ${activeSection?.title.toLowerCase()}…`} onInput={() => { captureEditorSelection(); commitEditor(); }} onMouseUp={captureEditorSelection} onKeyUp={captureEditorSelection} onBlur={commitEditor} onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); commitEditor(); } }} spellCheck suppressContentEditableWarning/>
            <div className="notebook-editor-footer"><span>{wordCount(currentContent).toLocaleString()} words in this section</span><span>Autosaves as you write</span></div>
            {aiError && <div className="notebook-ai-error" role="alert">{aiError}</div>}
            {aiDraft && <div className="notebook-ai-preview"><div className="notebook-ai-preview-heading"><div><Sparkles size={15}/><strong>AI draft · review before adding</strong></div><button type="button" className="notebook-dismiss" aria-label="Dismiss AI draft" onClick={() => setAiDraft(null)}>×</button></div><p className="notebook-ai-provenance">Generated using {usableSources.length} project publication{usableSources.length === 1 ? '' : 's'} with source text. Verify every claim before publication.</p><pre>{aiDraft.text}</pre>{aiDraft.evidence.length > 0 && <div className="notebook-ai-evidence"><strong>Source evidence supplied</strong>{aiDraft.evidence.map((item, index) => <blockquote key={`${item.sourceLocation}-${index}`}><q>{item.quote}</q><small>{item.claim} · {item.sourceLocation}</small></blockquote>)}</div>}{aiDraft.limitations.length > 0 && <p className="notebook-ai-limitations"><strong>Limitations:</strong> {aiDraft.limitations.join(' ')}</p>}<button type="button" className="button primary" onClick={insertAiDraft}>Add draft to section</button></div>}
          </>}
        </article>
        <div className="notebook-paper-caption"><span>{project.description || 'A structured space for developing a research paper from your project evidence.'}</span><span>{notebook.updatedAt ? `Last saved ${new Date(notebook.updatedAt).toLocaleString()}` : 'New notebook'}</span></div>
      </div>
      <aside className="notebook-sources" aria-label="Project sources and writing tools">
        <div className="notebook-panel-heading"><span>VERIFIED PROJECT MATERIAL</span><strong>Sources &amp; citations</strong></div>
        <div className="notebook-source-summary"><span>{sourcePapers.length}</span><div><strong>Project papers</strong><small>{usableSources.length} with abstract or extracted text</small></div></div>
        {sourcePapers.length ? <div className="notebook-source-list">{sourcePapers.map((paper, index) => <article className="notebook-source-card" key={paper._id || `${paper.title}-${index}`}><div className="notebook-source-card-title"><span>{String(index + 1).padStart(2, '0')}</span><strong>{paper.title}</strong></div><p>{paper.authors?.join(', ') || 'Authors unavailable'} · {paper.publicationYear || 'Year unavailable'}</p><div className="notebook-source-card-actions"><button type="button" className="button secondary" disabled={!activeSection || activeSection.id === 'references' || status === 'conflict'} onClick={() => addCitation(paper)}><Quote size={13}/> Insert citation</button>{safeSourceUrl(paper) && <a href={safeSourceUrl(paper)} target="_blank" rel="noreferrer">Source</a>}</div></article>)}</div> : <div className="notebook-sources-empty"><p>Link papers to this project to build a traceable bibliography and enable evidence-led AI drafting.</p><button type="button" className="button secondary" onClick={onDiscover}>Discover literature</button></div>}
        <div className="notebook-pro-tools"><div className="notebook-panel-heading"><span>PRO TOOLS</span><strong>Writing tools</strong></div><div className="notebook-tool-stat"><span>Document length</span><strong>{totalWords.toLocaleString()} words</strong></div><div className="notebook-tool-stat"><span>Citation format</span><strong>{notebook.citationStyle}</strong></div><button type="button" className="notebook-tool-link" onClick={exportMarkdown}><Download size={14}/> Export manuscript</button><button type="button" className="notebook-tool-link" onClick={() => window.print()}><Printer size={14}/> Print-ready view</button></div>
      </aside>
    </div>
    <article className="notebook-print-document">
      <h1>{project.title}</h1>
      {project.topic && <p>{project.topic}</p>}
      {notebook.sections.filter((section) => section.id !== 'references').map((section) => <section key={section.id}><h2>{section.title}</h2><div dangerouslySetInnerHTML={{ __html: sanitizeNotebookHtml(section.content || '<p>Not drafted yet.</p>') }}/></section>)}
      <section><h2>References</h2>{sourcePapers.length ? sourcePapers.map((paper, index) => <p className="notebook-print-reference" key={paper._id || `${paper.title}-${index}`}>{bibliographyEntry(paper, notebook.citationStyle)}</p>) : <p>No project sources saved.</p>}</section>
    </article>
  </section>;
}
