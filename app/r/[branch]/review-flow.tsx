"use client";

import { useEffect, useRef, useState } from "react";
import { newUuid, pickVisitId } from "@/lib/visit";
import { FEELINGS, GUEST_FEELING_ORDER, GUEST_TOPIC_LABEL, OCCASIONS, TOPICS, uniqueDishes, type Feeling, type TopicKey } from "@/lib/review-topics";

type Props = { restaurantName: string; googleUrl: string; tableLabel: string | null };
type Step = "choose" | "edit" | "copied";

const MAIN_TOPICS: TopicKey[] = ["food", "service", "ambience"];
const MORE_TOPICS: TopicKey[] = ["value", "cleanliness", "speed"];

const DRAFT_FAILED = "We couldn't write that just now. Check your connection and try again.";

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

// One visit per phone per table for a few hours. Kept in localStorage, not
// sessionStorage, because scanning the same QR again opens a new tab, which
// would otherwise count as a second scan. A refresh is covered too.
const VISIT_KEY = "qr_visit";
function getVisitId(table: string | null): string {
  // With cookies blocked, even touching localStorage throws, so every use sits in the try.
  for (const open of [() => localStorage, () => sessionStorage]) {
    try {
      const store = open();
      const { id, save } = pickVisitId(store.getItem(VISIT_KEY), table, Date.now(), newUuid);
      store.setItem(VISIT_KEY, save);
      return id;
    } catch {}
  }
  return newUuid();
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

function Header({ name, sub, table }: { name: string; sub: string; table: string | null }) {
  return (
    <header className="g-top">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={52} height={52} />
      <div>
        <p className="g-name">{name}</p>
        <p className="g-sub">{sub}</p>
      </div>
      {table && <span className="g-table">{table}</span>}
    </header>
  );
}

export function ReviewFlow({ restaurantName, googleUrl, tableLabel }: Props) {
  const [visitId, setVisitId] = useState<string | null>(null);
  const [meal, setMeal] = useState("How was dinner tonight?");
  useEffect(() => {
    const id = getVisitId(tableLabel);
    setVisitId(id);
    logEvent({ event: "scan", visit_id: id, table_label: tableLabel });
    const h = new Date().getHours();
    if (h < 4) return; // after midnight it was still dinner
    if (h < 11) setMeal("How was breakfast today?");
    else if (h < 16) setMeal("How was lunch today?");
  }, [tableLabel]);

  const [step, setStep] = useState<Step>("choose");
  const [ratings, setRatings] = useState<Partial<Record<TopicKey, Feeling>>>({});
  const [showMore, setShowMore] = useState(false);
  const [dishes, setDishes] = useState<string[]>([]);
  const [addingDish, setAddingDish] = useState(false);
  const [dishInput, setDishInput] = useState("");
  const [occasion, setOccasion] = useState<string | undefined>();
  const [addingNote, setAddingNote] = useState(false);
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [draft, setDraft] = useState("");
  const [source, setSource] = useState<"ai" | "local" | "manual">("manual");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const dishRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (addingDish) dishRef.current?.focus();
  }, [addingDish]);

  const toggle = (k: TopicKey, f: Feeling) =>
    setRatings((r) => {
      const next = { ...r };
      if (next[k] === f) delete next[k];
      else next[k] = f;
      return next;
    });

  const addDish = () => {
    const d = dishInput.trim();
    if (d && dishes.length < 4) setDishes(uniqueDishes([...dishes, d]));
    setDishInput("");
    setAddingDish(false);
  };

  // Bumped when the guest moves on, so a slow draft can't land on top of what they are typing.
  const request = useRef(0);
  const goTo = (next: Step) => {
    request.current++;
    setLoading(false);
    setError(null);
    setCopyFailed(false);
    setStep(next);
  };

  async function writeDraft() {
    const mine = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/review-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visit_id: visitId, table_label: tableLabel, ratings, dishes, occasion, note }),
      });
      const json = await res.json().catch(() => null);
      if (mine !== request.current) return;
      if (!res.ok || !json?.draft) {
        setError(json?.error ?? DRAFT_FAILED);
        return;
      }
      setDraft(json.draft);
      setSource(json.source);
      setStep("edit");
      window.scrollTo({ top: 0 });
      setCopyFailed(false);
    } catch {
      if (mine === request.current) setError(DRAFT_FAILED);
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }

  const hasDraft = draft.trim().length > 0;
  const leaving = useRef<ReturnType<typeof setTimeout> | true | null>(null);

  function logRedirect() {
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
  }

  async function copyAndGo() {
    if (leaving.current) return; // a double tap is one guest, not two
    leaving.current = true;
    if (hasDraft && !(await copyText(draft))) {
      leaving.current = null;
      setCopyFailed(true);
      return;
    }
    logRedirect();
    goTo("copied");
    window.scrollTo({ top: 0 });
    // A short pause so the guest sees that their review was copied.
    leaving.current = setTimeout(() => {
      window.location.href = googleUrl;
    }, 1200);
  }

  function backToReview() {
    if (typeof leaving.current !== "boolean" && leaving.current) clearTimeout(leaving.current);
    leaving.current = null;
    goTo("edit");
  }

  const hasChoice = Object.keys(ratings).length > 0 || dishes.length > 0 || note.trim().length > 0;

  const topicRow = (k: TopicKey) => (
    <div key={k} className="g-q">
      <p className="g-l" id={`t-${k}`}>{GUEST_TOPIC_LABEL[k] ?? TOPICS[k]}</p>
      <div className="g-opts" role="group" aria-labelledby={`t-${k}`}>
        {GUEST_FEELING_ORDER.map((f) => (
          <button
            key={f}
            type="button"
            className={ratings[k] === f ? `on ${f}` : undefined}
            aria-pressed={ratings[k] === f}
            onClick={() => toggle(k, f)}
          >
            {FEELINGS[f]}
          </button>
        ))}
      </div>
    </div>
  );

  if (step === "copied") {
    return (
      <div className="g-screen">
        <Header name={restaurantName} sub="Opening Google…" table={tableLabel} />
        <div className="g-toast" role="status">
          <span className="g-tick" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2.5 6.2l2.3 2.3 4.7-5" /></svg>
          </span>
          <div>
            <p className="g-toast-t">{hasDraft ? "Your review is copied" : "Taking you to Google"}</p>
            <p className="g-toast-s">{hasDraft ? "On Google, pick your stars, then long-press the box and choose Paste." : "Pick your stars and write your review there."}</p>
          </div>
        </div>
        <p className="g-foot">
          Google didn&apos;t open? <a href={googleUrl}>Open the review page</a>
        </p>
        <p className="g-foot">
          <button type="button" className="g-link light" onClick={backToReview}>Go back to my review</button>
        </p>
      </div>
    );
  }

  return (
    <div className="g-screen">
      <Header name={restaurantName} sub="Thanks for eating with us" table={tableLabel} />

      {step === "choose" && (
        <>
          <main className="g-card">
            <div className="g-inner">
              <h1>{meal}</h1>
              <p className="g-lede">Tap what you remember. We&apos;ll turn it into a review you can change before posting.</p>
              {source !== "manual" && hasDraft && (
                <button type="button" className="g-more keep" onClick={() => goTo("edit")}>
                  Back to the review I was editing
                </button>
              )}
              <hr />

              {MAIN_TOPICS.map(topicRow)}
              {showMore ? (
                MORE_TOPICS.map(topicRow)
              ) : (
                <button type="button" className="g-more" onClick={() => setShowMore(true)}>
                  + value, cleanliness and speed
                </button>
              )}

              <div className="g-q">
                <p className="g-l">
                  What did you order? <small>optional</small>
                </p>
                <div className="g-tags">
                  {dishes.map((d) => (
                    <button key={d} type="button" className="on" aria-label={`Remove ${d}`} onClick={() => setDishes(dishes.filter((x) => x !== d))}>
                      {d} ×
                    </button>
                  ))}
                  {addingDish ? (
                    <span className="g-dish">
                      <input
                        ref={dishRef}
                        value={dishInput}
                        maxLength={40}
                        placeholder="e.g. Mutton biryani"
                        aria-label="Dish name"
                        onChange={(e) => setDishInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addDish();
                          }
                        }}
                        onBlur={addDish}
                      />
                    </span>
                  ) : (
                    dishes.length < 4 && (
                      <button type="button" className="add" onClick={() => setAddingDish(true)}>
                        + add a dish
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="g-q">
                <p className="g-l">
                  Who were you with? <small>optional</small>
                </p>
                <div className="g-tags g-who">
                  {OCCASIONS.map((o) => (
                    <button key={o} type="button" className={occasion === o ? "on" : undefined} aria-pressed={occasion === o} onClick={() => setOccasion(occasion === o ? undefined : o)}>
                      {o}
                    </button>
                  ))}
                </div>
              </div>

              <div className="g-q last">
                {addingNote ? (
                  <>
                    <label className="g-l" htmlFor="note">
                      Anything else? <small>optional</small>
                    </label>
                    <textarea id="note" rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Say it however you like" />
                  </>
                ) : (
                  <button type="button" className="g-more" onClick={() => setAddingNote(true)}>
                    + add something in your own words
                  </button>
                )}
              </div>

              {error && <p className="g-error" role="alert">{error}</p>}
              <div className="g-actions">
                <button type="button" className="g-btn" disabled={!hasChoice || loading} onClick={writeDraft}>
                  {loading ? "Writing…" : "Write it for me"}
                </button>
                <button
                  type="button"
                  className="g-alt"
                  onClick={() => {
                    if (source !== "manual") setDraft("");
                    setSource("manual");
                    goTo("edit");
                  }}
                >
                  I&apos;ll write my own
                </button>
              </div>
            </div>
          </main>
          <p className="g-foot">Everyone gets the same page. Nothing here is posted until you post it yourself on Google.</p>
        </>
      )}

      {step === "edit" && (
        <>
          <main className="g-card">
            <div className="g-inner">
              <h1>{source === "manual" ? "In your words" : "Here's a start"}</h1>
              <p className="g-lede">
                {source === "manual" ? "Write a few lines about your visit." : "It's your review. Change any word, or add something we missed."}
              </p>
              <hr />

              <div className="g-ta">
                <textarea
                  id="draft"
                  aria-label="Your review"
                  rows={8}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write about your visit"
                />
                <span className="g-count" aria-hidden="true">{draft.length}</span>
              </div>
              <div className="g-row">
                {source !== "manual" ? (
                  <button type="button" className="g-link" disabled={loading} onClick={writeDraft}>
                    {loading ? "Writing…" : "Write it differently"}
                  </button>
                ) : (
                  <span />
                )}
                <button type="button" className="g-link soft" onClick={() => goTo("choose")}>
                  Go back to my choices
                </button>
              </div>

              {error && <p className="g-error" role="alert">{error}</p>}

              <div className="g-field">
                <label htmlFor="name">
                  Your first name <em>(optional)</em>
                </label>
                <input id="name" value={name} maxLength={60} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />
              </div>

              {copyFailed ? (
                <div className="g-note">
                  Your browser blocked copying. Press and hold your review above, choose Copy, then open Google.
                  <a className="g-btn block" href={googleUrl} onClick={logRedirect}>
                    Open Google
                  </a>
                </div>
              ) : (
                <>
                  <p className="g-note">
                    {hasDraft ? "Next, Google opens with your review copied. Pick your stars, paste, and tap Post." : "Nothing written yet. You can also write your review on Google."}
                  </p>
                  <button type="button" className="g-btn block" onClick={copyAndGo}>
                    {hasDraft ? "Copy and open Google" : "Open Google"}
                  </button>
                </>
              )}
            </div>
          </main>
          <p className="g-foot">We never see your Google account and can&apos;t post for you.</p>
        </>
      )}
    </div>
  );
}
