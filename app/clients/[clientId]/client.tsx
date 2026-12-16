'use client';

import { useEffect, useState } from 'react';

export interface ClientAgent {
  name: string;
  agentId: string;
  agentEmail: string;
}

export interface Client {
  clientId: string;
  name: string;
  contactEmail: string;
  contactPhone: string;
  kbEnabled: boolean;
  kbStatus: 'none' | 'pending' | 'provisioned' | 'error';
  agents: ClientAgent[];
  lastError: string | null;
  createdAt: string;
}

export function monogram(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function ConfirmModal({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  busy,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  return (
    <div className="cw-modal-backdrop" onClick={onCancel}>
      <div className="cw-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{body}</p>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="cw-btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button className="cw-btn cw-btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Load one client, and load it again when another page announces a change
 * (the details page renames it; the header and the rail must follow).
 */
export function useClient(clientId: string) {
  const [client, setClient] = useState<Client | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function load() {
      fetch(`/api/clients/${clientId}`)
        .then(async (res) => {
          const body = await res.json();
          if (!res.ok) throw new Error(body.error ?? 'Failed to load client.');
          setClient(body.client);
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load client.'));
    }
    load();
    window.addEventListener('cw:clients-changed', load);
    return () => window.removeEventListener('cw:clients-changed', load);
  }, [clientId]);

  return { client, setClient, error };
}
