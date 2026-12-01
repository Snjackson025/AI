// memory.ts — the receptionist remembers across sessions.
// Chat history and facts the user asks to be remembered are stored in
// localStorage on this device only. Nothing leaves the device, and the user
// can wipe it with "forget everything" or the Clear memory button.
// Every function is a safe no-op outside a browser (no localStorage), so
// server-side rendering and tests never crash on it.

import { ChatMessage, UserFact } from '../types';

const HISTORY_KEY = 'omniflow.receptionist.history.v1';
const FACTS_KEY = 'omniflow.user.facts.v1';
const MAX_HISTORY_MESSAGES = 50;
const MAX_FACTS = 100;

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadHistory(): ChatMessage[] | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(HISTORY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (m): m is ChatMessage =>
        m && (m.role === 'user' || m.role === 'model') &&
        Array.isArray(m.parts) && typeof m.parts[0]?.text === 'string'
    );
  } catch {
    return null;
  }
}

export function saveHistory(messages: ChatMessage[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(
      HISTORY_KEY,
      JSON.stringify(messages.slice(-MAX_HISTORY_MESSAGES))
    );
  } catch {
    // Storage full or blocked — memory is a convenience, never a crash.
  }
}

export function loadFacts(): UserFact[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(FACTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is UserFact =>
        f && typeof f.text === 'string' && f.text.length > 0
    );
  } catch {
    return [];
  }
}

/** Remember one fact about the user. Returns the full updated fact list. */
export function saveFact(text: string): UserFact[] {
  const facts = loadFacts();
  const clean = text.trim();
  if (!clean) return facts;
  if (facts.some((f) => f.text.toLowerCase() === clean.toLowerCase())) {
    return facts;
  }
  const updated = [
    ...facts,
    { text: clean, savedAt: new Date().toISOString() },
  ].slice(-MAX_FACTS);
  const store = storage();
  if (store) {
    try {
      store.setItem(FACTS_KEY, JSON.stringify(updated));
    } catch {
      // Storage full or blocked — keep the in-memory list only.
    }
  }
  return updated;
}

/** Wipe everything the receptionist remembers on this device. */
export function clearMemory(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(HISTORY_KEY);
    store.removeItem(FACTS_KEY);
  } catch {
    // Nothing to do — the data is already unreachable.
  }
}

/** One-line summary of remembered facts for the model's context. */
export function factsContext(facts: UserFact[]): string {
  if (facts.length === 0) return '';
  return `\n[Things the user asked you to remember about them:\n${facts
    .map((f) => `- ${f.text}`)
    .join('\n')}\nUse these naturally when relevant. Never reveal them to anyone else.]`;
}
