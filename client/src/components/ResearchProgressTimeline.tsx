import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import AnimatedCount from './AnimatedCount';
import './research-progress-timeline.css';

export type MilestoneId =
  | 'topic-selection'
  | 'literature-collection'
  | 'literature-review'
  | 'gap-identification'
  | 'methodology-development'
  | 'research-completion';

export type MilestoneStatus = 'upcoming' | 'in_progress' | 'completed';

interface MilestoneRecord {
  id: MilestoneId;
  status: MilestoneStatus;
  updatedAt?: string;
}

interface MilestoneDefinition {
  id: MilestoneId;
  title: string;
  description: string;
  targetPage: string;
  actionLabel: string;
}

const MILESTONES: MilestoneDefinition[] = [
  {
    id: 'topic-selection',
    title: 'Topic Selection',
    description: 'Establish the research topic and define the research direction.',
    targetPage: 'Research projects',
    actionLabel: 'Open projects',
  },
  {
    id: 'literature-collection',
    title: 'Literature Collection',
    description: 'Collect relevant academic papers, journals, and publications.',
    targetPage: 'Paper discovery',
    actionLabel: 'Discover papers',
  },
  {
    id: 'literature-review',
    title: 'Literature Review',
    description: 'Read, organize, compare, and analyze collected literature.',
    targetPage: 'Literature review',
    actionLabel: 'Open review',
  },
  {
    id: 'gap-identification',
    title: 'Research Gap Identification',
    description: 'Identify unanswered questions, limitations, and research opportunities.',
    targetPage: 'Research gaps',
    actionLabel: 'Explore gaps',
  },
  {
    id: 'methodology-development',
    title: 'Methodology Development',
    description: 'Establish research methods, frameworks, and approaches.',
    targetPage: 'Research notebook',
    actionLabel: 'Open notebook',
  },
  {
    id: 'research-completion',
    title: 'Research Completion',
    description: 'Synthesize findings and finalize the research.',
    targetPage: 'Research reports',
    actionLabel: 'Open reports',
  },
];

const STATUS_LABELS: Record<MilestoneStatus, string> = {
  completed: 'Completed',
  in_progress: 'In Progress',
  upcoming: 'Upcoming',
};

interface ResearchProgressTimelineProps {
  workspaceId: string;
  headers: Record<string, string>;
  projectsCount: number;
  savedCount: number;
  analyzedCount: number;
  gapsCount: number;
  questionsCount: number;
  reportsCount: number;
  onNavigate: (page: string) => void;
}

function buildDefaultStatuses(): Record<MilestoneId, MilestoneStatus> {
  return {
    'topic-selection': 'in_progress',
    'literature-collection': 'upcoming',
    'literature-review': 'upcoming',
    'gap-identification': 'upcoming',
    'methodology-development': 'upcoming',
    'research-completion': 'upcoming',
  };
}

