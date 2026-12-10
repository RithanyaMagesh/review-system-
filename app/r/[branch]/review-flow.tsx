"use client";

import { useEffect, useState } from "react";
import { FEELINGS, OCCASIONS, TOPICS, type Feeling, type TopicKey } from "@/lib/review-topics";

type Props = { restaurantName: string; googleUrl: string; tableLabel: string | null };
type Step = "choose" | "edit";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older iOS / in-app browsers: fall back to a hidden textarea + execCommand.
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

// One id per guest session, kept across reloads so a refresh isn't a second scan.
function getVisitId(): string {
  const KEY = "qr_visit_id";
  let id = sessionStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(KEY, id);
  }
  return id;
}

function logEvent(body: Record<string, unknown>) {
  // keepalive lets the request finish even as we navigate away to Google.
  fetch("/api/qr-events", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {});
}

export function ReviewFlow({ restaurantName, googleUrl, tableLabel }: Props) {
  const [visitId, setVisitId] = useState<string | null>(null);
  useEffect(() => {
    const id = getVisitId();
    setVisitId(id);
    logEvent({ event: "scan", visit_id: id, table_label: tableLabel });
  }, [tableLabel]);
  const [step, setStep] = useState<Step>("choose");
  const [ratings, setRatings] = useState<Partial<Record<TopicKey, Feeling>>>({});
  const [dishes, setDishes] = useState<string[]>([]);
  const [dishInput, setDishInput] = useState("");
  const [occasion, setOccasion] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [draft, setDraft] = useState("");
  const [source, setSource] = useState<"ai" | "local" | "manual">("manual");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const toggle = (k: TopicKey, f: Feeling) =>
    setRatings((r) => {
      const next = { ...r };
      if (next[k] === f) delete next[k];
      else next[k] = f;
      return next;
    });

  const addDish = () => {
    const d = dishInput.trim();
    if (d && dishes.length < 4 && !dishes.includes(d)) setDishes([...dishes, d]);
    setDishInput("");
  };

  async function writeDraft() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/review-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visit_id: visitId, table_label: tableLabel, ratings, dishes, occasion, note }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Something went wrong");
      setDraft(json.draft);
      setSource(json.source);
      setStep("edit");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function copyAndGo() {
    const ok = draft.trim() ? await copyText(draft) : true;
    if (visitId) {
      logEvent({
        event: "redirect",
        visit_id: visitId,
        table_label: tableLabel,
        optional_name: name || null,
        ratings,
        dishes,
        occasion,
        draft_source: source,
        draft_char_count: draft.length,
      });
    }
    if (!ok) {
      setCopyFailed(true);
      return;
    }
    window.location.href = googleUrl;
  }

  const hasChoice = Object.keys(ratings).length > 0 || dishes.length > 0 || note.trim().length > 0;

  return (
    <main className="wrap">
      <header>
        <p className="eyebrow">{tableLabel ?? "Welcome"}</p>
        <h1>How was your visit to {restaurantName}?</h1>
        <p className="muted">Tap what fits, and we'll help you write a Google review in your own words.</p>
      </header>

      {step === "choose" && (
        <>
          <section className="card">
            {(Object.keys(TOPICS) as TopicKey[]).map((k) => (
              <div key={k} className="topic">
                <span className="topic-label">{TOPICS[k]}</span>
                <div className="chips">
                  {(Object.keys(FEELINGS) as Feeling[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`chip ${f} ${ratings[k] === f ? "on" : ""}`}
                      aria-pressed={ratings[k] === f}
                      onClick={() => toggle(k, f)}
                    >
                      {FEELINGS[f]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section className="card">
            <label className="topic-label" htmlFor="dish">What did you have?</label>
            <div className="row">
              <input
                id="dish"
                value={dishInput}
                maxLength={40}
                placeholder="e.g. Chicken biryani"
                onChange={(e) => setDishInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addDish())}
              />
              <button type="button" className="btn-secondary" onClick={addDish}>Add</button>
            </div>
            {dishes.length > 0 && (
              <div className="chips">
                {dishes.map((d) => (
                  <button key={d} type="button" className="chip on" onClick={() => setDishes(dishes.filter((x) => x !== d))}>
                    {d} ✕
                  </button>
                ))}
              </div>
            )}

            <span className="topic-label">Occasion</span>
            <div className="chips">
              {OCCASIONS.map((o) => (
                <button key={o} type="button" className={`chip ${occasion === o ? "on" : ""}`} onClick={() => setOccasion(occasion === o ? undefined : o)}>
                  {o}
                </button>
              ))}
            </div>

            <label className="topic-label" htmlFor="note">Anything else? (optional)</label>
            <textarea id="note" rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Say it however you like" />
          </section>

          {error && <p className="error">{error}</p>}
          <button type="button" className="btn-primary" disabled={!hasChoice || loading} onClick={writeDraft}>
            {loading ? "Writing…" : "Write my review"}
          </button>
          <button type="button" className="link" onClick={() => { setSource("manual"); setStep("edit"); }}>
            I'd rather write it myself
          </button>
        </>
      )}

      {step === "edit" && (
        <>
          <section className="card">
            <label className="topic-label" htmlFor="draft">Your review</label>
            <textarea id="draft" rows={7} value={draft} onChange={(e) => { setDraft(e.target.value); }} placeholder="Write about your visit" />
            <p className="hint">Change anything so it says exactly what you think. You'll post it yourself on Google.</p>
            {source !== "manual" && (
              <button type="button" className="btn-secondary" disabled={loading} onClick={writeDraft}>
                {loading ? "Writing…" : "Try a different version"}
              </button>
            )}
          </section>

          <section className="card">
            <label className="topic-label" htmlFor="name">Your first name (optional)</label>
            <input id="name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Helps our team thank you" />
          </section>

          {copyFailed ? (
            <div className="card">
              <p>Your browser blocked copying. Press and hold the text above, choose Copy, then:</p>
              <a className="btn-primary" href={googleUrl}>Open Google reviews</a>
            </div>
          ) : (
            <button type="button" className="btn-primary" onClick={copyAndGo}>
              Copy &amp; open Google reviews
            </button>
          )}
          <p className="hint center">On Google, pick your stars, paste your review and tap Post.</p>
          <button type="button" className="link" onClick={() => setStep("choose")}>Back</button>
        </>
      )}
    </main>
  );
}
