import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, RefreshCw, Upload, X } from 'lucide-react';
import { formatFileSize, type PdfUploadPhase } from '../utils/blobUpload';

interface PdfUploadDropzoneProps {
  phase: PdfUploadPhase;
  progress: number;
  activeFile: File | null;
  error?: string;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
  onCancel?: () => void;
  onRetry?: () => void;
}

export default function PdfUploadDropzone({
  phase,
  progress,
  activeFile,
  error,
  disabled,
  onSelectFile,
  onCancel,
  onRetry,
}: PdfUploadDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isBusy =
    phase === 'authorizing' ||
    phase === 'uploading' ||
    phase === 'verifying' ||
    phase === 'saving' ||
    phase === 'processing';

  const handleFile = (file?: File) => {
    if (!file || isBusy || disabled) return;
    onSelectFile(file);
  };

  return (
    <div
      className={`upload-zone ${dragging ? 'is-dragging' : ''} ${phase !== 'idle' ? `is-${phase}` : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isBusy && !disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
      onClick={() => {
        if (!isBusy && !disabled) inputRef.current?.click();
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !isBusy && !disabled) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      aria-label="Upload research PDF"
      style={{
        position: 'relative',
        flexDirection: 'column',
        gap: 10,
        borderColor: dragging ? 'var(--accent)' : undefined,
        cursor: isBusy || disabled ? 'default' : 'pointer',
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        disabled={isBusy || disabled}
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.currentTarget.value = '';
        }}
      />

      {phase === 'idle' && (
        <>
          <Upload size={22} />
          <strong>Drag &amp; drop a PDF or click to upload</strong>
          <span>PDF only · up to 25 MB · automatic OCR for scanned PDFs</span>
        </>
      )}

      {isBusy && activeFile && (
        <div className="pdf-upload-progress" onClick={(e) => e.stopPropagation()}>
          <div className="pdf-upload-file-row">
            <div className="pdf-upload-file-name-wrap">
              <FileText size={16} />
              <strong className="pdf-upload-file-name" title={activeFile.name}>
                {activeFile.name}
              </strong>
            </div>
            <span className="pdf-upload-file-size">
              {formatFileSize(activeFile.size)}
            </span>
          </div>
          <div className="pdf-upload-progress-track">
            <div
              style={{
                height: '100%',
                width: `${phase === 'processing' ? 100 : Math.max(4, progress)}%`,
                background: phase === 'processing' ? 'linear-gradient(90deg, #1cc8d8, #8b7cff)' : 'var(--accent)',
                transition: 'width 180ms ease',
              }}
            />
          </div>
          <div className="pdf-upload-phase-row">
            <span className="pdf-upload-phase-text">
              {phase === 'authorizing'
                ? 'Authorizing secure cloud upload…'
                : phase === 'uploading'
                  ? `Uploading PDF to cloud storage… ${progress}%`
                  : phase === 'verifying'
                    ? 'Verifying uploaded file integrity…'
                    : phase === 'saving'
                      ? 'Saving document metadata to library…'
                      : 'Extracting text & indexing PDF…'}
            </span>
            {phase === 'uploading' && onCancel && (
              <button
                type="button"
                className="button secondary"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={onCancel}
              >
                <X size={13} /> Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {phase === 'completed' && activeFile && (
        <div className="pdf-upload-completed">
          <CheckCircle2 size={18} color="#4ade80" />
          <strong className="pdf-upload-file-name" title={activeFile.name}>{activeFile.name}</strong>
          <span style={{ fontSize: 12, opacity: 0.78 }}>({formatFileSize(activeFile.size)}) · Ready · Drop another PDF to replace</span>
        </div>
      )}

      {phase === 'failed' && (
        <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }} onClick={(e) => e.stopPropagation()}>
          <div className="pdf-upload-failure-title">
            <AlertCircle size={18} />
            <strong className="pdf-upload-failure-name">{activeFile ? `${activeFile.name} (${formatFileSize(activeFile.size)})` : 'Upload failed'}</strong>
          </div>
          {error && <span style={{ fontSize: 12, color: '#fca5a5', textAlign: 'center' }}>{error}</span>}
          <div style={{ display: 'flex', gap: 8 }}>
            {activeFile && onRetry && (
              <button type="button" className="button secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={onRetry}>
                <RefreshCw size={13} /> Retry upload
              </button>
            )}
            <button
              type="button"
              className="button secondary"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => inputRef.current?.click()}
            >
              Choose another PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
