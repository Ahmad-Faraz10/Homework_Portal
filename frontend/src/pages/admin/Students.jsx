import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiDelete, apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { useToast } from '../../context/ToastContext.jsx';
import FileActions from '../../components/FileActions.jsx';
import { DataTable, ErrorAlert, Loader, PageHeader, StatCard, StatusPill, formatDate, formatDateTime } from '../../components/ui.jsx';
import { CheckCircle2, Clock3, GraduationCap } from 'lucide-react';
import { CLASS_LEVELS } from '../../config/academics.js';

/** Text the admin can send to the parent's mobile number. */
const summaryFor = (detail) => {
  if (!detail) return '';
  const lines = [
    `School homework report`,
    `Student: ${detail.student.name}`,
    `Class: ${detail.student.className || '—'}`,
    `Login number: ${detail.student.mobile || '—'}`,
    `Overall: ${typeof detail.percentage === 'number' ? `${detail.percentage}%` : 'no marks yet'}`,
    '',
  ];
  (detail.results || []).forEach((item) => {
    const marks = typeof item.marks === 'number' ? `${item.marks}/${item.maxMarks}` : 'not checked';
    lines.push(`• ${item.title} (${item.subject}): ${marks}${item.comment ? ` — ${item.comment}` : ''}`);
  });
  return lines.join('\n');
};

/**
 * WhatsApp needs the country code in front of the number, otherwise it cannot find the contact.
 * Indian numbers are dialled as 91 + the 10 digits, so "98765 43210" becomes "919876543210".
 */
const whatsappDigits = (mobile) => {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 10) return `91${digits}`;
  return digits.startsWith('91') ? digits : `91${digits}`;
};

const whatsappLabel = (digits) => (digits ? `+${digits.slice(0, 2)} ${digits.slice(2)}` : '');

