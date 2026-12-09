// app/bienvenue/page.js — revoir la présentation de l'appli
//
// Lien « Comment ça marche ? » de l'accueil. Même présentation que celle de
// la première visite (components/WelcomeIntro.js).

import SkyBackground from '@/components/SkyBackground';
import WelcomeIntro from '@/components/WelcomeIntro';

export const metadata = { title: 'Comment ça marche — Flight Hunter' };

export default function BienvenuePage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:max-w-3xl lg:pt-8">
      <SkyBackground />
      <WelcomeIntro />
    </main>
  );
}
