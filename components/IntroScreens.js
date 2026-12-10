/**
 * components/IntroScreens.js
 *
 * Petites « vues écran » animées de la présentation (WelcomeIntro) : un
 * téléphone dessiné qui montre, pour chaque étape, un écran simplifié de
 * l'appli qui s'anime comme une courte vidéo (5 s environ) :
 *   1. ScanScreen   : la photo d'un Rafale dans le viseur, déclic et flash ;
 *   2. ResultScreen : le radar tourne, puis la fiche reconnue apparaît ;
 *   3. HangarScreen : le Hangar, la photo arrive en vignette avec « +100 » ;
 *   4. PassionScreen : le podium monte, puis le prochain meeting.
 *
 * Les écrans sont dessinés (HTML et SVG aux couleurs de la charte), avec une
 * vraie photo d'avion (DEMO_PHOTO, Wikimedia Commons, crédit sous le téléphone).
 *
 * Prop playing : l'animation ne joue que sur l'étape affichée. Sans elle, ou
 * si l'utilisateur a demandé moins d'animations (motion-safe:), l'écran
 * montre directement son état final (chaque élément est dessiné dans son état
 * final, l'animation part de l'état de départ grâce à « both »).
 */

import RarityTag from '@/components/RarityTag';

/*
 * Vraie photo d'avion de la démo : la même que la fiche du Rafale dans le
 * catalogue (Wikimedia Commons, seule source de photos autorisée). Son auteur
 * et sa licence sont affichés sous le téléphone (PhotoCredit). Le Rafale est
 * Platine dans le catalogue (rareté 4 : 100 points).
 */
export const DEMO_PHOTO = {
  src: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/64/Rafale_-_RIAT_2009_%283751416421%29.jpg/1280px-Rafale_-_RIAT_2009_%283751416421%29.jpg',
  author: 'Tim Felce (Airwolfhound)',
  license: 'CC BY-SA 2.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Rafale_-_RIAT_2009_(3751416421).jpg',
};
const DEMO_RARITY = 4;
const DEMO_POINTS = 100;

/** La photo de la démo, qui remplit son cadre. */
function DemoPhoto({ className = '' }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- miniature Commons, comme les fiches
    <img src={DEMO_PHOTO.src} alt="" className={`h-full w-full object-cover ${className}`} />
  );
}

