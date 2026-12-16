'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AgentPromptsPanel, readJson, type SurveyIndexEntry } from '@/app/surveys/SurveyRow';

interface AgentRow {
  survey: SurveyIndexEntry;
  kind: 'screener' | 'simple' | 'error';
  hasPrompts: boolean;
  workflowId: number | null;
  error?: string;
}

// One Dograh agent per survey. Simple (flat) surveys have no screener, so the
// prompts route cannot generate for them -- ask the survey first, and read the
// prompts only when some were saved (that is where the Dograh id lives).
async function loadRow(survey: SurveyIndexEntry): Promise<AgentRow> {
  const id = encodeURIComponent(survey.spreadsheetId);
  try {
    const detail = await readJson(await fetch(`/api/surveys/${id}`), 'Could not load this survey.');
    if (!detail.screener) return { survey, kind: 'simple', hasPrompts: false, workflowId: null };
    let workflowId: number | null = null;
    if (detail.hasPrompts) {
      const p = await readJson(await fetch(`/api/surveys/${id}/prompts`), 'Could not load the agent prompts.');
      workflowId = typeof p.prompts?.dograhWorkflowId === 'number' ? p.prompts.dograhWorkflowId : null;
    }
    return { survey, kind: 'screener', hasPrompts: Boolean(detail.hasPrompts), workflowId };
  } catch (err) {
    return {
      survey,
      kind: 'error',
      hasPrompts: false,
      workflowId: null,
      error: err instanceof Error ? err.message : 'Could not load this survey.',
    };
  }
}

function statusText(row: AgentRow): string {
  if (row.kind === 'simple') return 'Simple survey — agents are built from screener surveys only';
  if (row.kind === 'error') return row.error ?? 'Could not load';
  if (row.workflowId) return `In Dograh · agent ${row.workflowId}`;
  if (row.hasPrompts) return 'Prompts saved · not in Dograh yet';
  return 'No agent yet';
}

function AgentCard({ row }: { row: AgentRow }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="question-item" style={{ display: 'block' }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div style={{ minWidth: 0, flex: '1 1 240px', overflowWrap: 'anywhere' }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{row.survey.name}</div>
          <div
            className={row.kind === 'error' ? 'error-text' : undefined}
            style={{ fontSize: 12, color: row.kind === 'error' ? undefined : 'var(--text-secondary)' }}
          >
            {statusText(row)}
          </div>
        </div>
        {row.kind === 'screener' && (
          <button className="btn" onClick={() => setOpen(!open)}>
            {open ? 'Hide' : 'Edit agent'}
          </button>
        )}
      </div>
      {open && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <AgentPromptsPanel spreadsheetId={row.survey.spreadsheetId} hasSaved={row.hasPrompts} />
        </div>
      )}
    </div>
  );
}

export default function SurveyAgentsPage() {
  const clientId = useParams().clientId as string;
  const [rows, setRows] = useState<AgentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const body = await readJson(await fetch(`/api/clients/${clientId}/surveys`), 'Could not load the surveys.');
        const linked: SurveyIndexEntry[] = body.linked ?? [];
        setRows(await Promise.all(linked.map(loadRow)));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load the surveys.');
      }
    })();
  }, [clientId]);

  return (
    <div className="cw-card stack">
      <div className="cw-section-title">
        Survey agents <span className="count">{rows?.length ?? 0}</span>
      </div>
      <p style={{ fontSize: 13, color: 'var(--cw-text-tertiary)', margin: 0 }}>
        One Dograh voice agent per survey. Edit its prompts, save, then create or update it in Dograh.
      </p>
      {error ? (
        <p className="error-text">{error}</p>
      ) : rows === null ? (
        <p style={{ fontSize: 13, color: 'var(--cw-text-tertiary)' }}>Loading…</p>
      ) : rows.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--cw-text-tertiary)' }}>
          No surveys linked yet. Add one on the <Link href={`/clients/${clientId}`}>Surveys</Link> page.
        </p>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {rows.map((r) => (
            <AgentCard key={r.survey.spreadsheetId} row={r} />
          ))}
        </div>
      )}
    </div>
  );
}
