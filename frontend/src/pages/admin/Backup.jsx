import React, { useRef, useState } from 'react';
import { Alert, Badge, Button, Form, Spinner } from 'react-bootstrap';
import { DatabaseBackup, Download, HardDriveDownload, RotateCcw, Upload } from 'lucide-react';
import { apiPost, downloadFile } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader, SectionCard, formatBytes, formatDateTime } from '../../components/ui.jsx';

/**
 * Admin backup & restore.
 *
 * The administrator downloads a full snapshot of the database (every account,
 * homework, answer and mark plus the uploaded files) before maintenance, and
 * uploads the same file afterwards to put everything back. Each section can
 * also be downloaded on its own as a spreadsheet.
 */
const DOWNLOADS = [
  {
    key: 'full',
    label: 'Full database backup',
    extension: '.json',
    description: 'Every table and uploaded file in one file. This is the file to upload after maintenance.',
    icon: DatabaseBackup,
    primary: true,
  },
  {
    key: 'students',
    label: 'Student logins',
    extension: '.csv',
    description: 'Admission number, name, login mobile, password, class and approval status.',
    icon: Download,
  },
  {
    key: 'teachers',
    label: 'Teacher logins',
    extension: '.csv',
    description: 'Employee ID, name, login email, password, department and workload.',
    icon: Download,
  },
  {
    key: 'homework',
    label: 'Homework',
    extension: '.csv',
    description: 'Every homework posted: class, subject, teacher, marks, dates and answers received.',
    icon: Download,
  },
  {
    key: 'reports',
    label: 'Student homework reports',
    extension: '.csv',
    description: 'Each answer with marks, percentage and the teacher’s remarks.',
    icon: Download,
  },
];

const COUNT_LABELS = {
  user: 'Accounts',
  teacherProfile: 'Teachers',
  studentProfile: 'Students',
  classroom: 'Classes',
  subject: 'Subjects',
  teacherClassSubject: 'Class assignments',
  studentEnrollment: 'Enrollments',
  classroomRequest: 'Class requests',
  assignment: 'Homework',
  assignmentAttachment: 'Homework files',
  submission: 'Answers',
  submissionAttempt: 'Answer versions',
  submissionFile: 'Answer files',
  evaluation: 'Marks',
  notification: 'Notifications',
  academicSession: 'Sessions',
  auditLog: 'Activity log',
};

const stamp = () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
};

