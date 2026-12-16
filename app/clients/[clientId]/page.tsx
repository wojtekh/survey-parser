'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import AddSurveyModal, { SurveyEntry } from './AddSurveyModal';
import { useClient } from './client';
import { SurveyRow } from '@/app/surveys/SurveyRow';

function SurveySection({ clientId, clientName }: { clientId: string; clientName: string }) {
  const [linked, setLinked] = useState<SurveyEntry[] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetch(`/api/clients/${clientId}/surveys`)
      .then((res) => res.json())
      .then((body) => setLinked(body.linked ?? []))
      .catch(() => setLinked([]));
  }

  useEffect(load, [clientId]);

  async function unlink(spreadsheetId: string) {
    setUnlinkingId(spreadsheetId);
    try {
      const res = await fetch(`/api/clients/${clientId}/surveys`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spreadsheet_id: spreadsheetId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Failed to unlink survey.');
      setLinked((prev) => (prev ? prev.filter((s) => s.spreadsheetId !== spreadsheetId) : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlink survey.');
    } finally {
      setUnlinkingId(null);
    }
  }

  return (
    <div className="cw-card stack">
      <div className="cw-section-title">
        Surveys <span className="count">{linked?.length ?? 0}</span>
      </div>

      {error && (
        <p className="error-text" style={{ fontSize: 12 }}>
          {error}
        </p>
      )}

      {linked === null ? (
        <p style={{ fontSize: 13, color: 'var(--cw-text-tertiary)' }}>Loading…</p>
      ) : linked.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--cw-text-tertiary)' }}>No surveys linked yet.</p>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {linked.map((s) => (
            <SurveyRow
              key={s.spreadsheetId}
              survey={s}
              deleting={unlinkingId === s.spreadsheetId}
              onDelete={() => unlink(s.spreadsheetId)}
              deleteLabel="Unlink"
            />
          ))}
        </div>
      )}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="cw-btn cw-btn-primary" onClick={() => setShowAdd(true)}>
          + Add survey
        </button>
      </div>

      {showAdd && (
        <AddSurveyModal
          clientId={clientId}
          clientName={clientName}
          linkedSurveys={linked ?? []}
          onClose={() => setShowAdd(false)}
          onChanged={load}
        />
      )}
    </div>
  );
}

export default function ClientSurveysPage() {
  const clientId = useParams().clientId as string;
  const { client } = useClient(clientId);
  if (!client) return null; // the layout shows Loading / the error
  return <SurveySection clientId={client.clientId} clientName={client.name} />;
}
