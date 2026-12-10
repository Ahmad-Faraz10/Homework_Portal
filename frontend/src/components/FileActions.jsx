import React, { useEffect, useState } from 'react';
import { Alert, Button, Modal, Spinner } from 'react-bootstrap';
import { downloadFile, openFilePreview } from '../services/api.js';

const isImage = (mimeType, name) =>
  /^image\//i.test(mimeType || '') || /\.(png|jpe?g|webp|gif)$/i.test(name || '');
const isPdf = (mimeType, name) => /pdf/i.test(mimeType || '') || /\.pdf$/i.test(name || '');
const isText = (mimeType, name) => /^text\//i.test(mimeType || '') || /\.txt$/i.test(name || '');

const sizeLabel = (bytes) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * View + download buttons for uploaded homework documents.
 *
 * Files are protected, so both actions fetch the blob with the bearer token
 * instead of linking straight to /api/files/*. Viewing renders the document
 * in-app (image, PDF or text) so nobody has to download it just to read it.
 */
/**
 * Shows pictures straight away so nobody has to click View to read them.
 * PDFs and documents keep the View/Download buttons.
 */
export function InlineFiles({ files, title = 'Document', size = 'sm' }) {
  const list = Array.isArray(files) ? files : [];
  const imageFiles = list.filter((file) => isImage(file.mimeType, file.fileName));
  const otherFiles = list.filter((file) => !isImage(file.mimeType, file.fileName));
  const [shown, setShown] = useState([]);
  const [failed, setFailed] = useState([]);
  const key = imageFiles.map((file) => file.id).join('|');

  useEffect(() => {
    let cancelled = false;
    const made = [];
    setShown([]);
    setFailed([]);
    (async () => {
      for (const file of imageFiles) {
        try {
          const opened = await openFilePreview(file.url, file.fileName);
          made.push(opened.objectUrl);
          if (cancelled) return;
          setShown((current) => [...current, { ...file, objectUrl: opened.objectUrl }]);
        } catch (err) {
          if (!cancelled) setFailed((current) => [...current, file.fileName]);
        }
      }
    })();
    return () => {
      cancelled = true;
      made.forEach((url) => URL.revokeObjectURL(url));
    };
    // Only reload the pictures when the set of files changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!list.length) return null;

  return (
    <>
      {shown.length > 0 && (
        <div className="d-flex flex-wrap gap-2 mb-2">
          {shown.map((file) => (
            <figure key={file.id} className="mb-0">
              <img
                src={file.objectUrl}
                alt={file.fileName}
                className="rounded border"
                style={{ maxHeight: 280, maxWidth: '100%' }}
              />
              <figcaption className="text-muted text-truncate" style={{ fontSize: '.72rem', maxWidth: 220 }}>
                {file.fileName}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {failed.length > 0 && (
        <div className="text-muted small mb-2">Could not show {failed.join(', ')}. Use View below.</div>
      )}
      {otherFiles.length > 0 && <FileActions files={otherFiles} title={title} size={size} />}
    </>
  );
}

export default function FileActions({ files, size = 'sm', empty = null, title = 'Document' }) {
  const list = Array.isArray(files) ? files : [];
  const [preview, setPreview] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [previewError, setPreviewError] = useState('');

  // Release the blob URL when the preview closes or another file opens.
  useEffect(() => {
    if (!preview?.objectUrl) return undefined;
    const { objectUrl } = preview;
    return () => URL.revokeObjectURL(objectUrl);
  }, [preview]);

  const view = async (file) => {
    setError('');
    setBusyId(file.id);
    try {
      const opened = await openFilePreview(file.url, file.fileName);
      setPreviewError('');
      setPreview({ ...opened, id: file.id, url: file.url, fileName: opened.name || file.fileName });
    } catch (err) {
      setError(err.message || 'Could not open this document');
    } finally {
      setBusyId(null);
    }
  };

  const save = async (file) => {
    setError('');
    setBusyId(file.id);
    try {
      await downloadFile(file.url, file.fileName);
    } catch (err) {
      setError(err.message || 'Could not download this document');
    } finally {
      setBusyId(null);
    }
  };

  const saveFromPreview = async () => {
    if (!preview) return;
    setPreviewError('');
    try {
      await downloadFile(preview.url, preview.fileName);
    } catch (err) {
      setPreviewError(err.message || 'Could not download this document');
    }
  };

  if (!list.length) return empty;

  const shownName = preview ? preview.name || preview.fileName : '';
  const canEmbed = preview && (isImage(preview.mimeType, shownName) || isPdf(preview.mimeType, shownName) || isText(preview.mimeType, shownName));

  return (
    <>
      <div className="d-flex flex-column gap-2">
        {list.map((file) => (
          <div key={file.id} className="d-flex flex-wrap align-items-center gap-2">
            <span className="small text-truncate" style={{ maxWidth: 240 }} title={file.fileName}>
              📄 {file.fileName}
            </span>
            {file.size ? <span className="text-muted" style={{ fontSize: '0.75rem' }}>{sizeLabel(file.size)}</span> : null}
            <Button
              size={size}
              variant="outline-primary"
              disabled={busyId === file.id}
              onClick={() => view(file)}
              aria-label={`View ${file.fileName}`}
            >
              {busyId === file.id ? <Spinner size="sm" animation="border" /> : '👁 View'}
            </Button>
            <Button
              size={size}
              variant="outline-secondary"
              disabled={busyId === file.id}
              onClick={() => save(file)}
              aria-label={`Download ${file.fileName}`}
            >
              ⬇ Download
            </Button>
          </div>
        ))}
      </div>

      {error && (
        <Alert variant="warning" className="py-2 small mt-2 mb-0">
          {error}
        </Alert>
      )}

      <Modal show={Boolean(preview)} onHide={() => setPreview(null)} size="lg" centered scrollable>
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0 text-truncate">{shownName || title}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {previewError && <Alert variant="warning" className="py-2 small">{previewError}</Alert>}
          {canEmbed && isImage(preview.mimeType, shownName) && (
            <img src={preview.objectUrl} alt={shownName} className="img-fluid d-block mx-auto rounded" />
          )}
          {canEmbed && !isImage(preview.mimeType, shownName) && (
            <iframe
              title={shownName || title}
              src={preview.objectUrl}
              style={{ width: '100%', height: '70vh', border: 0 }}
            />
          )}
          {preview && !canEmbed && (
            <Alert variant="secondary" className="mb-0">
              This file type cannot be shown here. Use Download to open it on your device.
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" size="sm" onClick={() => setPreview(null)}>
            Close
          </Button>
          <Button variant="primary" size="sm" onClick={saveFromPreview}>
            ⬇ Download
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
