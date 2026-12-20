import { useRef, useState, type DragEvent } from 'react';
import { FileArchive, UploadCloud, X } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ErrorState, Input, StatusIndicator, useToast } from '@/components/ui';
import { ApiClientError, normalizeApiError, projectsApi } from '@/services/apiClient';
import type { ProjectResponse } from '@/types/api';
import { cn } from '@/utils/cn';

export const MAX_CLIENT_UPLOAD_BYTES = 100 * 1024 * 1024;

export interface UploadProjectCardProps {
  onUploaded: (created: ProjectResponse) => Promise<void> | void;
}

export function UploadProjectCard({ onUploaded }: UploadProjectCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { notify } = useToast();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [projectName, setProjectName] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<ApiClientError | null>(null);

  const validateAndSelectFile = (candidate: File | null) => {
    setError(null);
    if (!candidate) return;
    if (!candidate.name.toLowerCase().endsWith('.zip')) {
      setError(
        new ApiClientError(
          'INVALID_FILE_TYPE',
          'Only .zip repository archives are supported.',
          400,
        ),
      );
      return;
    }
    if (candidate.size === 0) {
      setError(
        new ApiClientError('EMPTY_FILE', 'Selected ZIP archive is empty (0 bytes).', 400),
      );
      return;
    }
    if (candidate.size > MAX_CLIENT_UPLOAD_BYTES) {
      setError(
        new ApiClientError(
          'FILE_TOO_LARGE',
          'Archive exceeds the 100 MB upload limit.',
          413,
        ),
      );
      return;
    }
    setSelectedFile(candidate);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    validateAndSelectFile(file);
  };

  const handleSubmit = async () => {
    if (!selectedFile) {
      setError(
        new ApiClientError('MISSING_FILE', 'Select a .zip repository archive first.', 400),
      );
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError(null);

    try {
      const created = await projectsApi.uploadProjectZip(
        selectedFile,
        projectName.trim() || undefined,
        (pct) => setUploadProgress(pct),
      );
      await onUploaded(created);
      notify({
        title: `Analyzed "${created.name}"`,
        description: `${created.summary_counts.nodes} nodes · ${created.summary_counts.edges} edges · ${created.summary_counts.cycles} cycle(s)`,
        variant: 'success',
      });
      setSelectedFile(null);
      setProjectName('');
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      const normalized = normalizeApiError(err);
      setError(normalized);
      notify({
        title: 'Repository analysis failed',
        description: normalized.message,
        variant: 'error',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card>
      <CardHeader
        action={
          uploading ? (
            <StatusIndicator
              status="RUNNING"
              label={uploadProgress < 100 ? `UPLOADING ${uploadProgress}%` : 'ANALYZING'}
            />
          ) : undefined
        }
      >
        <CardTitle>Analyze Repository Archive</CardTitle>
        <CardDescription>
          Upload a .zip archive containing Java and/or Python source files (max 100 MB, static-only parsing)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="region"
          aria-label="Repository ZIP dropzone"
          tabIndex={uploading ? -1 : 0}
          onKeyDown={(e) => {
            if (!uploading && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-7 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#528BFF]',
            dragActive
              ? 'border-[#528BFF] bg-[#528BFF]/10'
              : 'border-[#29364B] bg-[#101522] hover:border-[#3A4C69]',
          )}
        >
          <UploadCloud className="mb-2.5 h-7 w-7 text-[#528BFF]" aria-hidden="true" />
          <p className="text-sm font-medium text-[#E9EDF5]">
            Drag and drop a repository <code className="font-mono text-xs text-[#54D6D0]">.zip</code> here
          </p>
          <p className="mt-1 text-xs text-[#8793A8]">
            Supported sources: <code className="font-mono">.java</code> and <code className="font-mono">.py</code>
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,application/zip"
            aria-label="Choose ZIP repository file"
            className="sr-only"
            onChange={(e) => validateAndSelectFile(e.target.files?.[0] ?? null)}
          />
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            Choose ZIP File
          </Button>
        </div>

        {selectedFile && (
          <div className="flex items-center justify-between gap-3 rounded-md border border-[#29364B] bg-[#101522] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileArchive className="h-4 w-4 shrink-0 text-[#54D6D0]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate font-mono text-xs text-[#E9EDF5]">{selectedFile.name}</p>
                <p className="text-[11px] text-[#8793A8]">
                  {(selectedFile.size / 1024).toFixed(1)} KB
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={uploading}
              aria-label="Remove selected file"
              onClick={() => {
                setSelectedFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="rounded p-1 text-[#8793A8] hover:bg-[#192235] hover:text-[#E9EDF5] disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Input
            label="Project Name (optional)"
            placeholder="Defaults to archive filename"
            value={projectName}
            disabled={uploading}
            onChange={(e) => setProjectName(e.target.value)}
          />
          <Button
            variant="primary"
            loading={uploading}
            disabled={!selectedFile || uploading}
            onClick={() => {
              void handleSubmit();
            }}
          >
            {uploading ? 'Processing...' : 'Upload & Analyze'}
          </Button>
        </div>

        {uploading && (
          <div className="space-y-1.5">
            <div className="flex justify-between font-mono text-[11px] text-[#8793A8]">
              <span>
                {uploadProgress < 100
                  ? 'Transferring archive...'
                  : 'Running JavaParser, Python AST & NetworkX analysis...'}
              </span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#101522]">
              <div
                className="h-full bg-[#528BFF] transition-all duration-200"
                style={{ width: `${Math.max(uploadProgress, 8)}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <ErrorState
            title="Upload Validation / Analysis Error"
            code={error.code}
            message={error.message}
          />
        )}
      </CardContent>
    </Card>
  );
}
