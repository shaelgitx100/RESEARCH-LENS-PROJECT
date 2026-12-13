import React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import {
  PIPELINE_STAGES,
  stageDisplayLabel,
  TERMINAL_JOB_STATUSES,
  type ProcessingJobRecord,
} from '../utils/jobRunner';

interface JobProgressPanelProps {
  job: ProcessingJobRecord | null;
  onRetry?: () => void;
  onCancel?: () => void;
}

export default function JobProgressPanel({ job, onRetry, onCancel }: JobProgressPanelProps) {
  if (!job) return null;

  const isFailed = job.status === 'FAILED';
  const isCompleted = job.status === 'COMPLETED';
  const isCancelled = job.status === 'CANCELLED';
  const isActive = !TERMINAL_JOB_STATUSES.has(job.status);

  const activeStageIndex = Math.max(
    0,
    PIPELINE_STAGES.findIndex((s) => s.key === job.currentStage),
  );

  return (
    <div
      className="panel"
      role="status"
      aria-live="polite"
      style={{
        marginTop: 14,
        padding: '16px 18px',
        border: isFailed
          ? '1px solid rgba(248, 113, 113, 0.35)'
          : isCompleted
            ? '1px solid rgba(52, 211, 153, 0.35)'
            : '1px solid rgba(28, 200, 216, 0.25)',
        background: 'rgba(14, 22, 20, 0.72)',
        display: 'grid',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isActive && <Loader2 size={17} className="spin" style={{ color: '#1cc8d8' }} />}
          {isFailed && <AlertTriangle size={17} style={{ color: '#f87171' }} />}
          {isCompleted && <CheckCircle2 size={17} style={{ color: '#34d399' }} />}
          <div>
            <strong style={{ display: 'block', fontSize: 14 }}>{stageDisplayLabel(job)}</strong>
            <small style={{ color: 'var(--muted)', fontSize: 12 }}>
              Job {job.jobId.slice(0, 8)} · Status: {job.status}
              {job.processingMetadata?.aiModel ? ` · ${job.processingMetadata.aiModel}` : ''}
            </small>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {isFailed && onRetry && (
            <button type="button" className="button secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={onRetry}>
              <RefreshCw size={13} /> Retry from last stage
            </button>
          )}
          {isActive && onCancel && (
            <button type="button" className="button secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={onCancel}>
              <X size={13} /> Cancel
            </button>
          )}
        </div>
      </div>

      {!isCancelled && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 6 }}>
          {PIPELINE_STAGES.map((stage, idx) => {
            const done = isCompleted || idx < activeStageIndex;
            const current = !isCompleted && !isFailed && idx === activeStageIndex;
            return (
              <div
                key={stage.key}
                style={{
                  fontSize: 11,
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: current
                    ? '1px solid rgba(28, 200, 216, 0.5)'
                    : done
                      ? '1px solid rgba(52, 211, 153, 0.25)'
                      : '1px solid rgba(255, 255, 255, 0.07)',
                  background: current
                    ? 'rgba(28, 200, 216, 0.1)'
                    : done
                      ? 'rgba(52, 211, 153, 0.08)'
                      : 'transparent',
                  color: current ? '#dff5ea' : done ? '#86efac' : 'var(--muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {String(idx + 1).padStart(2, '0')}. {stage.label}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