/** Crédit de la photo (obligatoire sous chaque photo Commons). */
export function PhotoCredit() {
  return (
    <p className="typo-credit text-ink-muted">
      Photo :{' '}
      <a href={DEMO_PHOTO.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{DEMO_PHOTO.author}</a>,{' '}
      <a href={DEMO_PHOTO.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">{DEMO_PHOTO.license}</a>
      , Wikimedia Commons
    </p>
  );
}

/** Classe d'animation seulement quand l'étape joue (et motion-safe). */
function anim(playing, className) {
  return playing ? className : '';
}

/** Silhouette d'avion de chasse, nez à droite. */
function JetShape({ className = '' }) {
  return (
    <svg viewBox="-24 -10 48 20" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M-20 -1 L14 -1.6 Q22 -1 24 0 Q22 1 14 1.6 L-20 1 Z M-2 -1.4 L-12 -9 L-7 -9 L6 -1.4 Z M-2 1.4 L-12 9 L-7 9 L6 1.4 Z M-19 -1 L-23 -6 L-19.5 -6 L-15 -1 Z"
      />
    </svg>
  );
}

/** Le téléphone : cadre bleu nuit, encoche, écran blanc arrondi. */
export function PhoneFrame({ children, paused }) {
  return (
    <div
      data-paused={paused ? 'true' : undefined}
      className="relative mx-auto h-[min(40dvh,310px)] min-h-60 aspect-[9/17] rounded-[26px] border-[5px] border-brand-navy
                 bg-surface-raised shadow-[0_10px_30px_color-mix(in_srgb,var(--color-brand-navy)_25%,transparent)]
                 data-[paused=true]:[&_*]:[animation-play-state:paused]"
      aria-hidden="true"
    >
      {/* Encoche */}
      <span className="absolute top-1 left-1/2 z-10 h-1.5 w-12 -translate-x-1/2 rounded-full bg-brand-navy" />
      <div className="absolute inset-0 overflow-hidden rounded-[21px]">{children}</div>
    </div>
  );
}

/** 1. Le Scanner : la vraie photo dans le viseur (on cadre l'avion), puis déclic et flash. */
export function ScanScreen({ playing }) {
  return (
    <div className="relative flex h-full flex-col">
      {/* Ce que voit l'appareil photo : on se rapproche de l'avion en le cadrant */}
      <div className="absolute inset-0 overflow-hidden">
        <DemoPhoto className={`scale-110 ${anim(playing, 'motion-safe:animate-intro-frame')}`} />
      </div>
      <p className="relative pt-5 text-center font-display text-xs font-bold text-on-brand uppercase [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">
        Scanner
      </p>
      <div className="relative mx-3 mt-2 flex-1">
        {/* Coins du viseur */}
        <span className="absolute top-0 left-0 h-5 w-5 rounded-tl-md border-t-[3px] border-l-[3px] border-surface-raised" />
        <span className="absolute top-0 right-0 h-5 w-5 rounded-tr-md border-t-[3px] border-r-[3px] border-surface-raised" />
        <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-md border-b-[3px] border-l-[3px] border-surface-raised" />
        <span className="absolute right-0 bottom-0 h-5 w-5 rounded-br-md border-r-[3px] border-b-[3px] border-surface-raised" />
      </div>
      {/* Déclencheur */}
      <div className="relative flex justify-center py-3">
        <span className={`h-11 w-11 rounded-full border-4 border-surface-raised bg-brand-blue ${anim(playing, 'motion-safe:animate-intro-press')}`} />
      </div>
      {/* Flash au moment de la photo */}
      <span className={`pointer-events-none absolute inset-0 bg-surface-raised opacity-0 ${anim(playing, 'motion-safe:animate-intro-flash')}`} />
    </div>
  );
}

/** 2. La reconnaissance : radar, puis fiche de l'avion. */
export function ResultScreen({ playing }) {
  return (
    <div className="flex h-full flex-col bg-surface">
      {/* La photo envoyée */}
      <div className="h-[36%] overflow-hidden">
        <DemoPhoto />
      </div>
      <div className="relative flex flex-1 flex-col items-center px-3 pt-3">
        {/* Radar qui tourne pendant l'analyse, puis disparaît */}
        <span
          className={`absolute top-3 h-20 w-20 rounded-full border-2 border-brand-blue
                      bg-[conic-gradient(color-mix(in_srgb,var(--color-brand-blue)_45%,transparent),transparent_30%)]
                      opacity-0 ${anim(playing, 'motion-safe:animate-intro-radar')}`}
        />
        {/* Fiche reconnue */}
        <div className={`flex w-full flex-col items-start gap-1 rounded-md border border-line bg-surface-raised p-2 ${anim(playing, 'motion-safe:animate-intro-rise')}`}
             style={playing ? { animationDelay: '2.3s' } : undefined}>
          <span className="text-[8px] leading-tight font-semibold tracking-wide text-success uppercase">Reconnu à 92 %</span>
          <span className="font-display text-base leading-tight font-bold text-ink">Dassault Rafale</span>
          <span className="-my-1 origin-left scale-[0.75]"><RarityTag rarity={DEMO_RARITY} /></span>
        </div>
      </div>
    </div>
  );
}

/** 3. Le Hangar : la nouvelle vignette arrive avec ses points. */
export function HangarScreen({ playing }) {
  return (
    <div className="flex h-full flex-col gap-2 bg-surface px-3 pt-5">
      <div className="flex items-baseline justify-between">
        <span className="font-display text-xs font-bold whitespace-nowrap text-ink uppercase">Mon Hangar</span>
        <span className="font-mono text-[9px] font-bold whitespace-nowrap text-reward-text">225 pts</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[0, 1, 2].map(i => (
          <span key={i} className="flex aspect-[4/3] items-center justify-center rounded-sm bg-brand-blue-soft text-brand-navy/40">
            <JetShape className="w-[70%]" />
          </span>
        ))}
        {/* La nouvelle prise */}
        <span
          className={`relative flex aspect-[4/3] rounded-sm border-2 border-reward bg-reward-soft
                      ${anim(playing, 'motion-safe:animate-intro-pop')}`}
          style={playing ? { animationDelay: '0.9s' } : undefined}
        >
          <span className="block h-full w-full overflow-hidden rounded-[10px]"><DemoPhoto /></span>
          <span className="absolute -top-1.5 -right-1.5 rounded-full bg-reward px-1.5 py-0.5 text-[8px] font-bold text-on-brand">NOUVEAU</span>
        </span>
      </div>
      {/* « +50 » qui monte */}
      <span
        className={`self-center font-display text-3xl font-bold text-reward ${anim(playing, 'motion-safe:animate-intro-rise')}`}
        style={playing ? { animationDelay: '1.6s' } : undefined}
      >
        +{DEMO_POINTS}
      </span>
    </div>
  );
}

/** 4. Classement et prochain meeting. */
export function PassionScreen({ playing }) {
  const steps = [
    { rank: 2, height: 'h-12', color: 'bg-rarity-argent-soft', delay: '0.3s' },
    { rank: 1, height: 'h-16', color: 'bg-rarity-or-soft', delay: '0s' },
    { rank: 3, height: 'h-9', color: 'bg-rarity-bronze-soft', delay: '0.6s' },
  ];
  return (
    <div className="flex h-full flex-col gap-3 bg-surface px-3 pt-5">
      <span className="font-display text-xs font-bold text-ink uppercase">Classement</span>
      {/* Podium */}
      <div className="flex items-end justify-center gap-1.5">
        {steps.map(step => (
          <div key={step.rank} className="flex w-1/3 flex-col items-center gap-1">
            <span className="h-6 w-6 rounded-full border border-line bg-surface-raised" />
            <span
              className={`flex w-full ${step.height} origin-bottom items-start justify-center rounded-t-md pt-1 font-display font-bold text-ink ${step.color}
                          ${anim(playing, 'motion-safe:animate-intro-grow')}`}
              style={playing ? { animationDelay: step.delay } : undefined}
            >
              {step.rank}
            </span>
          </div>
        ))}
      </div>
      {/* Prochain meeting */}
      <div
        className={`flex items-center gap-1.5 rounded-md border border-line bg-surface-raised p-1.5 ${anim(playing, 'motion-safe:animate-intro-rise')}`}
        style={playing ? { animationDelay: '1.4s' } : undefined}
      >
        <span className="flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-sm bg-brand-navy font-display leading-none font-bold text-on-brand">
          <span className="text-[11px]">J-12</span>
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[7px] leading-tight font-semibold text-ink-muted uppercase">Prochain meeting</span>
          <span className="text-[9px] leading-tight font-bold text-ink">Le Temps des Hélices</span>
        </span>
      </div>
    </div>
  );
}