/** Admin sees every student, approves new accounts, reads answers and shares reports. */
export default function AdminStudents() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/students'), []);
  const pending = useFetch(() => apiGet('/admin/students/pending'), []);
  const classRequests = useFetch(() => apiGet('/admin/students/class-requests'), []);

  const all = data?.students || [];
  const waiting = pending.data?.students || [];
  const classWaiting = classRequests.data?.students || [];

  const students = all
    .filter((student) => (classFilter ? student.classLevel === classFilter : true))
    .filter((student) => {
      const term = search.trim().toLowerCase();
      if (!term) return true;
      return [student.name, student.mobile, student.className, student.parentName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term);
    })
    .sort((a, b) => {
      if (sort === 'name') return String(a.name).localeCompare(String(b.name));
      const left = new Date(a.joinedAt || 0).getTime();
      const right = new Date(b.joinedAt || 0).getTime();
      return sort === 'oldest' ? left - right : right - left;
    });

  const refreshAll = () => {
    reload();
    pending.reload();
    classRequests.reload();
  };

  const openProfile = async (student) => {
    setSelected(student);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await apiGet(`/admin/students/${student.id}`));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const decide = async (student, approvalStatus) => {
    setBusyId(student.id);
    try {
      const response = await apiPatch(`/admin/students/${student.id}/approval`, { approvalStatus });
      toast.success(response.message || 'Student updated');
      setSelected(null);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const decideClass = async (student, decision) => {
    setBusyId(student.id);
    try {
      const response = await apiPatch(`/admin/students/${student.id}/class-change`, { decision });
      toast.success(response.message || 'Class change updated');
      refreshAll();
      if (selected) openProfile(selected);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const removePermanently = async (student) => {
    if (
      !window.confirm(
        `Delete ${student.name} permanently? The account and every homework answer will be erased. This cannot be undone.`
      )
    ) {
      return;
    }
    setBusyId(student.id);
    try {
      const response = await apiDelete(`/admin/students/${student.id}/permanent`);
      toast.success(response.message || 'Student deleted');
      setSelected(null);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleAccount = async (student) => {
    const removing = student.status === 'ACTIVE';
    if (removing && !window.confirm(`Deactivate ${student.name}? They will not be able to sign in.`)) return;
    setBusyId(student.id);
    try {
      const response = removing
        ? await apiDelete(`/admin/users/${student.id}`)
        : await apiPatch(`/admin/users/${student.id}/restore`);
      toast.success(response.message || 'Account updated');
      setSelected(null);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const share = async (student, channel) => {
    const text = summaryFor(detail);
    if (channel === 'whatsapp') {
      const digits = whatsappDigits(student.mobile);
      if (!digits) {
        toast.error('This student has no mobile number saved.');
        return;
      }
      const url = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
      window.open(url, '_blank', 'noopener');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Report copied. Paste it in any message.');
    } catch (err) {
      toast.error('Could not copy the report on this device');
    }
  };

  const waDigits = whatsappDigits(detail?.student?.mobile);

  return (
    <>
      <PageHeader
        title="Students"
        subtitle="Approve new accounts, read homework answers and share reports with parents."
      />
      <ErrorAlert message={error} onRetry={refreshAll} />

      <Row className="g-3 mb-3">
        <Col sm={3}><StatCard label="All students" value={all.length} icon={<GraduationCap size={19} strokeWidth={1.9} />} tone="brand" hint="Registered accounts" /></Col>
        <Col sm={3}><StatCard label="Waiting for approval" value={waiting.length} icon={<Clock3 size={19} strokeWidth={1.9} />} tone="warn" hint="Cannot see homework yet" /></Col>
        <Col sm={3}><StatCard label="Class change requests" value={classWaiting.length} icon={<Clock3 size={19} strokeWidth={1.9} />} tone="warn" hint="Need your decision" /></Col>
        <Col sm={3}>
          <StatCard
            label="Approved"
            value={all.filter((student) => student.approvalStatus === 'APPROVED').length}
            icon={<CheckCircle2 size={19} strokeWidth={1.9} />}
            tone="ok"
            hint="Can open homework"
          />
        </Col>
      </Row>

      <Card className="border-0 shadow-sm mb-4">
        <Card.Body>
          <h2 className="h6 fw-semibold mb-1">New accounts waiting for approval</h2>
          <p className="text-muted small">
            A new student cannot see homework until you approve the account here.
          </p>
          {pending.loading ? (
            <Loader />
          ) : waiting.length === 0 ? (
            <Alert variant="light" className="mb-0 small">No new accounts are waiting.</Alert>
          ) : (
            <div className="d-grid gap-2">
              {waiting.map((student) => (
                <div key={student.id} className="border rounded-3 p-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <div className="fw-semibold">{student.name}</div>
                    <div className="text-muted small">
                      {student.className || 'No class'} · mobile {student.mobile || '—'} · parent {student.parentName || '—'}
                    </div>
                    <div className="text-muted" style={{ fontSize: '.72rem' }}>
                      Registered {formatDateTime(student.joinedAt)}
                    </div>
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    <Button size="sm" variant="success" disabled={busyId === student.id} onClick={() => decide(student, 'APPROVED')}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline-secondary" disabled={busyId === student.id} onClick={() => decide(student, 'REJECTED')}>
                      Reject
                    </Button>
                    <Button size="sm" variant="outline-danger" disabled={busyId === student.id} onClick={() => removePermanently(student)}>
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card.Body>
      </Card>

      <Card className="border-0 shadow-sm mb-4">
        <Card.Body>
          <h2 className="h6 fw-semibold mb-1">Class change requests</h2>
          <p className="text-muted small">
            A student keeps the old class and its homework until you approve the new class.
          </p>
          {classRequests.loading ? (
            <Loader />
          ) : classWaiting.length === 0 ? (
            <Alert variant="light" className="mb-0 small">No class change requests are waiting.</Alert>
          ) : (
            <div className="d-grid gap-2">
              {classWaiting.map((student) => (
                <div key={student.id} className="border rounded-3 p-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <div className="fw-semibold">{student.name}</div>
                    <div className="text-muted small">
                      {student.className || 'No class'} → <strong>{student.pendingClassName}</strong> · mobile {student.mobile || '—'}
                    </div>
                    <div className="text-muted" style={{ fontSize: '.72rem' }}>
                      Requested {formatDateTime(student.pendingClassRequestedAt)}
                    </div>
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    <Button size="sm" variant="success" disabled={busyId === student.id} onClick={() => decideClass(student, 'APPROVE')}>
                      Approve class change
                    </Button>
                    <Button size="sm" variant="outline-secondary" disabled={busyId === student.id} onClick={() => decideClass(student, 'REJECT')}>
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card.Body>
      </Card>

      <Card className="border-0 shadow-sm">
        <Card.Body>
          <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
            <h2 className="h6 fw-semibold mb-0">All students</h2>
            <div className="d-flex flex-wrap gap-2">
              <Form.Select
                size="sm"
                style={{ maxWidth: 160 }}
                value={classFilter}
                onChange={(event) => setClassFilter(event.target.value)}
                aria-label="Filter by class"
              >
                <option value="">All classes</option>
                {(data?.classes || CLASS_LEVELS).map((level) => (
                  <option key={level} value={level}>Class {level}</option>
                ))}
              </Form.Select>
              <Form.Select
                size="sm"
                style={{ maxWidth: 190 }}
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort students"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="name">Name A–Z</option>
              </Form.Select>
              <Form.Control
                size="sm"
                style={{ maxWidth: 220 }}
                placeholder="Search name or mobile"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <Loader />
          ) : (
            <DataTable
              rows={students}
              empty="No students found"
              rowKey={(row) => row.id}
              columns={[
                {
                  label: 'Name',
                  render: (row) => (
                    <div>
                      <div className="fw-semibold">{row.name}</div>
                      <div className="text-muted small">Parent: {row.parentName || '—'}</div>
                    </div>
                  ),
                },
                {
                  label: 'Class',
                  render: (row) => (
                    <div>
                      <div>{row.className || '—'}</div>
                      {row.pendingClassName && (
                        <div className="small text-warning-emphasis">→ {row.pendingClassName} (pending)</div>
                      )}
                    </div>
                  ),
                },
                { label: 'Login mobile', render: (row) => row.mobile || '—' },
                { label: 'Answers', render: (row) => row.submittedCount ?? 0 },
                { label: 'Registered', render: (row) => formatDateTime(row.joinedAt) },
                { label: 'Approval', render: (row) => <StatusPill status={row.approvalStatus} /> },
                { label: 'Account', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: '',
                  render: (row) => (
                    <div className="d-flex flex-wrap gap-2 justify-content-end">
                      <Button size="sm" variant="outline-primary" onClick={() => openProfile(row)}>View</Button>
                      {row.approvalStatus === 'PENDING' && (
                        <Button size="sm" variant="success" disabled={busyId === row.id} onClick={() => decide(row, 'APPROVED')}>
                          Approve
                        </Button>
                      )}
                      <Button size="sm" variant="outline-danger" disabled={busyId === row.id} onClick={() => removePermanently(row)}>
                        Delete
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Card.Body>
      </Card>

      <Modal show={Boolean(selected)} onHide={() => setSelected(null)} centered size="lg" scrollable>
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">Student profile</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {detailLoading && <Loader />}
          {!detailLoading && detail && (
            <>
              <dl className="row mb-3 small">
                <dt className="col-5 col-sm-4">Name</dt><dd className="col-7 col-sm-8 fw-semibold">{detail.student.name}</dd>
                <dt className="col-5 col-sm-4">Class</dt><dd className="col-7 col-sm-8">{detail.student.className || '—'}</dd>
                {detail.student.pendingClassName && (
                  <>
                    <dt className="col-5 col-sm-4">Requested class</dt>
                    <dd className="col-7 col-sm-8 text-warning-emphasis fw-semibold">
                      {detail.student.pendingClassName} (waiting for approval)
                    </dd>
                  </>
                )}
                <dt className="col-5 col-sm-4">Login mobile</dt><dd className="col-7 col-sm-8">{detail.student.mobile || '—'}</dd>
                <dt className="col-5 col-sm-4">Password</dt>
                <dd className="col-7 col-sm-8">
                  {detail.student.password || 'Student chose their own password'}
                </dd>
                <dt className="col-5 col-sm-4">Parent</dt><dd className="col-7 col-sm-8">{detail.student.parentName || '—'}</dd>
                <dt className="col-5 col-sm-4">Overall marks</dt>
                <dd className="col-7 col-sm-8">{typeof detail.percentage === 'number' ? `${detail.percentage}%` : 'No marks yet'}</dd>
                <dt className="col-5 col-sm-4">Approval</dt><dd className="col-7 col-sm-8"><StatusPill status={detail.student.approvalStatus} /></dd>
                <dt className="col-5 col-sm-4">Registered</dt><dd className="col-7 col-sm-8">{formatDateTime(detail.student.joinedAt)}</dd>
              </dl>

              <div className="d-flex flex-wrap gap-2 mb-3">
                <Button
                  as="a"
                  size="sm"
                  variant="outline-success"
                  href={waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(summaryFor(detail))}` : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    if (!waDigits) {
                      event.preventDefault();
                      toast.error('This student has no mobile number saved.');
                    }
                  }}
                >
                  Share on WhatsApp
                </Button>
                <Button size="sm" variant="outline-secondary" onClick={() => share(detail.student, 'copy')}>
                  Copy report
                </Button>
              </div>
              <div className="small text-muted mb-3">
                {waDigits
                  ? `WhatsApp opens for ${whatsappLabel(waDigits)}`
                  : 'No mobile number saved, so WhatsApp cannot open for this student.'}
              </div>

              <h3 className="h6 fw-semibold">Homework answers and remarks</h3>
              {detail.results?.length ? (
                <div className="d-grid gap-2">
                  {detail.results.map((item) => (
                    <div key={item.id} className="border rounded-3 p-2">
                      <div className="d-flex justify-content-between flex-wrap gap-1">
                        <span className="fw-semibold small">{item.title} · {item.subject}</span>
                        <span className="small">
                          {typeof item.marks === 'number' ? `${item.marks} / ${item.maxMarks}` : 'Not checked'}
                        </span>
                      </div>
                      <div className="text-muted" style={{ fontSize: '.72rem' }}>
                        Sent {formatDateTime(item.submittedAt)} · <StatusPill status={item.status} />
                      </div>
                      {item.answerText && (
                        <div className="small mt-1 prose">{item.answerText}</div>
                      )}
                      {item.answerFiles?.length > 0 && (
                        <div className="mt-1">
                          <FileActions
                            files={item.answerFiles.map((file) => ({ ...file, fileName: file.name }))}
                            title={`${detail.student.name} uploaded`}
                          />
                        </div>
                      )}
                      {item.comment && <div className="small mt-1"><strong>Teacher remark:</strong> {item.comment}</div>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted small mb-0">This student has not sent any answers yet.</p>
              )}
            </>
          )}
        </Modal.Body>
        <Modal.Footer className="flex-wrap gap-2">
          {selected && detail?.student?.pendingClassName && (
            <>
              <Button variant="success" size="sm" disabled={busyId === selected.id} onClick={() => decideClass(detail.student, 'APPROVE')}>
                Approve class change
              </Button>
              <Button variant="outline-secondary" size="sm" disabled={busyId === selected.id} onClick={() => decideClass(detail.student, 'REJECT')}>
                Reject class change
              </Button>
            </>
          )}
          {selected && selected.approvalStatus === 'PENDING' && (
            <Button variant="success" size="sm" disabled={busyId === selected.id} onClick={() => decide(selected, 'APPROVED')}>
              Approve account
            </Button>
          )}
          {selected && (
            <>
              <Button
                variant={selected.status === 'ACTIVE' ? 'outline-danger' : 'outline-success'}
                size="sm"
                disabled={busyId === selected.id}
                onClick={() => toggleAccount(selected)}
              >
                {selected.status === 'ACTIVE' ? 'Deactivate' : 'Restore'}
              </Button>
              <Button variant="danger" size="sm" disabled={busyId === selected.id} onClick={() => removePermanently(selected)}>
                Delete permanently
              </Button>
            </>
          )}
          <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>Close</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
