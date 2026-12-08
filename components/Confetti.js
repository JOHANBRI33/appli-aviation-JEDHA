/**
 * components/Confetti.js
 *
 * Pluie de confettis pour fêter un avion ajouté au Hangar avec des points.
 * 28 petits rectangles aux couleurs de la charte tombent en tournant, puis
 * disparaissent (animation CSS confetti, app/globals.css). Pas de dépendance.
 *
 * Les positions, couleurs et vitesses sont calculées à partir du numéro de
 * chaque confetti (pas de hasard) : le résultat est toujours le même.
 * Décor seulement (aria-hidden), rien si l'utilisateur a demandé moins
 * d'animations (motion-safe:).
 */

const COLORS = ['bg-reward', 'bg-brand-blue', 'bg-brand-cyan', 'bg-rarity-or', 'bg-rarity-legendaire'];
const COUNT = 28;

export default function Confetti() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 hidden overflow-hidden motion-safe:block">
      {Array.from({ length: COUNT }, (_, i) => (
        <span
          key={i}
          className={`absolute top-[22%] animate-confetti ${COLORS[i % COLORS.length]} ${i % 3 === 0 ? 'rounded-full' : 'rounded-[2px]'}`}
          style={{
            left: `${(i * 37) % 100}%`,
            width: `${6 + (i % 3) * 2}px`,
            height: i % 3 === 0 ? `${6 + (i % 3) * 2}px` : `${10 + (i % 4) * 2}px`,
            // Écart sur le côté et rotation finale, lus par l'animation
            '--dx': `${((i * 53) % 90) - 45}px`,
            '--rot': `${(i % 2 ? 1 : -1) * (300 + i * 23)}deg`,
            animationDuration: `${1.6 + (i % 5) * 0.25}s`,
            animationDelay: `${(i % 7) * 60}ms`,
          }}
        />
      ))}
    </div>
  );
}
