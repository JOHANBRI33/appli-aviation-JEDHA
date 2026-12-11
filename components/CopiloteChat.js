'use client';

/**
 * components/CopiloteChat.js
 *
 * Le « Copilote » de la fiche avion (décision du 10/12/2026) : un bouton
 * « Demande au Copilote » ouvre un panneau de discussion en bas de l'écran.
 * Chaque question part à /api/chatbot (app/api/chatbot/route.js), qui
 * l'envoie au workflow n8n avec l'identifiant lu dans la SESSION : le
 * navigateur n'envoie que la question et le nom de l'avion affiché.
 *
 * La conversation n'est gardée que dans cette page (rien dans le
 * navigateur ni en base côté appli) ; n8n garde les derniers messages
 * de chaque utilisateur pour suivre la discussion (Simple Memory).
 *
 * Props :
 *   aircraftName  {string}  nom de l'avion de la fiche (« Dassault Rafale »)
 */

import { useEffect, useRef, useState } from 'react';
import { MessageCircleIcon, SendIcon, XIcon } from '@/components/icons';

const MAX_MESSAGE = 500; // même limite que la route

export default function CopiloteChat({ aircraftName }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]); // { from: 'moi' | 'copilote', text }
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  // Nouveau message : on descend en bas de la discussion
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, pending]);

  // Panneau ouvert : le curseur va dans la case ; Échap le ferme
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = event => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function send(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || pending) return;

    setMessages(list => [...list, { from: 'moi', text }]);
    setInput('');
    setError(null);
    setPending(true);
    try {
      const response = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: text, aircraftName }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.reply) {
        setError(data.error ?? 'Le Copilote n’a pas pu répondre. Réessaie dans un instant.');
        return;
      }
      // Texte simple : on retire les astérisques de mise en gras s'il en reste
      setMessages(list => [...list, { from: 'copilote', text: data.reply.replace(/\*\*/g, '') }]);
    } catch {
      setError('Pas de connexion. Vérifie ton réseau et réessaie.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="typo-label flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-line
                   bg-surface-raised px-5 text-brand-blue btn-gloss-light"
      >
        <MessageCircleIcon className="h-5 w-5" />
        Demande au Copilote
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="copilote-titre"
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[80dvh] w-full max-w-xl flex-col
                     rounded-t-3xl border-t border-line bg-surface-raised"
        >
          {/* En-tête : titre et bouton Fermer */}
          <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-3">
            <div className="flex min-w-0 flex-col">
              <h2 id="copilote-titre" className="typo-title-md text-ink">Copilote</h2>
              <p className="typo-body-sm truncate text-ink-muted">{aircraftName} · tes avions et tes points</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer le Copilote"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted btn-press"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>

          {/* Discussion ; aria-live : le lecteur d'écran lit les réponses */}
          <div ref={listRef} aria-live="polite" className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-4">
            {messages.length === 0 && (
              <p className="typo-body-sm text-ink-muted">
                Pose une question sur le {aircraftName}, ou demande-moi quels avions sont dans ton Hangar.
              </p>
            )}
            {messages.map((message, i) => (
              <p
                key={i}
                className={`typo-body max-w-[85%] whitespace-pre-line rounded-lg px-4 py-2.5
                            ${message.from === 'moi'
                              ? 'self-end bg-brand-blue text-on-brand'
                              : 'self-start border border-line bg-surface text-ink'}`}
              >
                <span className="sr-only">{message.from === 'moi' ? 'Toi : ' : 'Copilote : '}</span>
                {message.text}
              </p>
            ))}
            {pending && <p className="typo-body-sm self-start text-ink-muted">Le Copilote réfléchit…</p>}
            {error && (
              <p role="alert" className="typo-body-sm self-start text-danger">{error}</p>
            )}
          </div>

          {/* Case de saisie */}
          <form onSubmit={send} className="flex items-center gap-2 border-t border-line px-4 pt-3 pb-6">
            <label htmlFor="copilote-question" className="sr-only">Ta question au Copilote</label>
            <input
              id="copilote-question"
              ref={inputRef}
              value={input}
              onChange={event => setInput(event.target.value)}
              maxLength={MAX_MESSAGE}
              placeholder="Ta question…"
              autoComplete="off"
              className="typo-body min-h-11 flex-1 rounded-md border border-line bg-surface px-4 text-ink"
            />
            <button
              type="submit"
              disabled={pending || !input.trim()}
              aria-label="Envoyer"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-blue text-on-brand btn-3d disabled:opacity-50"
            >
              <SendIcon className="h-5 w-5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
