import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectsPage } from '@/pages/ProjectsPage';
import { projectsApi } from '@/services/apiClient';
import {
  MOCK_PAGINATED_PROJECTS,
  MOCK_PROJECT_DETAIL,
  MOCK_RUN,
  renderWithAppProviders,
} from './fixtures';

describe('ProjectsPage upload, validation, run history, and deletion', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue(MOCK_PAGINATED_PROJECTS);
    vi.spyOn(projectsApi, 'getProject').mockResolvedValue(MOCK_PROJECT_DETAIL);
    vi.spyOn(projectsApi, 'listRuns').mockResolvedValue([MOCK_RUN]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects non-ZIP uploads on the client before calling backend API', async () => {
    const uploadSpy = vi.spyOn(projectsApi, 'uploadProjectZip');
    const { container } = renderWithAppProviders(<ProjectsPage />);

    await screen.findByRole('heading', { name: 'Projects' });
    expect(screen.getByText(/max 100 MB/i)).toBeInTheDocument();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const invalidFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(await screen.findByText('Only .zip repository archives are supported.')).toBeInTheDocument();
    expect(uploadSpy).not.toHaveBeenCalled();
  });

  it.each([
    { label: '20 MB', sizeBytes: 20 * 1024 * 1024 },
    { label: '50 MB', sizeBytes: 50 * 1024 * 1024 },
    { label: '95 MB', sizeBytes: 95 * 1024 * 1024 },
  ])('accepts valid $label ZIP upload up to 100 MB limit', async ({ label, sizeBytes }) => {
    const user = userEvent.setup();
    const uploadSpy = vi
      .spyOn(projectsApi, 'uploadProjectZip')
      .mockResolvedValueOnce(MOCK_PROJECT_DETAIL);

    const { container } = renderWithAppProviders(<ProjectsPage />);
    await screen.findByRole('heading', { name: 'Projects' });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const validZip = new File(['PK\x03\x04dummy'], `${label.replace(' ', '-').toLowerCase()}.zip`, {
      type: 'application/zip',
    });
    Object.defineProperty(validZip, 'size', { value: sizeBytes });
    fireEvent.change(fileInput, { target: { files: [validZip] } });

    expect(screen.queryByText(/exceeds the 100 MB upload limit/i)).not.toBeInTheDocument();

    const uploadBtn = screen.getByRole('button', { name: /Upload & Analyze/i });
    expect(uploadBtn).not.toBeDisabled();
    await user.click(uploadBtn);

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(validZip, undefined, expect.any(Function));
    });
  });

  it('rejects 105 MB ZIP upload on the client with clear 100 MB error message', async () => {
    const uploadSpy = vi.spyOn(projectsApi, 'uploadProjectZip');
    const { container } = renderWithAppProviders(<ProjectsPage />);
    await screen.findByRole('heading', { name: 'Projects' });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const oversizedZip = new File(['PK\x03\x04oversized'], 'huge-repo.zip', {
      type: 'application/zip',
    });
    Object.defineProperty(oversizedZip, 'size', { value: 105 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [oversizedZip] } });

    expect(await screen.findByText('Archive exceeds the 100 MB upload limit.')).toBeInTheDocument();
    expect(screen.getByText('FILE_TOO_LARGE')).toBeInTheDocument();
    expect(uploadSpy).not.toHaveBeenCalled();
  });

  it('uploads a valid ZIP archive, updates workspace, and confirms project deletion', async () => {
    const user = userEvent.setup();
    const uploadSpy = vi
      .spyOn(projectsApi, 'uploadProjectZip')
      .mockResolvedValueOnce(MOCK_PROJECT_DETAIL);
    const deleteSpy = vi.spyOn(projectsApi, 'deleteProject').mockResolvedValueOnce();

    const { container } = renderWithAppProviders(<ProjectsPage />);

    expect(await screen.findAllByText('mixed-polyglot-mini')).not.toHaveLength(0);

    // Select a valid zip and submit
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const validZip = new File(['PK\x03\x04dummyzip'], 'sample-repo.zip', {
      type: 'application/zip',
    });
    fireEvent.change(fileInput, { target: { files: [validZip] } });

    const nameInput = screen.getByLabelText(/Project Name/i);
    await user.type(nameInput, 'sample-repo');

    await user.click(screen.getByRole('button', { name: /Upload & Analyze/i }));

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(validZip, 'sample-repo', expect.any(Function));
    });

    // Test delete confirmation modal flow
    const deleteBtn = await screen.findByRole('button', {
      name: 'Delete mixed-polyglot-mini',
    });
    await user.click(deleteBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Delete Project/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('proj-101');
    });
  });
});
