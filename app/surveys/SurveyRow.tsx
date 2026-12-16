'use client';

import { useState } from 'react';
import type { ParsedScreener } from '@/lib/generateScreener';

/**
 * Read a JSON API response, or throw a message a human can act on.
 *
 * Every handler below used to call res.json() BEFORE checking res.ok. That
 * works while the server answers in JSON. It breaks the moment something
 * upstream answers with an HTML error page instead -- a proxy timeout, a
 * crashed container, a 413 from a reverse proxy. res.json() then throws
 * first, and the user reads "Unexpected token '<'" instead of what went
 * wrong. So: read the body as text, check the status, and only then try to
 * parse it.
 */
export async function readJson(res: Response, fallback: string): Promise<any> {
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON. An HTML error page, or an empty body. Handled below.
  }

  if (!res.ok) {
    if (typeof body?.error === 'string') throw new Error(body.error);
    if (res.status === 408 || res.status === 504) {
      throw new Error('The server took too long and timed out. Try a smaller document.');
    }
    if (res.status === 413) {
      throw new Error('That upload is too large for the server to accept.');
    }
    throw new Error(`${fallback} (HTTP ${res.status})`);
  }

  if (body === null) {
    throw new Error(`${fallback} The server sent a response this page could not read.`);
  }
  return body;
}
/**
 * Edit the three Dograh node prompts for this survey's agent, then get the
 * create/definition body to POST.
 *
 * Shown AFTER the push, and deliberately not auto-created: the prompt is the
 * one genuinely per-survey part of an agent, and the part most likely to need
 * tuning once a real call has been heard. Creating an agent blind means
 * delete-and-recreate cycles in the Dograh dashboard.
 *
 * Prompts are saved to the survey's own sheet (a "prompts" tab), so an edit
 * survives a reload and can be revised later without re-parsing the document.
 */
