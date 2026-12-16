'use client';

import { useParams } from 'next/navigation';
import { useClient, monogram } from './client';

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const clientId = useParams().clientId as string;
  const { client, error } = useClient(clientId);

  if (error) return <p className="error-text">{error}</p>;
  if (!client) return <p style={{ fontSize: 13, color: 'var(--cw-text-tertiary)' }}>Loading…</p>;

  const badgeClass =
    client.kbStatus === 'provisioned'
      ? 'cw-badge cw-badge-success'
      : client.kbStatus === 'error'
        ? 'cw-badge cw-badge-alert'
        : 'cw-badge cw-badge-info';
  const badgeText = !client.kbEnabled
    ? 'Survey only'
    : client.kbStatus === 'provisioned'
      ? 'Knowledge base ready'
      : client.kbStatus === 'error'
        ? 'Knowledge base error'
        : 'Knowledge base pending';

  return (
    <>
      <div className="cw-header">
        <div className="cw-header-avatar">{monogram(client.name)}</div>
        <div style={{ flex: 1 }}>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 10 }}>
            <h1 className="cw-header-title">{client.name}</h1>
            <span className={badgeClass}>{badgeText}</span>
          </div>
          <div className="cw-header-sub">
            {client.contactEmail || 'no contact email'} · {client.contactPhone || 'no phone'}
          </div>
        </div>
      </div>
      {client.lastError && <p className="error-text">{client.lastError}</p>}
      {children}
    </>
  );
}
