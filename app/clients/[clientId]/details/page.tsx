'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { notifyClientsChanged } from '../../layout';
import { useClient, ConfirmModal } from '../client';

export default function ClientDetailsPage() {
  const clientId = useParams().clientId as string;
  const router = useRouter();
  const { client, setClient, error: loadError } = useClient(clientId);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmingDeleteClient, setConfirmingDeleteClient] = useState(false);
  const [deletingClient, setDeletingClient] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Fill the form once the client arrives, and again after a save reloads it.
  useEffect(() => {
    if (!client) return;
    setEditName(client.name);
    setEditEmail(client.contactEmail);
    setEditPhone(client.contactPhone);
  }, [client]);

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    setSavingEdit(true);
    setSaveError(null);
    setSavedMessage(null);
    try {
      const res = await fetch(`/api/clients/${clientId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), contact_email: editEmail.trim(), contact_phone: editPhone.trim() }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Failed to save.');
      setClient(body.client);
      notifyClientsChanged();
      setSavedMessage('Saved.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function deleteClient() {
    setDeletingClient(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/clients/${clientId}`, { method: 'DELETE' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Failed to delete client.');
      notifyClientsChanged();
      router.push('/clients');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete client.');
      setDeletingClient(false);
    }
  }

  if (loadError) return <p className="error-text">{loadError}</p>;
  if (!client) return <p style={{ fontSize: 13, color: 'var(--cw-text-tertiary)' }}>Loading…</p>;

  return (
    <>
        <form className="cw-card stack" onSubmit={saveEdit} style={{ maxWidth: 480 }}>
          <div>
            <label>Client name</label>
            <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} required />
          </div>
          <div>
            <label>Contact email</label>
            <input type="text" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
          </div>
          <div>
            <label>Contact phone</label>
            <input type="text" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            {savedMessage && <span style={{ fontSize: 12, color: 'var(--cw-text-tertiary)' }}>{savedMessage}</span>}
            <button type="submit" className="cw-btn cw-btn-primary" disabled={savingEdit || !editName.trim()}>
              {savingEdit ? 'Saving…' : 'Save'}
            </button>
          </div>
          {saveError && <p className="error-text" style={{ fontSize: 12, margin: 0 }}>{saveError}</p>}
        </form>

      <div className="cw-card stack" style={{ maxWidth: 480 }}>
        <div className="cw-section-title">Delete this client</div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="cw-btn cw-btn-danger" onClick={() => setConfirmingDeleteClient(true)}>
            Delete client
          </button>
        </div>
      </div>

      {confirmingDeleteClient && (
        <ConfirmModal
          title={`Delete ${client.name}?`}
          body={`This revokes the client's Cognee identity (and its ${client.agents.length} voice agent${client.agents.length === 1 ? '' : 's'}' access to it), and permanently removes this client. This cannot be undone.`}
          confirmLabel="Delete client"
          busy={deletingClient}
          onConfirm={deleteClient}
          onCancel={() => setConfirmingDeleteClient(false)}
        />
      )}
      {deleteError && <p className="error-text">{deleteError}</p>}
    </>
  );
}
