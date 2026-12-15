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
 * Avatar : Capitaine Hunter (components/CaptainHunter.js, validé le
 * 11/12/2026), dans le bouton, en haut du panneau et à côté de chaque
 * réponse. En haut du panneau, il réfléchit pendant que la réponse arrive,
 * puis parle quelques secondes (TALK_MS), puis écoute.
 *
 * Props :
 *   aircraftName  {string}  nom de l'avion de la fiche (« Dassault Rafale »)
 */

import { useEffect, useRef, useState } from 'react';
import { SendIcon, XIcon } from '@/components/icons';
import CaptainHunter from '@/components/CaptainHunter';

const MAX_MESSAGE = 500; // même limite que la route
const TALK_MS = 3000;    // durée de l'animation « il parle » après une réponse

export default function CopiloteChat({ aircraftName }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]); // { from: 'moi' | 'copilote', text }
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [talking, setTalking] = useState(false);
  const panelRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const talkTimer = useRef(null);

  // Fermeture de la page : on arrête le minuteur « il parle »
  useEffect(() => () => clearTimeout(talkTimer.current), []);

  // Nouveau message : on descend en bas de la discussion
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [open, messages, pending]);

  // Panneau ouvert : le curseur va dans la case ; Échap le ferme
  useEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    const panel = panelRef.current;
    const list = listRef.current;

    // Le clavier peut réduire la zone visible sans modifier la hauteur de la page.
    function positionPanel() {
      const wasAtBottom = list.scrollHeight - list.scrollTop - list.clientHeight <= 1;
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      panel.style.setProperty('--copilote-bottom', `${bottom}px`);
      panel.style.setProperty('--copilote-visible-height', `${viewport.height}px`);
      if (wasAtBottom) list.scrollTop = list.scrollHeight;
    }

    if (viewport) {
      positionPanel();
      viewport.addEventListener('resize', positionPanel);
      viewport.addEventListener('scroll', positionPanel);
    }

    inputRef.current?.focus({ preventScroll: true });
    const onKey = event => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => {
      viewport?.removeEventListener('resize', positionPanel);
      viewport?.removeEventListener('scroll', positionPanel);
      window.removeEventListener('keydown', onKey);
    };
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
      // L'avatar parle quelques secondes, puis se remet à écouter
      setTalking(true);
      clearTimeout(talkTimer.current);
      talkTimer.current = setTimeout(() => setTalking(false), TALK_MS);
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
                   bg-surface-raised py-1 pr-5 pl-2 text-brand-blue btn-gloss-light"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-brand-blue-soft">
          <CaptainHunter headOnly size={32} animated={false} />
        </span>
        Demande au Copilote
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="copilote-titre"
          className="fixed inset-x-0 bottom-[var(--copilote-bottom,0px)] z-50 mx-auto flex
                     max-h-[min(80dvh,var(--copilote-visible-height,100dvh))] w-full max-w-xl flex-col
                     rounded-t-3xl border-t border-line bg-surface-raised"
        >
          {/* En-tête : titre et bouton Fermer */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-6 py-3">
            <CaptainHunter
              state={pending ? 'reflechit' : talking ? 'parle' : 'ecoute'}
              size={64}
              className="-my-1 shrink-0"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="typo-data text-ink-muted">Capitaine Hunter</p>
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
          <div ref={listRef} aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain wrap-anywhere px-6 py-4">
            {messages.length === 0 && (
              <p className="typo-body-sm text-ink-muted">
                Pose une question sur le {aircraftName}, ou demande-moi quels avions sont dans ton Hangar.
              </p>
            )}
            {messages.map((message, i) => message.from === 'moi' ? (
              <p
                key={i}
                className="typo-body max-w-[85%] self-end whitespace-pre-line rounded-lg bg-brand-blue px-4 py-2.5 text-on-brand"
              >
                <span className="sr-only">Toi : </span>
                {message.text}
              </p>
            ) : (
              // Réponse du Copilote : son petit avatar à gauche de la bulle
              <div key={i} className="flex min-w-0 max-w-[92%] items-end gap-2 self-start">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-brand-blue-soft">
                  <CaptainHunter headOnly size={28} animated={false} />
                </span>
                <p className="typo-body min-w-0 whitespace-pre-line rounded-lg border border-line bg-surface px-4 py-2.5 text-ink">
                  <span className="sr-only">Copilote : </span>
                  {message.text}
                </p>
              </div>
            ))}
            {pending && <p className="typo-body-sm self-start text-ink-muted">Le Copilote réfléchit…</p>}
            {error && (
              <p role="alert" className="typo-body-sm self-start text-danger">{error}</p>
            )}
          </div>

          {/* Case de saisie */}
          <form onSubmit={send} className="flex shrink-0 items-center gap-2 border-t border-line px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <label htmlFor="copilote-question" className="sr-only">Ta question au Copilote</label>
            <input
              id="copilote-question"
              ref={inputRef}
              value={input}
              onChange={event => setInput(event.target.value)}
              maxLength={MAX_MESSAGE}
              placeholder="Ta question…"
              autoComplete="off"
              className="typo-body min-h-11 min-w-0 flex-1 rounded-md border border-line bg-surface px-4 text-base text-ink"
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