export default function AdminBackup() {
  const toast = useToast();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [result, setResult] = useState(null);

  const download = async (entry) => {
    setBusy(entry.key);
    setError('');
    try {
      const name = entry.key === 'full' ? `school-portal-backup-${stamp()}.json` : `${entry.key}-${stamp()}.csv`;
      const url = entry.key === 'full' ? '/api/admin/backup' : `/api/admin/backup/export/${entry.key}`;
      await downloadFile(url, name);
      toast.success(`${entry.label} downloaded`);
    } catch (err) {
      setError(err.message || 'Could not prepare the download');
    } finally {
      setBusy('');
    }
  };

  const clearFile = () => {
    setFile(null);
    setPreview(null);
    setConfirmed(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const pickFile = async (event) => {
    const picked = event.target.files?.[0] || null;
    setError('');
    setResult(null);
    setConfirmed(false);
    setPreview(null);
    if (!picked) {
      setFile(null);
      return;
    }
    try {
      const dump = JSON.parse(await picked.text());
      if (dump.format !== 'school-portal-backup') {
        throw new Error('This file was not created by the portal’s backup option');
      }
      setFile(picked);
      setPreview({
        createdAt: dump.createdAt,
        engine: dump.engine,
        total: dump.totalRecords || 0,
        counts: dump.counts || {},
        uploads: dump.uploads || {},
      });
    } catch (err) {
      setFile(null);
      setError(err instanceof SyntaxError ? 'That file could not be read as a backup file' : err.message);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const restore = async () => {
    if (!file || !confirmed) return;
    setRestoring(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await apiPost('/admin/backup/restore', form, { timeout: 300000 });
      setResult(response.data);
      toast.success(response.message || 'Backup restored');
      clearFile();
    } catch (err) {
      setError(err.message || 'The backup could not be restored');
    } finally {
      setRestoring(false);
    }
  };

  const counts = preview?.counts || {};

  return (
    <>
      <PageHeader
        title="Backup & restore"
        eyebrow="ADMIN"
        subtitle="Download a complete copy of the portal before maintenance, then upload it to bring every account and mark back."
      />

      {error && (
        <Alert variant="danger" dismissible onClose={() => setError('')} className="mb-3">
          {error}
        </Alert>
      )}

      {result && (
        <Alert variant="success" className="mb-3">
          <div className="fw-semibold mb-1">Backup restored successfully</div>
          <div className="small">
            {result.totalRecords} records and {result.filesRestored} files are back in the portal
            {result.backupCreatedAt ? ` (backup taken ${formatDateTime(result.backupCreatedAt)})` : ''}.
            {result.filesSkipped ? ` ${result.filesSkipped} files could not be written.` : ''}
          </div>
          {result.adminPreserved === false && (
            <div className="small text-danger mt-1">
              The backup had no administrator account, so you may need to sign in again.
            </div>
          )}
          <div className="small mt-2">
            <Button size="sm" variant="outline-success" onClick={() => window.location.reload()}>
              Reload the portal
            </Button>
          </div>
        </Alert>
      )}

      <div className="row g-3">
        <div className="col-12 col-xl-6">
          <SectionCard
            title="Download data"
            subtitle="Take a copy now — keep the full backup file somewhere safe."
            className="h-100"
          >
            <div className="d-grid gap-3">
              {DOWNLOADS.map((entry) => {
                const Icon = entry.icon;
                return (
                  <div key={entry.key} className="d-flex align-items-start gap-3">
                    <div className={`backup-icon ${entry.primary ? 'backup-icon-primary' : ''}`}>
                      <Icon size={18} strokeWidth={1.9} />
                    </div>
                    <div className="flex-grow-1 min-w-0">
                      <div className="fw-semibold wrap-title">
                        {entry.label} <span className="text-muted small">({entry.extension})</span>
                      </div>
                      <div className="small text-muted wrap-title">{entry.description}</div>
                    </div>
                    <Button
                      size="sm"
                      variant={entry.primary ? 'primary' : 'outline-secondary'}
                      disabled={Boolean(busy)}
                      onClick={() => download(entry)}
                      className="flex-shrink-0"
                    >
                      {busy === entry.key ? (
                        <>
                          <Spinner size="sm" animation="border" className="me-2" />
                          Preparing…
                        </>
                      ) : (
                        <>
                          <Download size={14} className="me-1" />
                          Download
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </div>

        <div className="col-12 col-xl-6">
          <SectionCard
            title="Upload a backup"
            subtitle="After maintenance, upload the full backup file to restore everything."
            className="h-100"
          >
            <Alert variant="warning" className="small">
              Restoring replaces all current accounts, homework, answers and marks with the contents of the backup
              file. Download a fresh backup first if you are unsure.
            </Alert>

            <Form.Group controlId="backupFile" className="mb-3">
              <Form.Label className="small fw-semibold">Backup file (.json)</Form.Label>
              <Form.Control
                ref={inputRef}
                type="file"
                accept=".json,application/json"
                onChange={pickFile}
                disabled={restoring}
              />
              <Form.Text muted>Only files downloaded from this portal can be restored.</Form.Text>
            </Form.Group>

            {preview && (
              <div className="surface-subtle p-3 mb-3">
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                  <div className="fw-semibold small">
                    <Upload size={14} className="me-1" />
                    {file?.name}
                  </div>
                  <Badge bg="light" text="dark">
                    {formatBytes(file?.size || 0)}
                  </Badge>
                </div>
                <div className="small text-muted mb-2">
                  Taken {preview.createdAt ? formatDateTime(preview.createdAt) : 'unknown'}
                  {preview.engine ? ` · ${preview.engine.toUpperCase()} database` : ''} · {preview.total} records
                  {preview.uploads?.included ? ` · ${preview.uploads.included} files` : ''}
                </div>
                <div className="d-flex flex-wrap gap-2">
                  {Object.entries(counts)
                    .filter(([, value]) => Number(value) > 0)
                    .map(([key, value]) => (
                      <Badge key={key} bg="light" text="dark" className="fw-normal">
                        {COUNT_LABELS[key] || key}: <strong>{value}</strong>
                      </Badge>
                    ))}
                </div>
              </div>
            )}

            <Form.Check
              type="checkbox"
              id="confirmRestore"
              className="mb-3"
              checked={confirmed}
              disabled={!file || restoring}
              onChange={(event) => setConfirmed(event.target.checked)}
              label={<span className="small">I understand this replaces the current data with the backup.</span>}
            />

            <div className="d-flex flex-wrap gap-2">
              <Button variant="danger" onClick={restore} disabled={!file || !confirmed || restoring}>
                {restoring ? (
                  <>
                    <Spinner size="sm" animation="border" className="me-2" />
                    Restoring…
                  </>
                ) : (
                  <>
                    <RotateCcw size={14} className="me-1" />
                    Restore backup
                  </>
                )}
              </Button>
              {file && (
                <Button variant="outline-secondary" onClick={clearFile} disabled={restoring}>
                  Clear
                </Button>
              )}
            </div>
          </SectionCard>
        </div>

        <div className="col-12">
          <SectionCard title="What is included" subtitle="A full backup keeps everything the portal needs to work again.">
            <div className="row g-3 small">
              {[
                'Student logins: admission number, mobile/email, password, class and approval',
                'Teacher logins: employee ID, email, password, department and qualification',
                'Homework: every task with class, subject, teacher, dates and attachments',
                'Answers: submissions, resubmissions, marks, remarks and uploaded files',
                'Everything else: classes, subjects, sessions, notifications and the activity log',
              ].map((line) => (
                <div key={line} className="col-12 col-md-6 d-flex gap-2">
                  <HardDriveDownload size={16} className="text-primary flex-shrink-0 mt-1" />
                  <span className="wrap-title">{line}</span>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </>
  );
}
