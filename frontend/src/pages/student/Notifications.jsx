import React, { useState } from 'react';
import { Button, Card, Form, ListGroup } from 'react-bootstrap';
import { apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, PaginationBar, EmptyState, StatusPill, formatDateTime } from '../../components/ui.jsx';

export default function StudentNotifications() {
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const query = `page=${page}&limit=10${unreadOnly ? '&unread=true' : ''}`;
  const { data, loading, error, reload } = useFetch(() => apiGet(`/notifications?${query}`), [page, unreadOnly]);

  const items = data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  const markRead = async (id) => {
    await apiPatch(`/notifications/${id}/read`);
    reload();
  };

  const markAll = async () => {
    await apiPatch('/notifications/read-all');
    reload();
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={`${data?.unreadCount ?? 0} unread`}
        actions={<Button variant="outline-primary" onClick={markAll} disabled={!data?.unreadCount}>Mark all as read</Button>}
      />
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Form.Check
            type="switch"
            id="unread-only"
            label="Show unread only"
            checked={unreadOnly}
            onChange={(event) => { setPage(1); setUnreadOnly(event.target.checked); }}
            className="mb-3"
          />
          {loading && !data ? <Loader /> : items.length === 0 ? (
            <EmptyState title="No notifications" hint="Homework, marks and approval updates appear here." />
          ) : (
            <ListGroup variant="flush">
              {items.map((item) => (
                <ListGroup.Item key={item.id} className={item.isRead ? '' : 'bg-light'}>
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div>
                      <div className="fw-semibold small">
                        {item.title} {!item.isRead ? <StatusPill status="NEW" /> : null}
                      </div>
                      <div className="small text-muted">{item.message}</div>
                      <div className="small text-muted">{formatDateTime(item.createdAt)}</div>
                    </div>
                    {!item.isRead ? (
                      <Button size="sm" variant="outline-secondary" onClick={() => markRead(item.id)}>Mark read</Button>
                    ) : null}
                  </div>
                </ListGroup.Item>
              ))}
            </ListGroup>
          )}
          <PaginationBar page={pagination.page || page} limit={pagination.limit || 10} total={pagination.total || 0} onChange={setPage} />
        </Card.Body>
      </Card>
    </>
  );
}