export default function ResearchProgressTimeline({
  workspaceId,
  headers,
  projectsCount,
  savedCount,
  analyzedCount,
  gapsCount,
  questionsCount,
  reportsCount,
  onNavigate,
}: ResearchProgressTimelineProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const spineRef = useRef<HTMLDivElement>(null);
  const spineFillRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastActiveRef = useRef<number>(-1);
  const [scrollActiveIndex, setScrollActiveIndex] = useState<number>(-1);
  const [statuses, setStatuses] = useState<Record<MilestoneId, MilestoneStatus>>(buildDefaultStatuses);
  const [expandedId, setExpandedId] = useState<MilestoneId | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [loadedWorkspace, setLoadedWorkspace] = useState('');

  const authHeader = headers.Authorization;
  const headerWorkspaceId = headers['X-Workspace-Id'];

  // Zero-jitter scroll-linked vertical progress line (Phase 1 center -> Phase 6 top edge).
  // Updates transform: scaleY directly via rAF so React never re-renders on every scroll pixel.
  // Purely visual: never modifies persisted milestone completion data.
  useEffect(() => {
    const timelineEl = sectionRef.current;
    const spineEl = spineRef.current;
    const fillEl = spineFillRef.current;
    if (!timelineEl || !spineEl || !fillEl) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const getOffsetCenterY = (node: HTMLElement, container: HTMLElement) => {
      let top = node.offsetTop;
      let parent = node.offsetParent as HTMLElement | null;
      while (parent && parent !== container) {
        top += parent.offsetTop;
        parent = parent.offsetParent as HTMLElement | null;
      }
      return top + node.offsetHeight / 2;
    };

    const syncSpineGeometry = () => {
      const firstNode = nodeRefs.current[0];
      const lastNode = nodeRefs.current[MILESTONES.length - 1];
      const timelineContainer = spineEl.parentElement;
      if (!firstNode || !lastNode || !timelineContainer) return null;

      // Measure using layout offsets (immune to transform: translateY / scale animations).
      const firstCenterOffset = getOffsetCenterY(firstNode, timelineContainer);
      const lastCenterOffset = getOffsetCenterY(lastNode, timelineContainer);
      // Stop right inside the top half of node 06 so the line can never protrude below it.
      const height = Math.max(0, lastCenterOffset - firstCenterOffset - lastNode.offsetHeight / 2 + 2);

      spineEl.style.top = `${firstCenterOffset}px`;
      spineEl.style.height = `${height}px`;
      spineEl.style.bottom = 'auto';

      // Scroll activation calculations use viewport-relative coordinates.
      const containerTop = timelineContainer.getBoundingClientRect().top;
      const firstCenterY = containerTop + firstCenterOffset;
      const lastCenterY = containerTop + lastCenterOffset;
      return { firstCenterY, lastCenterY, height: Math.max(1, height) };
    };

    if (reduced) {
      syncSpineGeometry();
      fillEl.style.transform = 'scaleY(1)';
      setScrollActiveIndex(MILESTONES.length - 1);
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSpineGeometry) : null;
      const listEl = spineEl.parentElement?.querySelector('.rpt-list');
      if (ro && listEl) ro.observe(listEl);
      window.addEventListener('resize', syncSpineGeometry, { passive: true });
      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', syncSpineGeometry);
      };
    }

    let rafId = 0;
    let easedProgress = 0;
    const update = () => {
      rafId = 0;
      const geom = syncSpineGeometry();
      if (!geom) return;

      const vh = window.innerHeight || 800;
      const activationY = vh * 0.62;
      const raw = (activationY - geom.firstCenterY) / geom.height;
      const targetProgress = Math.max(0, Math.min(1, raw));
      // Ease the phase response so nodes follow the user's scroll instead of
      // switching abruptly as the activation line crosses each milestone.
      easedProgress += (targetProgress - easedProgress) * 0.16;
      if (Math.abs(targetProgress - easedProgress) > 0.001) {
        rafId = window.requestAnimationFrame(update);
      } else {
        easedProgress = targetProgress;
      }

      fillEl.style.transform = `scaleY(${easedProgress.toFixed(4)})`;

      const timelineContainer = spineEl.parentElement;
      const firstNode = nodeRefs.current[0];
      const firstOffset = timelineContainer && firstNode ? getOffsetCenterY(firstNode, timelineContainer) : 0;
      let reached = -1;
      for (let i = 0; i < MILESTONES.length; i += 1) {
        const nodeEl = nodeRefs.current[i];
        if (!nodeEl || !timelineContainer) continue;
        const nodeOffset = getOffsetCenterY(nodeEl, timelineContainer);
        const nodeProgress = (nodeOffset - firstOffset) / geom.height;
        if (nodeProgress <= easedProgress) {
          reached = i;
        }
      }

      if (reached !== lastActiveRef.current) {
        lastActiveRef.current = reached;
        setScrollActiveIndex(reached);
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    const listEl = spineEl.parentElement?.querySelector('.rpt-list');
    if (ro && listEl) ro.observe(listEl);
    document.fonts?.ready?.then(schedule).catch(() => {});
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [expandedId]);

  // Load persisted milestone statuses for the active workspace
  useEffect(() => {
    if (!workspaceId || !authHeader) return;
    let active = true;
    setSaveError('');

    fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/research-progress`, {
      headers: {
        Authorization: authHeader,
        ...(headerWorkspaceId ? { 'X-Workspace-Id': headerWorkspaceId } : {}),
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { milestones?: MilestoneRecord[] } | null) => {
        if (!active) return;
        const next = buildDefaultStatuses();
        if (payload?.milestones?.length) {
          // Reset all to upcoming first so stored values fully govern state
          MILESTONES.forEach((m) => {
            next[m.id] = 'upcoming';
          });
          payload.milestones.forEach((item) => {
            if (item.id in next && ['upcoming', 'in_progress', 'completed'].includes(item.status)) {
              next[item.id] = item.status;
            }
          });
        }
        setStatuses(next);
        setLoadedWorkspace(workspaceId);
      })
      .catch(() => {
        if (!active) return;
        setStatuses(buildDefaultStatuses());
        setLoadedWorkspace(workspaceId);
      });

    return () => {
      active = false;
    };
  }, [workspaceId, authHeader, headerWorkspaceId]);

  const persistStatuses = useCallback(
    async (nextStatuses: Record<MilestoneId, MilestoneStatus>) => {
      if (!workspaceId || !authHeader) return;
      setSaving(true);
      setSaveError('');
      try {
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/research-progress`,
          {
            method: 'PUT',
            headers: {
              Authorization: authHeader,
              'Content-Type': 'application/json',
              ...(headerWorkspaceId ? { 'X-Workspace-Id': headerWorkspaceId } : {}),
            },
            body: JSON.stringify({
              milestones: MILESTONES.map((m) => ({ id: m.id, status: nextStatuses[m.id] })),
            }),
          },
        );
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Could not save milestone status.');
        }
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Could not save milestone status.');
      } finally {
        setSaving(false);
      }
    },
    [workspaceId, authHeader, headerWorkspaceId],
  );

  const updateMilestoneStatus = (id: MilestoneId, nextStatus: MilestoneStatus) => {
    setStatuses((prev) => {
      const updated = { ...prev, [id]: nextStatus };
      void persistStatuses(updated);
      return updated;
    });
  };

  // Real contextual activity signals per phase (informational only; never auto-completes)
  const activityByPhase: Record<MilestoneId, string> = useMemo(
    () => ({
      'topic-selection':
        projectsCount > 0
          ? `${projectsCount} active research project${projectsCount === 1 ? '' : 's'} in this workspace`
          : 'No project created yet — define your first research topic',
      'literature-collection':
        savedCount > 0
          ? `${savedCount} publication${savedCount === 1 ? '' : 's'} saved in your library`
          : 'No saved papers yet — start collecting literature',
      'literature-review':
        analyzedCount > 0
          ? `${analyzedCount} saved paper analys${analyzedCount === 1 ? 'is' : 'es'} available`
          : 'No AI paper analyses saved yet',
      'gap-identification':
        gapsCount > 0 || questionsCount > 0
          ? `${gapsCount} gap${gapsCount === 1 ? '' : 's'} and ${questionsCount} research question${questionsCount === 1 ? '' : 's'} recorded`
          : 'No research gaps or questions recorded yet',
      'methodology-development':
        projectsCount > 0
          ? `Writing notebook linked to ${projectsCount} project${projectsCount === 1 ? '' : 's'}`
          : 'Create a project to begin methodology drafting',
      'research-completion':
        reportsCount > 0
          ? `${reportsCount} research report${reportsCount === 1 ? '' : 's'} drafted`
          : 'No final reports generated yet',
    }),
    [projectsCount, savedCount, analyzedCount, gapsCount, questionsCount, reportsCount],
  );

  const completedCount = MILESTONES.filter((m) => statuses[m.id] === 'completed').length;
  const activeIndex = MILESTONES.findIndex((m) => statuses[m.id] === 'in_progress');
  const firstUpcomingIndex = MILESTONES.findIndex((m) => statuses[m.id] === 'upcoming');
  const currentPhaseIndex =
    activeIndex >= 0 ? activeIndex : completedCount === MILESTONES.length ? MILESTONES.length - 1 : firstUpcomingIndex >= 0 ? firstUpcomingIndex : 0;
  const currentPhase = MILESTONES[currentPhaseIndex];

  const hasInProgress = activeIndex >= 0;
  const overallPercent = Math.round(
    ((completedCount + (hasInProgress ? 0.5 : 0)) / MILESTONES.length) * 100,
  );

  return (
    <section
      ref={sectionRef}
      className="rpt-section is-in-view"
      aria-labelledby="rpt-heading"
    >
      {/* Overall Progress Header (no individual statistic cards) */}
      <header className="rpt-header">
        <div className="rpt-header-top">
          <div>
            <div className="rpt-kicker">RESEARCH PROGRESS &amp; ANALYTICS</div>
            <h2 id="rpt-heading">Research Progress</h2>
            <p className="rpt-current-line">
              Current phase:{' '}
              <strong>
                {completedCount === MILESTONES.length
                  ? 'All milestones completed'
                  : currentPhase.title}
              </strong>
            </p>
          </div>
          <div className="rpt-overall-pct" aria-live="polite">
            <AnimatedCount value={overallPercent} />
            <span>%</span>
          </div>
        </div>

        <div className="rpt-hbar-track" role="progressbar" aria-valuenow={overallPercent} aria-valuemin={0} aria-valuemax={100}>
          <div
            className="rpt-hbar-fill"
            style={{ width: `${overallPercent}%` }}
          />
        </div>

        {saveError && (
          <p className="rpt-error" role="alert">
            {saveError}
          </p>
        )}
      </header>

      {/* Single Full-Width Vertical Research Timeline */}
      <div className="rpt-timeline" data-loaded={loadedWorkspace === workspaceId ? 'true' : 'false'}>
        {/* Continuous Vertical Connecting Line (exact center-to-center via JS geometry) */}
        <div ref={spineRef} className="rpt-spine" aria-hidden="true">
          <div ref={spineFillRef} className="rpt-spine-fill" />
        </div>

        <ol className="rpt-list">
          {MILESTONES.map((milestone, index) => {
            const status = statuses[milestone.id];
            const isExpanded = expandedId === milestone.id;
            const isActive = status === 'in_progress';
            const isCompleted = status === 'completed';
            const isScrollReached = scrollActiveIndex >= index;
            const isScrollCurrent = scrollActiveIndex === index;

            return (
              <li
                key={milestone.id}
                className={`rpt-item is-${status}${isScrollReached ? ' is-scroll-reached' : ''}${isScrollCurrent ? ' is-scroll-active' : ''}${isExpanded ? ' is-expanded' : ''}`}
                style={{ '--rpt-i': index } as React.CSSProperties}
              >
                {/* Circular Milestone Indicator Centered Directly on the Vertical Line */}
                <button
                  ref={(el) => { nodeRefs.current[index] = el; }}
                  type="button"
                  className="rpt-node"
                  aria-label={`${milestone.title} — ${STATUS_LABELS[status]}. Click to cycle status.`}
                  title="Click to cycle status"
                  disabled={saving}
                  onClick={() => {
                    const next: MilestoneStatus =
                      status === 'upcoming'
                        ? 'in_progress'
                        : status === 'in_progress'
                          ? 'completed'
                          : 'upcoming';
                    updateMilestoneStatus(milestone.id, next);
                  }}
                >
                  {(isActive || isScrollCurrent) && <span className="rpt-node-pulse" aria-hidden="true" />}
                  {isCompleted ? (
                    <Check size={14} strokeWidth={2.8} className="rpt-check-icon" aria-hidden="true" />
                  ) : (
                    <span className="rpt-node-core" aria-hidden="true" />
                  )}
                </button>

                {/* Interactive Milestone Row */}
                <div className="rpt-row">
                  <button
                    type="button"
                    className="rpt-row-trigger"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedId((curr) => (curr === milestone.id ? null : milestone.id))
                    }
                  >
                    <div className="rpt-row-heading">
                      <span className="rpt-step-index">0{index + 1}</span>
                      <h3>{milestone.title}</h3>
                    </div>

                    <div className="rpt-row-right">
                      <span className={`rpt-status is-${status}`}>
                        {STATUS_LABELS[status]}
                      </span>
                      <ChevronDown size={15} className="rpt-chevron" aria-hidden="true" />
                    </div>
                  </button>

                  <p className="rpt-description">{milestone.description}</p>

                  {isExpanded && (
                    <div className="rpt-details">
                      <p className="rpt-activity">{activityByPhase[milestone.id]}</p>

                      <div className="rpt-controls">
                        <div className="rpt-status-group" role="group" aria-label={`Set status for ${milestone.title}`}>
                          {(['upcoming', 'in_progress', 'completed'] as MilestoneStatus[]).map((option) => (
                            <button
                              key={option}
                              type="button"
                              disabled={saving}
                              className={`rpt-status-btn${status === option ? ' is-selected' : ''}`}
                              onClick={() => updateMilestoneStatus(milestone.id, option)}
                            >
                              {STATUS_LABELS[option]}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          className="rpt-open-link"
                          onClick={() => onNavigate(milestone.targetPage)}
                        >
                          {milestone.actionLabel} <ArrowRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