export function AgentPromptsPanel({
  spreadsheetId,
  hasSaved,
}: {
  spreadsheetId: string;
  hasSaved?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'saving'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [start, setStart] = useState('');
  const [agent, setAgent] = useState('');
  const [end, setEnd] = useState('');
  const [name, setName] = useState('');
  const [toolUuid, setToolUuid] = useState('');
  const [toolName, setToolName] = useState('get_next_screener_question');
  const [interviewerName, setInterviewerName] = useState('Alex');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [definition, setDefinition] = useState<unknown>(null);
  const [defCopied, setDefCopied] = useState(false);
  const [workflowId, setWorkflowId] = useState<number | null>(null);
  const [pushing, setPushing] = useState(false);
  const [pushResult, setPushResult] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  async function load() {
    setState('loading');
    setError(null);
    try {
      const res = await fetch(`/api/surveys/${encodeURIComponent(spreadsheetId)}/prompts`);
      const body = await readJson(res, 'Could not load the agent prompts.');
      setStart(body.prompts.start ?? '');
      setAgent(body.prompts.agent ?? '');
      setEnd(body.prompts.end ?? '');
      setToolUuid(body.prompts.toolUuid ?? '');
      setToolName(body.prompts.toolName ?? 'get_next_screener_question');
      setInterviewerName(body.prompts.interviewerName ?? 'Alex');
      setName(body.suggestedName ?? body.prompts.name ?? '');
      setSavedAt(body.saved ? body.prompts.updatedAt : null);
      setWorkflowId(typeof body.prompts.dograhWorkflowId === 'number' ? body.prompts.dograhWorkflowId : null);
      setDirty(false);
      setState('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the agent prompts.');
      setState('idle');
    }
  }

  async function save() {
    setState('saving');
    setError(null);
    try {
      const res = await fetch(`/api/surveys/${encodeURIComponent(spreadsheetId)}/prompts`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ start, agent, end, toolUuid, toolName, interviewerName, name }),
      });
      const body = await readJson(res, 'Could not save the agent prompts.');
      setSavedAt(body.prompts.updatedAt);
      setDefinition(body.definition);
      setDirty(false);
      setState('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the agent prompts.');
      setState('ready');
    }
  }

  async function pushToDograh() {
    setPushing(true);
    setError(null);
    setPushResult(null);
    try {
      const res = await fetch(`/api/surveys/${encodeURIComponent(spreadsheetId)}/agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const body = await readJson(res, 'Could not push the agent to Dograh.');
      setWorkflowId(body.workflowId);
      setPushResult(
        body.action === 'created'
          ? `Created agent ${body.workflowId} in Dograh.`
          : `Updated agent ${body.workflowId} in Dograh.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not push the agent to Dograh.');
    } finally {
      setPushing(false);
    }
  }

  function copyDefinition() {
    if (!definition) return;
    navigator.clipboard.writeText(JSON.stringify(definition, null, 2));
    setDefCopied(true);
    setTimeout(() => setDefCopied(false), 1500);
  }

  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setDirty(true);
  };

  const field = (label: string, hint: string, value: string, onChange: (v: string) => void, rows: number) => (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>{label}</label>
      <p style={{ margin: '2px 0 4px', fontSize: 12, color: 'var(--text-secondary)' }}>{hint}</p>
      <textarea
        value={value}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: '100%', fontFamily: 'ui-monospace, monospace', fontSize: 12, lineHeight: 1.5 }}
      />
    </div>
  );

  return (
    <div className="stack">
      <h2>Agent prompts</h2>

      {state === 'idle' && (
        <>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
            {hasSaved
              ? 'Prompts were saved for this survey. Open them to review or revise.'
              : 'Generate the three Dograh node prompts for this screener, adjust them, then take the agent definition to Dograh. Nothing is created remotely from here.'}
          </p>
          {error && <p className="error-text">{error}</p>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn btn-primary" onClick={load}>
              {hasSaved ? 'Open agent prompts' : 'Generate agent prompts'}
            </button>
          </div>
        </>
      )}

      {state === 'loading' && (
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Generating…</p>
      )}

      {(state === 'ready' || state === 'saving') && (
        <>
          {error && <p className="error-text">{error}</p>}

          <div className="row" style={{ gap: 12, marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>Agent name</label>
              <p style={{ margin: '2px 0 4px', fontSize: 12, color: 'var(--text-secondary)' }}>
                How it is listed in Dograh. Never spoken.
              </p>
              <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>
                Interviewer name
              </label>
              <p style={{ margin: '2px 0 4px', fontSize: 12, color: 'var(--text-secondary)' }}>
                Spoken aloud, and fills any <code>[NAME]</code> placeholder in the script.
              </p>
              <input
                value={interviewerName}
                onChange={(e) => {
                  setInterviewerName(e.target.value);
                  setDirty(true);
                }}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          {/^[\s\S]*\[[^\]]*\bname\b[^\]]*\]/i.test(start) && (
            <p className="error-text" style={{ fontSize: 12, marginTop: -4, marginBottom: 12 }}>
              The start prompt still contains a <code>[NAME]</code>-style placeholder. Nothing tells
              the agent it is a blank — it will read it aloud. Regenerate the prompts, or replace it
              by hand.
            </p>
          )}

          {field('Start node', 'The greeting, before any question.', start, edit(setStart), 10)}
          {field(
            'Agent node',
            'The loop. It tells the model to ask whatever get_next_screener_question returns and nothing else — the server owns the skip and terminate logic.',
            agent,
            edit(setAgent),
            20
          )}
          {field('End node', 'How to close, qualified or not.', end, edit(setEnd), 10)}

          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>
              Screener tool name
            </label>
            <p style={{ margin: '2px 0 4px', fontSize: 12, color: 'var(--text-secondary)' }}>
              Must match the tool&apos;s name in Dograh exactly. Inbound and outbound need
              separate tools, so this is often <code>…_inbound</code>.
            </p>
            <input
              value={toolName}
              onChange={(e) => {
                setToolName(e.target.value);
                setDirty(true);
              }}
              style={{ width: '100%', fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
            />
            {toolName.trim() && !agent.includes(toolName.trim()) && (
              <p className="error-text" style={{ fontSize: 12, marginTop: 4 }}>
                The agent prompt never mentions <code>{toolName.trim()}</code>. The model will
                call whatever name the prompt uses, and a name Dograh does not have fails
                mid-call — after the caller has heard the opening. Fix the name here or the
                prompt above so they match.
              </p>
            )}
          </div>

          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>
              Screener tool UUID
            </label>
            <p style={{ margin: '2px 0 4px', fontSize: 12, color: 'var(--text-secondary)' }}>
              Copy it from the Dograh dashboard. Optional — leave it blank and attach the tool to
              the agent node by hand after import.
            </p>
            <input
              value={toolUuid}
              onChange={(e) => setToolUuid(e.target.value)}
              placeholder="271e3d17-d3ca-4330-864e-9b5977054eb0"
              style={{ width: '100%', fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
            />
          </div>

          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {savedAt ? `Saved ${new Date(savedAt).toLocaleString()}` : 'Not saved yet'}
            </span>
            <button className="btn btn-primary" onClick={save} disabled={state === 'saving'}>
              {state === 'saving' ? 'Saving…' : 'Save prompts'}
            </button>
          </div>

          <div
            className="row"
            style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}
          >
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {workflowId
                ? `Dograh agent ${workflowId} — pushing updates it in place.`
                : 'Not in Dograh yet.'}
            </span>
            <button
              className="btn"
              onClick={pushToDograh}
              disabled={pushing || !savedAt || dirty}
              title={
                !savedAt
                  ? 'Save the prompts first.'
                  : dirty
                    ? 'You have unsaved edits — save them first.'
                    : undefined
              }
            >
              {pushing
                ? 'Pushing…'
                : workflowId
                  ? 'Update in Dograh'
                  : 'Create in Dograh'}
            </button>
          </div>

          {pushResult && (
            <p style={{ fontSize: 13, color: 'var(--success-text)', margin: 0 }}>{pushResult}</p>
          )}

          {definition != null && (
            <div className="panel-success">
              <h3>Agent definition</h3>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-secondary)' }}>
                Use <strong>Create in Dograh</strong> above unless it is unavailable. This is the
                manual fallback: save it as <code>agent.json</code> and post it yourself. Never use
                the dashboard&apos;s Upload Agent Definition — that one fails silently.
              </p>
              <pre
                style={{
                  fontSize: 11,
                  background: '#fff',
                  border: '1px solid var(--success-border)',
                  borderRadius: 6,
                  padding: 8,
                  overflowX: 'auto',
                  margin: '0 0 8px',
                }}
              >
{`curl -X POST https://voice.cognexion.com/api/v1/workflow/create/definition \\
  -H "X-API-Key: <your Dograh API key>" \\
  -H "Content-Type: application/json" \\
  --data @agent.json`}
              </pre>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn" onClick={copyDefinition}>
                  {defCopied ? 'Copied!' : 'Copy agent.json'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * One row in "Past surveys", expandable in place.
 *
 * Before this, a survey pushed in an earlier session was a name and a link and
 * nothing else: the parsed questions and the agent prompts only ever existed
 * in the React state of the tab that pushed them. Getting back to them meant
 * re-parsing the document -- another model call, and a SECOND spreadsheet,
 * because sheets/push always creates a new one.
 *
 * Everything shown here was already in the sheet. It just had no reader.
 */
export function SurveyRow({
  survey,
  deleting,
  onDelete,
  deleteLabel = 'Delete',
}: {
  survey: SurveyIndexEntry;
  deleting: boolean;
  onDelete: () => void;
  deleteLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<SurveyDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (detail || loading) return; // already loaded once -- the sheet isn't re-read on every toggle
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/surveys/${encodeURIComponent(survey.spreadsheetId)}`);
      setDetail(await readJson(res, 'Could not load this survey.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this survey.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="question-item" style={{ display: 'block' }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {/* minWidth 0 + anywhere: the sheet id is one long token and pushed the buttons off a narrow card */}
        <div style={{ minWidth: 0, flex: '1 1 240px', overflowWrap: 'anywhere' }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{survey.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {survey.spreadsheetId} ·{' '}
            {survey.createdAt ? new Date(survey.createdAt).toLocaleString() : ''}
          </div>
        </div>
        <div className="row" style={{ gap: 8, width: 'auto' }}>
          <button className="btn" onClick={toggle}>
            {open ? 'Hide' : 'Details'}
          </button>
          <a href={survey.url} target="_blank" rel="noreferrer" className="btn">
            Open sheet
          </a>
          <button
            className="btn"
            style={{ color: 'var(--danger)' }}
            disabled={deleting}
            onClick={onDelete}
          >
            {deleting ? '…' : deleteLabel}
          </button>
        </div>
      </div>

      {open && (
        <div className="stack" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          {loading && <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Loading…</p>}
          {error && <p className="error-text">{error}</p>}

          {detail && (
            <>
              {detail.screener ? (
                <div>
                  <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>
                    Screener — {detail.screener.questions.length} questions
                  </h3>
                  <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
                    {detail.screener.questions.map((q) => (
                      <li key={q.id} style={{ marginBottom: 8 }}>
                        <div>{q.text}</div>
                        {q.skip_if && (
                          <span className="rule-skip">
                            <strong>Skip if:</strong> {q.skip_if}
                          </span>
                        )}
                        {q.terminate_if && (
                          <span className="rule-terminate">
                            <strong>Terminate if:</strong> {q.terminate_if}
                          </span>
                        )}
                        {q.needs_review && (
                          <span className="review-note">
                            <strong>Needs review:</strong> {q.review_note}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <div>
                  <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>
                    Questions — {detail.questions.length}
                  </h3>
                  <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
                    {detail.questions.map((q, i) => (
                      <li key={i} style={{ marginBottom: 4 }}>
                        {q}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {detail.screener ? (
                <AgentPromptsPanel
                  spreadsheetId={survey.spreadsheetId}
                  hasSaved={detail.hasPrompts}
                />
              ) : (
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                  Agent prompts are generated from a screener&apos;s skip and terminate logic, so
                  they only apply to surveys pushed through the screener flow.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export interface SurveyDetail {
  spreadsheetId: string;
  questions: string[];
  screener: ParsedScreener | null;
  hasPrompts: boolean;
  promptsUpdatedAt: string | null;
}

export interface SurveyIndexEntry {
  spreadsheetId: string;
  name: string;
  url: string;
  createdAt: string;
}
