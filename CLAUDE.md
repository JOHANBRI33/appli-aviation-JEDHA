# CLAUDE.md — Appli aviation (Projet Jedha)

## Le projet

Application web mobile (PWA) pour passionnés d'aviation.
Boucle du MVP : l'utilisateur photographie un avion → une IA de vision identifie son type → la fiche s'affiche → l'avion s'ajoute à « Mon Hangar » → l'utilisateur gagne des points et le badge de la rareté de l'avion (Bronze, Argent, Or, Platine, Légendaire).

Connexion obligatoire pour photographier et identifier un avion (décision du 10/12/2026, qui remplace celle du 02/12/2026 « jouer sans compte ») : `/photo` est protégée (proxy + `requireUser`) et `/api/identifier` répond 401 (`code: 'connexion'`) sans session. Restent ouverts à tous : l'accueil de présentation, la recherche, les fiches et le calendrier. Le parcours « visiteur » de `/photo` (`reprise.js`) ne sert plus qu'au retour après une session expirée.

Projet de formation : 3 personnes, MVP livré en 6 semaines, environ 180 h au total.
Priorité absolue : une boucle simple qui marche de bout en bout, plutôt que beaucoup de fonctionnalités.

## Stack

- Next.js 16 (App Router), JavaScript
- Tailwind CSS 4, conception mobile d'abord (configuration dans `app/globals.css`, bloc `@theme` : pas de `tailwind.config.js`)
- Supabase : Postgres, Auth (email/mot de passe et OAuth Google pour les comptes existants et les premières inscriptions), Storage (photos des utilisateurs)
- `@supabase/supabase-js` et `@supabase/ssr`
- IA de vision : Gemini (`@google/genai`), appelée uniquement côté serveur
- Carte : `leaflet` 1.9.4 + `react-leaflet` 5.0.0, tuiles OpenStreetMap, chargée uniquement dans le navigateur (`next/dynamic` avec `ssr: false`)
- Vols en direct : API publique adsb.lol (licence ODbL), appelée uniquement côté serveur
- Déploiement : Vercel (mise en ligne automatique depuis `main`), domaine de production https://www.flighthunter.net

## Commandes

- `npm install` : installer les dépendances
- `npm run dev` : lancer en local
- `npm run build` : vérifier que le projet compile avant chaque pull request
- `npm run lint` : vérifier le style du code
- `npm run test:vision` : lancer le script de test de reconnaissance (photos dans `scripts/test-vision/photos/`)
- `npm run import:selection` : étape 1 de l'import, choisit les avions et hélicoptères les plus connus sur Wikidata → `scripts/import-catalogue/candidats.json` (à relire par l'équipe)
- `npm run import:musees` : musées d'aviation de France depuis Wikidata → `scripts/import-musees/musees.json` (à relire : case `include`), `apercu.md` et `supabase/seed/museums.sql`
- `npm run import:catalogue` : étape 2, génère `supabase/seed/aircraft.sql` (Wikidata + photos Commons + résumés Wikipédia) et le rapport `apercu.md`. Ajouter `-- --rafraichir` pour ignorer le cache

## Structure des dossiers

- `app/` : pages et routes
  - `app/page.js` : accueil épuré façon Shazam (décisions d'équipe du 10/12/2026) : un seul écran avec le logo et le rond « Mon compte » (vers `/connexion` pour un visiteur), au centre le très gros bouton rond Scanner (`components/ScanHero.js` : 208 px dans des ondes radar de 288 px `animate-scan-ring`, « Appuie pour scanner un avion », « Importer une photo ») qui ouvre directement l'appareil photo intégré (`/photo?camera=1`, prop `openCamera` de `PhotoClient`), et le bouton « Comment ça marche ? » (`HowItWorksButton`, vers `/bienvenue`) ; rien d'autre (stats, menu, prochain meeting et derniers ajouts retirés : Hangar, Classement, Ciel, Recherche et Calendrier sont dans la barre du bas) ; liens légaux en bas de la page ; sans compte, même écran avec « Quel est cet avion ? » et le bouton « Identifier » (`/photo` demande la connexion puis y revient)
  - Première visite de l'accueil (compte ou visiteur) : présentation « Comment ça marche » à la place de l'accueil (décision d'équipe du 10/12/2026 : du texte comme la première version, avec des vues d'écran animées comme une petite vidéo ; l'animation dessinée du meeting a été retirée) : `components/WelcomeIntro.js` : logo, « Passer », slogan « Le Shazam de l'air » (`SLOGAN`, `lib/intro.js`), barres de progression façon « story » (une étape toutes les 5,5 s, `animate-intro-progress`, arrêt à la dernière ; un geste de l'utilisateur coupe le défilement automatique ; doigt appuyé sur le téléphone = pause), 4 étapes qu'on fait glisser du doigt (scroll-snap) : Photographie un avion, L'IA le reconnaît, Collectionne-le, Vis ta passion ; chacune avec un téléphone dessiné (`components/IntroScreens.js` : `PhoneFrame` et 4 écrans simplifiés de l'appli qui s'animent quand l'étape est affichée : vraie photo d'un Rafale dans le viseur (on cadre, déclic, flash), radar puis fiche « Dassault Rafale · Platine », Hangar où la photo arrive en vignette avec « +100 », podium qui monte et prochain meeting ; écrans dessinés aux couleurs de la charte, photo `DEMO_PHOTO` (celle de la fiche Rafale, Wikimedia Commons) avec son crédit sous le téléphone, `PhotoCredit`), « Étape n », titre et texte ; points de navigation, « Suivant » puis « Commencer » ; moins d'animations : pas de défilement automatique, écrans fixes dans leur état final ; « Commencer » et « Passer » appellent la Server Action `finishIntro` (`app/bienvenue/actions.js`) qui pose le cookie `INTRO_COOKIE` (`lib/intro.js`, 1 an, lu côté serveur par `app/page.js` : pas de clignotement) puis ouvre l'accueil ; `app/bienvenue/` : revoir la présentation, par le lien « Comment ça marche ? » en bas de l'accueil
  - `app/labo/` : page de test de reconnaissance (dev uniquement)
  - `app/avions/[id]/` : fiche d'un avion (`components/AircraftSheet.js` ; photo Commons montrée en entier, `object-contain`, hauteur selon la photo jusqu'à 360 px, la même photo floutée en fond, crédit sous la photo) ; en bas, « Déjà dans ton Hangar · vu en vrai » (lien « Voir ») si l'avion y est, sinon « Tu le croises ? Prends-le en photo » et le bouton « Scanner » (`HangarPanel`) ; si on vient du Hangar (`?depuis=hangar`), la prise de vue de l'utilisateur et le bouton « Demande au Copilote » (`components/CopiloteChat.js`, voir « Chatbot (n8n) ») ; avec plusieurs photos, la galerie (`components/CapturePhotos.js` : « Choisir comme couverture », « Supprimer cette photo », désactivé sur la couverture) ; `actions.js` : Server Actions `setCoverPhoto` et `deleteCapturePhoto`
  - `app/photo/` : prise de photo et résultat, ouverts à tous. Plusieurs photos du même avion (10 au plus : galerie en sélection multiple, ou appareil photo intégré en rafale `app/photo/CameraBurst.js` (getUserMedia : un appui = une photo, doigt maintenu = une rafale d'une photo toutes les 0,3 s, sans « Reprendre / Utiliser » entre deux photos ; « Terminer » ; pincer l'écran zoome la caméra et non plus la page, boutons 1× 2× 4× : zoom de la caméra si le téléphone le permet, sinon zoom numérique jusqu'à 4× avec la photo recadrée au centre ; s'il ne s'ouvre pas, appareil photo du téléphone, une photo à la fois) ; les photos de l'appareil photo passent toujours par l'écran « Tes photos », avec le compteur « 3 / 10 photos », et l'analyse ne part qu'au clic sur « Identifier cet avion » ; une seule photo de la galerie est analysée tout de suite) : miniatures avec le badge « La plus nette » (netteté seule) et les indices « Sombre », « Surexposée », « Avion petit » (`lib/qualite-photo.js`), aucune photo écartée ; la plus nette est proposée, l'utilisateur peut en toucher une autre ; UNE seule photo part à Gemini (1600 px), une série = une analyse du quota. Photo prise à l'instant avec l'appareil photo (moins de 10 min) : au moment de l'envoi, « Utiliser ta position ? » (pour reconnaître les avions qui passent au-dessus de toi), position arrondie à ~1 km envoyée avec la photo ; refus ou erreur : analyse normale ; une photo de galerie n'utilise jamais la position. Croisement réussi : « Confirmé par le ciel en direct » et « Probablement le vol AFR12AB (Air France, Airbus A320) · En vol à 3 km », ou, au niveau catégorie, les avions proches comme candidats (« En vol / Au sol à X km »), crédit « Vols : adsb.lol (ODbL) ». Après le résultat, « Mes photos » : « Garder » (1 à 3, décision du 09/12/2026 ; la base en accepte 5) et la couverture (étoile), par défaut les plus nettes (`sharpestKeys` : 3 au plus, netteté d'au moins la moitié de la meilleure), la plus nette en couverture ; les photos non cochées ne sont jamais envoyées. Premier candidat ≥ 70 (sur 100) et niveau plus précis que la catégorie : un seul modèle avec ses indices ; sinon « Je ne suis pas sûr » et les candidats avec leur pourcentage ; toujours la ligne du niveau (« Famille identifiée : Airbus A320 ») ; « Ce n'est pas ça » : autre candidat ou recherche dans le catalogue (catalogue léger chargé par `page.js`), un avion trouvé par la recherche entre au Hangar avec 0 point. Compte : « Ajouter à mon Hangar ». Visiteur : « Crée ton compte pour garder cet avion » et « J'ai déjà un compte » ; limite atteinte : « Crée un compte pour continuer à identifier des avions ». `reprise.js` garde le résultat et les photos gardées (la couverture seule si la place manque, et l'écran le dit) dans localStorage (24 h au plus, effacés dès la relecture, chaque accès protégé) pendant l'inscription ou la connexion, ou si la session expire ; au retour (`/photo?reprise=1`), l'avion d'un visiteur est ajouté au Hangar tout seul ; sinon « Reprends la photo »
  - `app/compte/` : « Mon compte » (connexion obligatoire) : rond en 96 px (photo, sinon avatar, sinon initiale), pseudo, email, « Ma photo » (`ProfilePhoto.js` : « Utiliser ma photo » / « Changer ma photo », « Supprimer ma photo », visible uniquement par l'utilisateur), choix de l'avatar (`AvatarPicker.js` : grille des 10, enregistré tout de suite par la Server Action `updateAvatar`, ce que voient les autres), « Changer mon mot de passe » (`/nouveau-mot-de-passe`), « Se déconnecter » et « Supprimer mon compte » (`app/compte/supprimer/` : on retape son pseudo ; Server Action `deleteAccount` dans `app/compte/actions.js` : photos du Hangar et photo de profil effacées avec la session, puis compte supprimé avec la clé service_role, profil et Hangar en cascade) ; accès par le rond en haut de l'accueil, et l'icône à droite de la barre du haut sur ordinateur
  - `app/hangar/` : Hangar de l'utilisateur, lu dans la vue `hangar` (score, badges, puis le titre « Vus en vrai · n » à la place des anciens onglets, retirés avec la Collection : changement de design à valider avec Fred ; barre « Catalogue » sous le titre, prop `afterTabs` de `HangarTabs.js`) ; chaque vignette ouvre la carte à collectionner ; à partir de 2 avions, recherche par nom ou constructeur et tri en pastilles « Récents », « A → Z », « Constructeur » (groupes par constructeur) et « Rareté » (groupes du Légendaire au Bronze), dans le navigateur (`HangarTabs.js`) ; `actions.js` : Server Action « Retirer de mon Hangar » (supprime les lignes `photos` de l'avion puis leurs fichiers)
  - `app/connexion/`, `app/inscription/` : inscription et connexion par email/mot de passe avec pseudo, ou par Google ; à sa première connexion Google, la personne choisit ensuite son pseudo dans `/choisir-pseudo` ; `app/auth/actions.js` : Server Actions `signUp`, `signIn`, `signInWithGoogle`, `signOut` ; `signIn` renvoie `{ ok, next }` : `ConnexionForm.js` propose alors au navigateur d'enregistrer le mot de passe (`PasswordCredential`, Chrome et appli Android ; l'appli ne garde jamais le mot de passe) puis ouvre `next` ; `app/auth/confirm/` : retour des liens email et du callback OAuth, échange du code contre la session
  - `app/mot-de-passe-oublie/` : « Mot de passe oublié » (lien depuis /connexion) : envoie le lien de réinitialisation (Server Action `requestPasswordReset`) ; le lien ouvre la session via `app/auth/confirm`, puis `app/nouveau-mot-de-passe/` (Server Action `updatePassword`, puis accueil). Le cookie `RESET_COOKIE` (`lib/redirection.js`) dit à `/auth/confirm` qu'un lien `?code=…` vient d'une réinitialisation
  - `app/choisir-pseudo/` : « Choisis ton pseudo » pour un compte connecté sans profil (créé avant la migration 003 ou lors d'une première connexion Google) ; `/hangar` et `/photo` y renvoient (`requireProfile` dans `lib/auth.js`)
  - `app/calendrier/` : « Sorties aviation », deux onglets (`SortiesTabs.js`, même sélecteur que le Hangar, onglet dans l'adresse `?onglet=musees`) : **Musées** (décision d'équipe du 10/12/2026, `MuseesClient.js`) : musées d'aviation de France façon Airbnb : « Où vas-tu ? » (ville tapée, suggestions de `/api/lieux`) ou « Près de moi » (position du téléphone, distance calculée dans le navigateur, jamais envoyée), distance autour (25, 50, 100 ou 300 km, 100 par défaut), carte Leaflet avec une pastille par musée et sa distance (`CarteMusees.js`, toute la France sans point de départ), puis cartes : photo Commons créditée, ville (département), « À 8 km », « Itinéraire » (Google Maps), « Site officiel » ou « Wikipédia » ; table vide ou absente : « Les musées arrivent bientôt » ; **Meetings** : meetings et salons à venir, filtrables par mois (écran 12), lus dans la table `events` ; les événements terminés disparaissent seuls, le sous-titre (« Saison 2027 ») et les filtres (« Mai 2028 » s'il y a plusieurs saisons) suivent les dates ; lien « Site officiel », ou « Voir sur OpenAgenda » pour un événement venu d'OpenAgenda ; « Ajouter à mon agenda » sur chaque événement daté (fichier .ics) ; le jour J (ou pendant un meeting de plusieurs jours), encart « C'est aujourd'hui ! » avec un bouton vers le Scanner (date lue dans le navigateur, à l'heure de Paris)
  - `app/mentions-legales/`, `app/confidentialite/` (RGPD), `app/cgu/` (conditions d'utilisation : l'appli ne vend rien, donc pas de CGV), `app/contact/` (bouton « Écrire à l'équipe », lien mailto, sans formulaire) : pages légales, publiques, mise en page commune `components/LegalPage.js` (fond uni, `LegalSection`) ; informations (éditrice Alexandra Robins, email de contact, date de mise à jour) dans `lib/legal.js`, à changer à un seul endroit ; `components/LegalFooter.js` : liens en bas de l'accueil, de « Mon compte » et des pages légales ; l'inscription rappelle que créer un compte vaut acceptation des CGU et de la politique de confidentialité. Le texte de `/confidentialite` suit ce que fait l'appli : le mettre à jour à chaque nouvelle donnée collectée (il dit que l'API Gemini est utilisée en version payante, facturation activée : Google ne réutilise pas les photos ; à corriger si la facturation est coupée). CGU : 18 ans minimum (décision du 09/12/2026, conditions de l'API Gemini)
  - `app/admin/` : espace admin, réservé aux administrateurs (colonne `profiles.is_admin`, migration 016, lue par la fonction `is_admin()` ; les 4 membres de l'équipe) ; un autre compte reçoit une 404. Chiffres de la fonction SQL `get_admin_stats()` appelée avec la session (jamais la clé service_role), totaux seulement (aucun pseudo ni email) : KPI (comptes, actifs 7 jours, avions vus, avions différents, analyses 24 h, photos, taux de correction, confiance moyenne), funnel (compte créé → 1er avion → 3 avions → 10 avions), activité des 14 derniers jours, OKR (objectifs et cibles dans `lib/okr.js`, à valider en équipe). Lien « Espace admin » dans « Mon compte » pour les administrateurs. Mesure d'audience (visites, analyses sans compte) : la table d'événements anonymes `app_events` existe (migration 016), seules les analyses y sont écrites pour l'instant (décision du 09/12/2026)
  - `app/hangar/carte/[id]/` : carte à collectionner d'un avion vu en vrai (écrans 13 et 13b)
  - `app/classement/` : classement (connexion obligatoire) : appelle `get_leaderboard(100)` avec la session de l'utilisateur, podium des 3 premiers (cartes en métal or, argent, bronze : cadre et pastille dégradés de `lib/metaux.js` (`OR_VIF` plus jaune et `CUIVRE` plus rouge que sur la carte à collectionner, pour bien les distinguer), fond `PODIUM_TINTS` de la même teinte, couronne de laurier pâle autour de l'avatar, reflet `podium-shine` qui passe toutes les 5 s, décalé d'une carte à l'autre ; couronne et étoiles qui scintillent `animate-twinkle` pour le 1er ; joueur connecté entouré de bleu) puis liste jusqu'au 20e, avec l'avatar de chacun (40 px ; sur sa propre ligne, l'utilisateur voit sa photo de profil s'il en a une, `getMyProfilePhotoUrl`, jamais montrée aux autres), ligne de l'utilisateur surlignée (pseudo comparé sans tenir compte des majuscules) ; hors du top 20, encadré « Toi : 34e · 150 pts » (« pas encore classé » et invitation à scanner s'il n'a vu aucun avion). À égalité de score, même rang (1, 2, 2, 4) sans changer l'ordre de la fonction. Accès depuis la barre du bas (onglet Classement), le Hangar et la barre du haut
  - `app/ciel/` : « Le ciel autour de moi » (connexion obligatoire) : carte des avions en vol à environ 50 km. `CielClient.js` demande la position à l'ouverture (refusée → centrer sur Bordeaux-Mérignac), appelle `/api/ciel` toutes les 30 s quand l'écran est visible (pause sinon), affiche « Mis à jour il y a X s » et un message clair si adsb.lol ne répond pas ; `CarteCiel.js` : carte Leaflet (crédits OpenStreetMap et adsb.lol toujours visibles), avions orientés selon leur cap ; la carte change de `key` chaque fois que Next cache la page (retour arrière : Next 16 cache les pages quittées au lieu de les démonter, et Leaflet refuse de se réinstaller dans le même `<div>`) ; `error.js` : « La carte n'a pas pu s'afficher ». Musées d'aviation sur la même carte (`components/MuseumMarkers.js`, lus par `page.js`), boutons « Avions » / « Musées » qui affichent ou cachent chaque calque, musée touché : encadré avec la distance, « Itinéraire », « Site officiel » et « Tous les musées ». Accès depuis la barre du bas (onglet Ciel) et la barre du haut
  - `app/api/identifier/` : route serveur de reconnaissance (Gemini, puis fiche du catalogue Supabase ou de Wikidata), ouverte aux visiteurs avec une limite d'analyses (`lib/quota.js`) ; ajout automatique au catalogue réservé aux comptes. Champs facultatifs `lat` et `lon` : avions proches demandés à adsb.lol EN MÊME TEMPS que Gemini (3 s au plus ; lent, 429 ou panne : sans croisement, sans message), puis `lib/croisement-ciel.js` ; ouvert aux visiteurs. Réponse : `ciel` (null, `confirmation` ou `proposition`) et `premier_gemini` (1er candidat avant le croisement, celui qu'on enregistre)
  - `app/api/ciel/` : `GET /api/ciel?lat=&lon=` (connexion obligatoire) : avions en vol autour du point (`lib/adsb.js`), chacun relié à sa fiche par son code OACI (`lib/codes-oaci.js`) ; renvoie aussi `now`, l'heure des données
  - `app/api/lieux/` : `GET /api/lieux?q=toul` (ouverte à tous) : 5 communes de France au plus avec leur position, pour « Où vas-tu ? » ; géocodeur public de l'IGN (`data.geopf.fr/geocodage`, qui remplace l'API Adresse), appelé seulement côté serveur, réponses gardées un jour
  - `app/api/chatbot/` : `POST /api/chatbot` (connexion obligatoire, 401 sinon) : reçoit `{ message, aircraftName }` (500 et 120 caractères au plus), ajoute `userId` lu dans la session et appelle le Webhook n8n (`N8N_CHATBOT_URL`, en-tête `x-flighthunter-secret` = `N8N_CHATBOT_SECRET`, 30 s au plus) ; renvoie `{ reply }` ; 503 sans configuration, 502 si n8n répond mal, 504 s'il est trop lent ; aucune question écrite dans les journaux
  - `app/api/evenements/[id]/agenda/` : fichier .ics d'un événement relu et daté (`lib/agenda.js`), pour « Ajouter à mon agenda » ; 404 sans dates
  - `app/api/evenements/import/` : tâche automatique du Calendrier (chaque lundi, `vercel.json`) : ajoute les meetings repérés sur OpenAgenda dans `events` avec `verified = false` ; protégée par `CRON_SECRET`
- `components/` : composants réutilisables
  - `components/AircraftCard.js` : carte fiche avion (photo + données techniques)
  - `components/SkyBackground.js` : fond ciel animé des écrans principaux, nuages réalistes (cumulus) : 4 dessins `public/nuages/nuage-1.svg` à `nuage-4.svg` (bosses déformées par un filtre SVG feTurbulence + feDisplacementMap, blanc dessus, gris-bleu dessous) affichés en `<img>` (filtre calculé une fois, mouvements en transform) ; profondeur : grands nuages nets devant, nuages moyens plus pâles derrière (ils dérivent de côté, montent un peu et gonflent à mi-chemin ; les grands bougent plus et plus vite), petits nuages lointains qui défilent de droite à gauche (`nuage-5.svg` : nuage plat, sans bosse haute, aussi pour le nuage moyen en haut à droite) ; prop `scene="aerodrome"` (écran Mon Hangar) : décor au sol derrière les badges, ligne du sol juste en dessous (haut du dessin à 230 px, 250 px sur ordinateur ; sol de couleur pleine jusqu'en bas, qui cache les nuages, avec deux pistes en perspective : axe en tirets, bandes du seuil), `components/AerodromeScene.js` (hangar arrondi avec enseigne « HANGAR 1 », nervures et portes coulissantes, tour de contrôle avec vitres, rambarde et feu d'antenne, manche à air rayée, hangar à toit pointu avec fermes, fenêtres et un avion, petit avion avec hublot et roues, buissons, pistes en perspective avec feux de bord qui s'allument du bas vers le haut en boucle, `animate-runway-chase`, allumés fixes si moins d'animations), silhouettes bleu nuit très pâles avec contours plus foncés ; `components/SkyFlyers.js` : un appareil passe de temps en temps derrière les nuages (hélice, ligne, militaire, hélicoptère en diagonale, oiseaux), rien si l'utilisateur a demandé moins d'animations
  - `components/AirshowSky.js` : meeting aérien dans le ciel de `/calendrier` (looping, patrouille de 5 en flèche avec fumées bleue, blanche et cyan, croisement de deux avions), en boucle sur 30 s, en haut de l'écran et AU-DESSUS du contenu (`z-[5]`, sous les barres de navigation), fumées légères, chaque avion entre par un bord de l'écran et sort par l'autre (tracés loin hors du cadre, SVG en `overflow-visible`) ; les avions habituels du ciel sont retirés sur cet écran (`<SkyBackground flyers={false} />`) ; SVG animé (`<animateMotion>` + fumée dessinée par `stroke-dashoffset`) ; rien si l'utilisateur a demandé moins d'animations
  - `components/HomeLogoLink.js` : logo cliquable en haut à droite (Rechercher, Shows & meetings) qui ramène à l'accueil, avec un halo à l'arrivée (`animate-halo`) ; masqué sur ordinateur
  - `components/TopNav.js` : barre de navigation du haut, sur ordinateur, avec le rond « Mon compte » (prop `account`) (lg: 1024 px et plus) ; la barre du bas (BottomNav) est masquée ; bouton « Importer » vers `/photo` : déjà sur `/photo`, il envoie le signal `NEW_PHOTO_EVENT` et l'écran photo repart de zéro (un lien vers la même adresse ne remet pas l'écran à zéro) ; `components/BottomNav.js` : barre du bas sur téléphone, 6 onglets (Accueil, Hangar, Classement, [Scanner], Ciel, Recherche, Calendrier ; libellés en 10 px), Scanner au centre vers `/photo?camera=1`, caché sur l'accueil
  - `components/Avatar.js` : le rond d'un utilisateur, partout : sa photo de profil (`object-cover`, recadrée au centre, seulement pour lui-même), sinon son avatar (image entière, `object-contain`, marge de 10 % du diamètre en px : jamais un padding en %, calculé sur le parent), sinon l'initiale du pseudo sur bleu nuit ; cercle blanc (`bg-surface-raised`, bordure `border-line`). `components/AccountBadge.js` : le rond « Mon compte » de la barre du haut (Server Component, passé à TopNav par `app/layout.js`), icône pour un visiteur. `lib/avatars.js` : la liste des 10 et leurs textes alternatifs (« Avatar : hélicoptère jaune »…)
- `components/CountUp.js` (nombre qui défile jusqu'à sa valeur), `components/ShinyBadge.js` (badge de rareté qui arrive avec un rebond et un reflet), `components/Confetti.js` (confettis en CSS) : animations des moments de jeu (« +50 » et badge après l'ajout au Hangar, score et badges à l'ouverture du Hangar) ; le radar de l'analyse est dans `app/photo/PhotoClient.js` (`RadarSweep`) ; tout est coupé si l'utilisateur a demandé moins d'animations
- Boutons vivants (utilitaires de `app/globals.css`) : `btn-press` (s'enfonce sous le doigt, tous les boutons), `btn-shine` (reflet toutes les 4 s, bouton principal de l'écran), `btn-fill` (fond bleu clair qui se remplit, boutons et cartes secondaires), `btn-icon-move` (grande carte bleue de l'accueil : `data-move="tilt"` / `"forward"`), `scan-halo` (halo qui respire autour du Scanner de la barre du bas, bouton caché sur l'accueil qui a déjà son gros Scanner), `btn-3d` (bouton principal brillant en gélule, modèle « boutons à effet lumière » du 09/12/2026 : forme de gélule imposée, reflet clair sur la moitié haute, liseré clair à l'intérieur du bord, halo bleu dessous, majuscules espacées ; tous les boutons bleus de l'appli, Scanner compris, ronds restent ronds) / `btn-3d-plain` (à ajouter à `btn-3d` : sans le liseré clair, seulement le halo ; « Ajouter à mon Hangar » après l'identification, posé seul en bas de l'écran, sans bandeau ni trait, demande du 11/12/2026) / `btn-3d-danger` (le même en rouge) / `btn-gloss-light` (boutons secondaires en gélule blanche brillante : Créer un compte, Se déconnecter, Partager, Retirer…) / `gloss` (reflet et petite ombre ajoutés à un élément qui garde sa forme : pastilles de filtre du Calendrier, du Hangar et de la Recherche, onglet actif du Hangar, icônes des cartes du menu de l'accueil, liens « Site officiel », « Ajouter à mon agenda », « Voir le classement » en petites gélules) / `btn-3d-light` (cartes cliquables : relief par une tranche plus foncée, faite avec une bordure ; la carte y descend à l'appui) ; coupés si l'utilisateur a demandé moins d'animations
- `components/CollectibleCard.js` : carte à collectionner (recto, verso, retournement), format allongé (325 × 524 px), cadre en métal selon la rareté ; au verso, uniquement la fiche technique de base (premier vol, mise en service, vitesse max, dimensions, autonomie, plafond, exemplaires, pays, constructeur, moteurs ; valeurs connues seulement), qui défile si elle est longue, seulement quand le verso est montré (sinon Chrome montre sa barre à travers le recto) (utilitaire `card-scroll` : barre fine, fondu en bas)
- `public/` : logo (`logo-flight-hunter.png`), avatars (`avatars/avatar-01.webp` à `avatar-10.webp`, 768 × 768 px, fond blanc ou transparent), icônes de l'appli (`icons/`) ; `sw.js` (service worker : page `hors-ligne.html` quand le téléphone n'a pas de réseau, rien d'autre en cache) ; `.well-known/assetlinks.json` (lien entre le site et l'appli Android `net.flighthunter.app` : empreinte de la clé de signature)
- `components/ServiceWorkerRegister.js` : enregistre `public/sw.js` (production seulement), placé dans `app/layout.js`
- `app/manifest.js` : manifeste de l'appli installable (nom, icônes, couleurs) ; base de l'appli Android : garder `id` et `start_url` à `/`
- `proxy.js` (remplace `middleware.js` dans Next 16) : rafraîchit la session Supabase et renvoie vers `/connexion` les pages réservées aux comptes (`/hangar`, `/classement`, `/ciel`, `/compte`, `/admin`, `/photo`)
- `lib/supabase/` : clients Supabase (navigateur, serveur, `proxy.js` pour la session, et `admin.js` avec la clé service_role, serveur uniquement)
- `lib/auth.js` : `getCurrentUser`, `requireUser`, `getMyProfile` (pseudo et avatar lus dans `profiles` ; sans la colonne `avatar`, migration 009 pas encore exécutée, lu sans elle), serveur uniquement
- `lib/redirection.js` : paramètre `?suivant=` de la connexion, limité aux chemins internes (`safeNextPath`) ; cookie `NEXT_COOKIE` : page de retour après l'inscription, posé par `signUp` quand l'email doit être confirmé et relu par `/auth/confirm` (le lien du mail ne porte pas `suivant`), chemin interne seulement, vérifié à l'écriture et à la lecture
- `lib/quota.js` : limite d'analyses de photos (quota Gemini) : 15 par heure et 50 par 24 h pour un visiteur (compté par adresse IP : tous les téléphones d'un même Wi-Fi la partagent), 30 et 100 pour un compte ; empreinte HMAC-SHA256 salée (`RATE_LIMIT_SALT`), fonction SQL `consume_identify_quota` appelée avec la clé service_role ; compteur injoignable : visiteur refusé, compte accepté
- `lib/captures.js` : Hangar de l'utilisateur connecté lu dans la vue `hangar` (`getMyCaptures`, `getMyCapture` : une « capture » = un avion du Hangar, avec `photo_path` = couverture et `seen_at` = première photo), photos d'un avion lues dans `photos` (`getCapturePhotos`) et adresses signées de ses photos (serveur)
- `lib/qualite-photo.js` : navigateur, qualité d'une photo sur un canvas de 512 px en niveaux de gris : netteté (variance du Laplacien, comparée seulement au sein d'une série), exposition, part de l'image occupée par l'avion (approximation, fond estimé sur les bords) ; miniature JPEG
- `lib/reduced-motion.js` : navigateur, `usePrefersReducedMotion(serverValue)` : réglage « Moins d'animations » lu avec `useSyncExternalStore` (pas de `useEffect` + `setState`, refusé par le lint), suit un changement de réglage en direct ; utilisé par `AirshowSky`, `CountUp` et `WelcomeIntro`
- `lib/profile-photo.js` : photo de profil depuis le navigateur : vérification (JPEG, WebP ou PNG, 5 Mo maximum), réduction (browser-image-compression) puis carré de 512 px recadré au centre (WebP, ou JPEG si le navigateur ne sait pas produire de WebP, au même chemin), envoi avec remplacement, suppression ; `lib/profile-photo-storage.js` : bucket et chemin `<user_id>/photo.webp`, partagés avec le serveur ; `getMyProfilePhotoUrl()` (`lib/auth.js`) : adresse signée 1 h de SA photo, à n'utiliser que pour l'afficher à son propriétaire
- `lib/enregistrer-capture.js` : envoi des photos gardées (`<user_id>/<attemptId>-<n>.jpg`) puis ajout de leurs lignes dans `photos` en une seule fois depuis le navigateur (la couverture et ce que Gemini avait proposé sur chaque ligne), avec délais maximum et nouvel essai sans doublon ; avion déjà vu en vrai → photos ajoutées à sa galerie, sans nouvelle couverture ni nouveaux points (5 au total, au-delà rien n'est envoyé : « gallery-full »)
- `app/error.js` : écran d'erreur en français de toute l'appli (« Cette page n'a pas pu s'afficher », « Réessayer », lien vers l'accueil), à la place de l'écran anglais de Next.js ; `components/ErrorScreen.js` : l'écran partagé avec `app/ciel/error.js`
- `components/HangarTile.js`, `components/RemoveCaptureButton.js`, `components/AuthForm.js` : vignette du Hangar (toujours un avion vu en vrai), bouton « Retirer de mon Hangar », champs des formulaires de connexion ; `components/PasswordField.js` : champ mot de passe avec l'œil pour l'afficher ou le masquer
- `lib/catalogue.js` : recherche d'un avion dans la table `aircraft` par ses alias, ajout automatique d'un avion trouvé sur Wikidata
- `lib/identification.js` : appel à Gemini. `identifyAircraftFree` (identification libre, utilisée par l'appli) et `parseIdentification` (vérifie le JSON, repli « non reconnu » s'il est illisible) ; `identifyAircraft` + `loadCatalogue` (mode catalogue, gardé pour `npm run test:vision`)
- `lib/niveaux-identification.js` : navigateur et serveur : seuil `CONFIDENCE_THRESHOLD` (70, échelle 0–100), `percentToRatio` (SEULE conversion 0–100 → 0–1 de `photos.confidence`), `isConfident`, `levelText`, `proposedCatalogueIds`
- `lib/texte.js` : `normalizeText` (minuscules, sans accents), partagé par `/recherche` et `/photo`
- `lib/wikidata.js` : fiche d'un avion depuis son nom (recherche Wikidata, données techniques, photo Commons, résumé Wikipédia, rareté), gardée en mémoire 24 h ; `parseAircraft` et `toAircraftRow` sont partagés avec le script d'import
- `lib/evenements.js` : `getUpcomingEvents()`, événements relus et à venir (dernier jour pas encore passé, à l'heure de Paris ; sans dates : jusqu'à la fin de leur mois), toutes saisons confondues, lus dans la table `events` et mis en cache une heure
- `lib/musees.js` : `getMuseums()`, musées relus et visibles de la table `museums`, mis en cache une heure ; table absente : liste vide
- `lib/distance.js` : `distanceKm` (à vol d'oiseau) et `formatKm` (« 8 km »), navigateur et serveur
- `components/MuseumMarkers.js` : pastilles des musées sur une carte Leaflet (icône musée + distance), partagées par l'onglet Musées et le Ciel
- `lib/agenda.js` : `eventToIcs(event)`, fichier iCalendar d'un événement sur la journée (agendas Apple, Google, Outlook), écrit sans dépendance
- `lib/openagenda.js` : recherche des meetings aériens à venir sur OpenAgenda (API publique Opendatasoft, sans clé), triés par titre
- `lib/adsb.js` : avions en vol via adsb.lol (`/v2/point/{lat}/{lon}/27`, rayon en milles nautiques), serveur uniquement : position arrondie à environ 5 km, réponse gardée 30 s par zone dans le cache partagé (`'use cache: remote'`), erreurs gardées aussi (30 s pour une panne, 10 min pour un accès refusé ou bloqué, jusqu'à `Retry-After` pour un 429), un message par cas (accès refusé, accès bloqué, trop de demandes, panne), délai de 10 s, unités métriques ; réponses en erreur notées dans la console serveur (code, en-têtes utiles, début du corps, jamais la clé ni la position)
- `lib/croisement-ciel.js` : fonction pure qui départage les candidats de Gemini avec les avions à moins de 30 km (`SKY_RADIUS_KM`), reliés au catalogue par leur code OACI. Candidat qui vole à côté et à 30 % au moins : +20 (plafond 95, jamais de baisse), en tête. Niveau catégorie : jusqu'à 3 avions proches deviennent les candidats (confiance null, donc « Je ne suis pas sûr »). Sinon inchangé. Les avions proposés par le ciel comptent comme candidats (`proposed_aircraft_ids`, 3 fiches au plus). Réglages en constantes nommées en haut du fichier. Compagnie lue dans l'indicatif (table courte écrite à la main)
- `lib/codes-oaci.js` : correspondance code de type OACI → avion du catalogue (table `aircraft_icao_types`), cache d'une heure ; sans la table, la carte marche sans liens vers les fiches
- `lib/metaux.js` : dégradés métal (bronze, argent, or, platine, violet) partagés par la carte à collectionner et le podium du classement
- `lib/points.js` : barème de la rareté (niveau, points, badge) ; `earnsPoints` / `capturePoints` : un avion vu en vrai ne rapporte ses points que s'il fait partie des candidats de Gemini (`proposed_aircraft_ids`), règle recopiée dans la colonne `earns_points` de la vue `hangar` (migration 016), dont `earnsPoints` lit directement la valeur. Utilisé par le Hangar, le classement (« Toi : … ») et la fiche (`?depuis=hangar`)
- `components/RarityTag.js` et `components/RarityBadge.js` : étiquette et badge ailé de rareté
- `public/badges/` : les 5 badges ailés en SVG (bronze, argent, or, platine, legendaire)
- `supabase/migrations/` : schéma de la base, versionné
  - `001_aircraft.sql` : table aircraft, RLS
  - `002_aircraft_details.sql` : données techniques en plus, sources, alias, `enwiki_title`, `verified`
  - `003_users.sql` : `profiles`, `captures`, RLS, bucket `captures`, `username_available`, `get_leaderboard`
  - `004_create_my_profile.sql` : `create_my_profile(new_username)`, profil d'un compte qui n'en a pas (écran « Choisis ton pseudo »)
  - `005_events.sql` : table `events` du Calendrier, RLS, et les 7 événements de départ (déjà relus)
  - `006_aircraft_icao_types.sql` : table `aircraft_icao_types` (code OACI → avion), lecture publique
  - `007_icao_types_match.sql` : colonnes `match_kind` (`exact` / `family`) et `type_name` (vrai type, ex. « Airbus A319 »)
  - `008_identify_quota.sql` : table `identify_usage` et fonction `consume_identify_quota` (limite d'analyses), à exécuter dans Supabase (table remplacée par `app_events` dans la 016)
  - `009_profile_avatar.sql` : colonne `profiles.avatar` (1 à 10, null = initiale), `get_leaderboard` renvoie aussi l'avatar, à exécuter dans Supabase
  - `010_profile_photo.sql` : colonne `profiles.photo_path` (lisible seulement par son propriétaire, fonction `my_profile_photo_path()`), bucket privé `profile-photos` et ses règles, à exécuter dans Supabase
  - `012_capture_photos.sql` : table `capture_photos` (galerie, 5 photos au plus, couverture comprise), copie des photos existantes, RLS, trigger qui protège la couverture, `captures_guard` : la couverture peut changer vers une photo de la galerie ; requête de vérification à lancer avant, à exécuter dans Supabase (remplacée par la table `photos` dans la 016)
  - `013_admin.sql` : table `admins` (aucun droit pour anon / authenticated, remplie dans l'éditeur SQL par pseudo, requête en fin de fichier), fonctions `is_admin()` et `get_admin_stats()` (SECURITY DEFINER, refusée hors administrateurs), à exécuter dans Supabase (table remplacée par `profiles.is_admin` dans la 016)
  - `014_chatbot_views.sql` : schéma `chatbot` (non exposé par l'API) avec 3 vues en lecture, rattachées à `user_id` : `user_photos` (une ligne par photo gardée), `user_hangar` (une ligne par avion du Hangar, points compris), `aircraft` (catalogue visible) ; rôle `n8n_reader` en lecture seule sur ces vues, créé sans mot de passe (activation à la main, voir fin du fichier), à exécuter dans Supabase
  - `015_museums.sql` : table `museums` (musées d'aviation : nom, ville, département, position, site, photo Commons créditée, `verified`, `visible`), lecture publique des musées relus et visibles, à exécuter dans Supabase puis `supabase/seed/museums.sql`
  - `011_capture_identification.sql` : colonnes `identification_level`, `proposed_name`, `proposed_aircraft_id`, `proposed_aircraft_ids` de `captures` (ce que Gemini avait proposé), `get_leaderboard` : 0 point pour un avion choisi hors des candidats, à exécuter dans Supabase (colonnes reprises dans la table `photos` par la 016)
  - `016_photos.sql` : refonte du 10/12/2026 (voir « Modèle de données ») : table `photos` (une ligne par photo, 5 par avion au plus), vue `hangar` (une ligne par avion, points calculés), `get_leaderboard` refaite sur la vue, table `app_events` et nouvelle `consume_identify_quota`, colonne `profiles.is_admin` et nouvelle `is_admin()`, copie des données des anciennes tables puis vérification (la migration s'arrête si un avion manque), anciennes tables renommées `*_old`, `get_admin_stats()` et vues du chatbot refaites. Une seule transaction (BEGIN … COMMIT) : en cas d'erreur, rien n'est changé. Requête de comptage à lancer avant (en tête du fichier). À exécuter sur la vraie base avec Johan, en même temps que la mise en ligne du code qui lit `photos` (le code d'avant lit `captures`)
- `supabase/retour-arriere/` : scripts pour annuler une migration ; `016_retour_arriere.sql` remet les anciennes tables, fonctions et vues (les photos ajoutées après la 016 sont perdues)
- `supabase/seed/` : données initiales
  - `aircraft.sql` : 330 appareils (200 avions, 130 hélicoptères) générés par `npm run import:catalogue` (à exécuter après la migration 002)
  - `museums.sql` : généré par `npm run import:musees` (à exécuter après 015)
  - `icao_types.sql` : 173 codes OACI reliés au catalogue (à exécuter après 006 et 007, relu par le PO) ; A319 → fiche A320 marqué « famille »
- `scripts/import-musees/run.js` (`npm run import:musees`, ajouter `-- --rafraichir` pour ignorer le cache) : musées de France depuis Wikidata (SPARQL : type « musée d'aviation » ou nom qui parle d'aviation), fusion avec `musees.json` (case `include` relue par l'équipe ; trouvé par son type = inclus, trouvé seulement par son nom = mis de côté), photos Commons, puis `supabase/seed/museums.sql` (musées inclus, `verified = true`) et `apercu.md` (liste à relire)
- `scripts/test-vision/` : test de reconnaissance en batch (mode catalogue)
  - `catalogue.json` : catalogue de référence du test (fallback si Supabase vide)
- `scripts/import-catalogue/` : import Wikidata + Wikimedia Commons + Wikipédia (réutilise `lib/wikidata.js`)
  - `selection.js` : étape 1, liste et classe les candidats (paliers : 200 avions, 130 hélicoptères ; drones, dirigeables et planeurs écartés)
  - `candidats.json` : appareils retenus (`include`), type (`avion` / `helicoptere`) et catégorie, corrigeables à la main (corrections conservées si on relance)
  - `run.js` : étape 2, génère le SQL et `apercu.md` (rapport de remplissage) ; reprend l'identifiant d'un appareil déjà ajouté en base par la route
  - `wikidata-ids.json` : identifiants courts imposés (`a320`, `rafale`…), toujours importés
  - `outils.js` : pauses, nouvelles tentatives, cache disque (`cache/`, non versionné)

## Modèle de données

### Table `aircraft` ✅ créée (`supabase/migrations/001_aircraft.sql` + `002_aircraft_details.sql`)

| Colonne | Type | Notes |
|---|---|---|
| `id` | text PK | identifiant court : `a320`, `rafale`… |
| `name` | text | nom complet affiché |
| `manufacturer` | text | constructeur |
| `category` | enum | `ligne` / `militaire` / `collection` / `autre` |
| `description` | text | texte court en français pour l'utilisateur |
| `recognition_hints` | text | indices visuels pour Gemini (jamais affiché) |
| `first_flight` | date | date du premier vol |
| `max_speed_kmh` | integer | vitesse max en km/h |
| `length_m` | numeric | longueur en mètres |
| `wingspan_m` | numeric | envergure en mètres |
| `units_built` | integer | nombre d'exemplaires construits |
| `rarity` | integer 1–5 | calculé depuis `units_built` |
| `image_url` | text | miniature 1024 px Wikimedia Commons |
| `image_author` | text | auteur de la photo (texte brut) |
| `image_license` | text | ex. `CC BY-SA 4.0` |
| `image_license_url` | text | lien vers la page de la licence |
| `image_source_url` | text | lien vers la fiche Commons (crédit obligatoire) |
| `wikidata_id` | text unique | ex. `Q5830` |
| `enwiki_title` | text unique | titre Wikipédia anglais, renvoyé par Gemini |
| `aliases` | text[] | autres noms en minuscules (libellés et alias Wikidata) |
| `wikipedia_url` | text | article d'où vient `description` (texte CC BY-SA 4.0, lien obligatoire) |
| `sources` | jsonb | sources citées par Wikidata, par colonne : `{ "units_built": ["https://…"] }` |
| `height_m`, `range_km`, `ceiling_m` | numeric / integer | hauteur, autonomie, plafond |
| `service_entry`, `retirement` | date | mise en service, retrait |
| `country_of_origin`, `engines` | text | pays d'origine, motorisation |
| `verified` | boolean | `true` = importé et relu ; `false` = ajouté automatiquement après une identification |
| `visible` | boolean | `true` par défaut — masque sans supprimer |
| `created_at` / `updated_at` | timestamptz | automatiques |

RLS : lecture publique sur `visible = true` ; aucune écriture pour anon / authenticated. Seule la route serveur `/api/identifier` ajoute des avions, avec la clé service_role et `verified = false` (décision d'équipe du 16/11/2026).

### Table `aircraft_icao_types` (migrations 006 et 007, à exécuter dans Supabase)

Correspondance entre le code de type OACI envoyé par adsb.lol (« A320 », « B738 ») et nos avions, pour la carte `/ciel`. Wikidata n'a pas de propriété pour ce code : la liste est écrite à la main (`supabase/seed/icao_types.sql`, relue par le PO).

| Colonne | Type | Notes |
|---|---|---|
| `icao_type` | text PK | 2 à 4 lettres ou chiffres (Doc 8643 de l'OACI) |
| `aircraft_id` | text | avion du catalogue (clé étrangère, sans cascade) ; plusieurs codes par avion possibles |
| `match_kind` | text | `exact` (par défaut) ou `family` : fiche d'un avion de la même famille (A319 → A320), la carte affiche alors « Voir la fiche … (même famille) » |
| `type_name` | text | facultatif, vrai type affiché pour `family` (« Airbus A319 ») |

RLS : lecture publique, aucune écriture pour anon / authenticated.

### Tables `profiles` et `photos`, vue `hangar` (migrations 003 et 016)

Migration 016 (refonte du 10/12/2026, testée sur le projet clone `flight-hunter-test`) : la table `photos` remplace `captures` et `capture_photos`, `app_events` remplace `identify_usage`, la colonne `profiles.is_admin` remplace la table `admins`. La « Collection » (avion ajouté sans photo) est retirée : tout avion du Hangar a été photographié. Les anciennes tables sont gardées, renommées `captures_old`, `capture_photos_old`, `admins_old`, `identify_usage_old` (plus aucun droit), le temps de vérifier la bascule. Retour arrière : `supabase/retour-arriere/016_retour_arriere.sql` (les photos ajoutées après la 016 sont alors perdues).

`profiles` : une ligne par compte, créée par un trigger à l'inscription avec email/mot de passe (le pseudo vient de `options.data.username`) ; pour Google, la personne choisit d'abord son pseudo dans Avion, puis son profil est créé.

| Colonne | Type | Notes |
|---|---|---|
| `id` | uuid PK | = `auth.users.id`, suppression en cascade |
| `username` | text | `^[A-Za-z0-9_-]{3,20}$`, unique sans tenir compte des majuscules ; avec l'avatar, seule information visible des autres |
| `avatar` | smallint | numéro de l'avatar choisi (1 à 10, `public/avatars/`), null = initiale du pseudo ; modifiable par son propriétaire (migration 009) |
| `photo_path` | text | photo de profil `<id>/photo.webp` (bucket privé `profile-photos`) ou null ; AUCUN droit de lecture pour les autres comptes : le propriétaire la lit avec `my_profile_photo_path()` (migration 010) |
| `is_admin` | boolean | administrateur de l'espace `/admin` (migration 016, `false` par défaut) ; aucun droit de lecture ni d'écriture pour anon / authenticated : lu par `is_admin()`, changé dans l'éditeur SQL (requête en fin de migration 016) |
| `created_at` / `updated_at` | timestamptz | automatiques |

`photos` : une ligne par photo d'un avion vu en vrai, 5 au plus par utilisateur et par avion (trigger `photos_limit`, message « Cet avion a déjà 5 photos dans ton Hangar »). Un avion est dans le Hangar tant qu'il lui reste une photo.

| Colonne | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid | rempli par la base (`auth.uid()`), jamais envoyé par l'appli ; `profiles.id`, suppression en cascade |
| `aircraft_id` | text | avion du catalogue (clé étrangère, sans cascade : on masque un avion, on ne le supprime pas) |
| `storage_path` | text unique | `<user_id>/<fichier>.jpg` dans le bucket privé `captures`, toujours dans le dossier de son propriétaire (contrainte `photos_own_folder`) |
| `is_cover` | boolean | photo de couverture ; une seule par utilisateur et par avion (index unique partiel `photos_one_cover_idx`) ; sans couverture, la vue prend la plus ancienne |
| `place` | text | lieu en texte libre, facultatif, 120 caractères max ; jamais de GPS |
| `confidence` | numeric | confiance (0–1) du 1er candidat de Gemini, même si l'utilisateur a corrigé (`percentToRatio`) |
| `identification_level` | text | niveau atteint par Gemini : `categorie` / `famille` / `modele` / `appareil` |
| `proposed_name` | text | 1er candidat, tel que Gemini l'a nommé |
| `proposed_aircraft_id` | text | 1er candidat dans le catalogue (null s'il n'y est pas) ; corrigé = différent de `aircraft_id` |
| `proposed_aircraft_ids` | text[] | candidats rattachés au catalogue (3 au plus) ; `aircraft_id` hors de la liste = 0 point pour cette photo ; null (photos d'avant la 011) = points |
| `created_at` | timestamptz | date de la photo ; la plus ancienne d'un avion est sa date « vu en vrai » (`first_seen_at`, date de la carte) |

- Droits : lecture et suppression de ses propres lignes ; ajout seulement dans son dossier (colonnes nommées) ; modification de `is_cover` et `place` seulement. RLS : chacun ne voit et ne touche que ses photos.
- Changer de couverture : d'abord `is_cover = false` sur l'ancienne, puis `true` sur la nouvelle (`app/avions/[id]/actions.js`). La couverture ne se supprime pas depuis l'appli : il faut d'abord en choisir une autre. « Retirer de mon Hangar » efface toutes les photos de l'avion et leurs fichiers.
- Un avion déjà vu en vrai affiche « Déjà dans ton Hangar » : la nouvelle photo rejoint sa galerie, sans nouveaux points.

Vue `hangar` (`security_invoker = true` : elle applique la RLS de `photos`, chacun ne voit que son Hangar) : une ligne par utilisateur et par avion, calculée à partir de `photos`.

| Colonne | Notes |
|---|---|
| `user_id`, `aircraft_id` | |
| `first_seen_at` | date de la plus ancienne photo |
| `photo_count` | nombre de photos |
| `cover_path` | la couverture, sinon la plus ancienne photo |
| `place` | premier lieu renseigné |
| `earns_points` | true si au moins une photo de l'avion rapporte des points (`proposed_aircraft_ids` null ou contenant l'avion) |
| `points` | barème de la rareté si `earns_points`, sinon 0 |

- Les points ne sont jamais stockés : ils se calculent dans la vue `hangar` avec le barème de `lib/points.js` (`earnsPoints` lit `earns_points`). `get_leaderboard()` additionne la vue. La vue `chatbot.user_hangar` refait le même calcul à partir de `photos` (elle ne peut pas lire `hangar`, qui vérifie les droits de la personne qui demande, ici `n8n_reader`) : barème et règle à garder identiques dans `lib/points.js`, la vue `hangar` et `chatbot.user_hangar`. Un avion choisi par la recherche dans le catalogue (hors des candidats de Gemini) entre au Hangar avec 0 point (décision du 07/12/2026) ; une photo suivante dont les candidats contiennent l'avion le fait passer à ses points. Limite : `proposed_aircraft_ids` est écrit depuis le navigateur, ce n'est pas un anti-triche.
- Les badges se déduisent de la rareté (`aircraft.rarity`) des avions qui rapportent des points : un avion à 0 point ne donne pas de badge. Pas de table `badges`.
- Fonctions SQL : `username_available(candidate)` (pseudo libre ?, appelable sans compte), `get_leaderboard(max_rows)` (pseudo, avatar, nombre d'avions vus, score, calculés sur la vue `hangar` ; utilisateurs connectés seulement), `create_my_profile(new_username)` (crée le profil de l'appelant seulement, s'il n'en a pas), `is_admin()` (lit `profiles.is_admin` de l'appelant) et `get_admin_stats()` (sur `photos` et `app_events`).
- Droits par colonne : un `select('*')` sur `profiles` échoue, il faut nommer les colonnes (`id, username`).
- Storage : bucket privé `captures` (5 Mo, JPEG / PNG / WebP), chaque utilisateur ne lit, n'envoie et ne supprime que dans son dossier `<user_id>/`. Pas de politique UPDATE : une photo n'est jamais remplacée (pas d'upsert). Photos affichées par des adresses signées valables 1 h.

### Table `app_events` (migration 016)

Événements anonymes de l'appli. Pour l'instant, seules les analyses de photos (`identify`) sont écrites, pour la limite d'analyses (`lib/quota.js`) ; `visit`, `signup` et `add_to_hangar` sont prévus pour la mesure d'audience.

| Colonne | Type | Notes |
|---|---|---|
| `id` | bigint PK | numéro automatique | |
| `kind` | text | `identify` / `visit` / `signup` / `add_to_hangar` |
| `key_hash` | text | empreinte HMAC-SHA256 salée (64 caractères hexadécimaux) de l'adresse IP d'un visiteur ou de l'identifiant d'un compte ; jamais en clair ; remise à null après 24 h |
| `created_at` | timestamptz | heure de l'événement ; ligne effacée après 13 mois |

- Fonction `consume_identify_quota(p_key_hash, p_hour_limit, p_day_limit)` (même signature qu'avant la 016) : efface les empreintes de plus de 24 h et les lignes de plus de 13 mois, compte les analyses (`kind = 'identify'`) de la dernière heure et des dernières 24 h, ajoute une ligne si la limite le permet, en une seule opération (verrou par empreinte) ; renvoie `{ allowed }` ou `{ allowed: false, retry_after_s }`.
- RLS activée sans politique, fonction exécutable par service_role seulement : ni anon ni authenticated ne lisent, n'écrivent ou n'appellent.

### Table `events` ✅ créée (`supabase/migrations/005_events.sql`)

Les meetings et salons de l'écran Calendrier. Deux sources (décision d'équipe du 01/12/2026) :

- **`manuel`** : saisi par l'équipe dans le Table Editor de Supabase (dates vérifiées sur le site de l'organisateur) ;
- **`openagenda`** : repéré chaque lundi par `/api/evenements/import` dans le jeu de données public [Événements publics – OpenAgenda](https://public.opendatasoft.com/explore/dataset/evenements-publics-openagenda/) (API Explore v2.1 d'Opendatasoft, sans clé). Mots-clés : meeting aérien, spectacle aérien, show aérien, fête aérienne, airshow ; seuls les titres qui ressemblent à un meeting sont gardés (`lib/openagenda.js`).

| Colonne | Type | Notes |
|---|---|---|
| `id` | text PK | `salon-du-bourget`, ou `openagenda-<uid>` |
| `name`, `place` | text | nom et lieu affichés |
| `season`, `month` | integer | saison (année) et mois, connu même sans dates (filtre de l'écran) |
| `starts_on`, `ends_on` | date | null tant que les dates ne sont pas annoncées ; `ends_on` facultatif |
| `confirmed` | boolean | dates venues de l'organisateur |
| `note`, `url` | text | précision sous le lieu, site officiel (ou page OpenAgenda) |
| `source`, `source_id` | text | `manuel` / `openagenda` et l'uid OpenAgenda ; `unique (source, source_id)` évite les doublons |
| `verified` | boolean | `false` = repéré automatiquement, pas encore relu : **jamais affiché** |
| `visible` | boolean | `false` = masqué sans supprimer (faux positif écarté, événement annulé) |
| `created_at` / `updated_at` | timestamptz | automatiques |

- RLS : lecture publique des lignes `verified AND visible` ; aucune écriture pour anon / authenticated. Seule la route d'import écrit (clé service_role), et seulement des lignes nouvelles : un événement déjà relu ou écarté n'est jamais modifié.
- Relire une proposition : Table Editor → `events`, filtre `verified = false`. Vrai meeting : corriger le nom ou le lieu si besoin, puis `verified = true`. Faux positif : `visible = false` (ne pas supprimer la ligne, sinon l'import la repropose).
- Un événement validé apparaît à l'écran au plus tard une heure après (cache de `getUpcomingEvents`).

## Conventions

- Code, tables et colonnes en anglais ; textes affichés à l'utilisateur en français.
- Composants en PascalCase (`AircraftCard`), fonctions et variables en camelCase.
- Conception mobile d'abord : tester chaque écran en largeur téléphone.
- Page qui lit la session ou les cookies : `await connection()` (`next/server`) au début du composant qui les lit, dans un `<Suspense>` (comme `/hangar` ou `/classement`) ; sinon Next.js affiche l'avertissement « Blocking Route » en développement.
- Aucune nouvelle dépendance sans accord de l'équipe.
- Code simple et lisible, commenté quand ce n'est pas évident : chaque membre doit pouvoir l'expliquer en soutenance.

## Charte graphique (Flight Hunter)

La référence est la charte « Flight Hunter » et le Figma « Appli aviation — Écrans MVP ». Les jetons sont dans `app/globals.css`. Tout nouveau code utilise ces classes, jamais la palette par défaut (`sky-*`, `gray-*`) ni de couleur en dur.

- **Le bleu agit, l'orange récompense.** `bg-brand-blue text-on-brand` pour le bouton principal (une seule action principale par écran) ; `reward` uniquement pour les points, la nouveauté et les badges, jamais pour une action.
- Couleurs :
  - Fonds : `bg-surface` (écran), `bg-surface-raised` (cartes, champs), bordure `border-line`. Pas d'ombre sur les cartes.
  - Texte : `text-ink` (principal), `text-ink-muted` (secondaire), `text-on-brand` (sur bleu ou bleu nuit).
  - Marque : `brand-navy` (fonds forts : score, date, bouton sombre), `brand-blue` (actions, liens, onglet actif), `brand-blue-strong` (appuyé), `brand-blue-soft` (pastilles d'icône), `brand-cyan` (décor seulement).
  - Récompense : `text-reward` (gros chiffres, 24 px et plus), `text-reward-text` (petit texte « +50 pts »), `bg-reward-soft` (encart « Nouveau »).
  - États : `success`, `success-soft`, `danger`, toujours avec un mot ou une icône.
  - Rareté (colonne `rarity` 1 à 5) : 1 `bronze` (10 pts), 2 `argent` (25), 3 `or` (50), 4 `platine` (100), 5 `legendaire` (200), définis dans `lib/points.js`. Étiquette = `<RarityTag rarity={…} />` (`bg-rarity-<niveau>-soft text-rarity-<niveau>`), le texte écrit toujours le niveau et les points (« Or · 50 pts »). Badge ailé = `<RarityBadge rarity={…} width={…} />`, sur la fiche, les vignettes, le Hangar et chaque ligne de `/recherche` (là, sous le nom de l'avion, avec le nom du niveau et ses points à côté : « Or · 50 pts », `RarityLine`).
- Styles de texte (une classe qui règle police, taille, interligne et graisse) : `typo-display-xl` (nom de l'avion), `typo-display-reward` (« +50 »), `typo-title-lg` (titre d'écran), `typo-title-md` (titre de bloc), `typo-stat` (valeur technique), `typo-body-lg`, `typo-body`, `typo-body-sm`, `typo-label` (boutons), `typo-item-title` (nom dans une liste), `typo-data` (étiquettes, compteurs), `typo-credit` (crédit photo).
- Polices (chargées par `next/font` dans `app/layout.js`) : `font-display` Barlow Condensed, `font-sans` DM Sans (par défaut), `font-mono` JetBrains Mono.
- Espacements : grille de 4 px de Tailwind. Marges d'écran `px-6`, intérieur des cartes `p-4`, écart entre cartes `gap-3`.
- Rayons : `rounded-sm` 12 px (vignettes, encarts), `rounded-md` 14 px (boutons, champs), `rounded-lg` 20 px (cartes), `rounded-full` (étiquettes, filtres, bouton Scanner).
- Ombres : seulement `shadow-scan` (bouton Scanner de la navigation), `shadow-tab` (onglet actif) et le halo des boutons brillants (`btn-3d`, `btn-3d-danger`, `btn-gloss-light`, `gloss`).
- Fond ciel : `<SkyBackground />` sur les écrans principaux (pas sur les fiches avion ni l'écran d'analyse).
- Icônes : Lucide (SVG copiés depuis lucide.dev, sans ajouter le paquet `lucide-react` sans accord de l'équipe), trait de 2 px. Cibles tactiles de 44 px minimum. Pas d'emoji dans l'interface.

## Données personnelles

- Position de l'utilisateur (`/ciel` et croisement de `/photo`) : jamais enregistrée (voir les règles plus bas). « Près de moi » de l'onglet Musées : la position reste dans le navigateur (distances calculées sur place), jamais envoyée ; une ville tapée part à `/api/lieux` (texte seul) puis au géocodeur de l'IGN.
- `app_events` : empreinte HMAC-SHA256 salée (secret `RATE_LIMIT_SALT`) de l'adresse IP d'un visiteur ou de l'identifiant d'un compte, avec l'heure de l'analyse ; empreinte effacée après 24 h, ligne (heure seule, anonyme) après 13 mois. Aucune adresse IP en clair, ni en base ni dans les journaux. Durées écrites dans `/confidentialite`.
- Photo de profil (facultative, migration 010) : un seul fichier par utilisateur (`profile-photos/<user_id>/photo.webp`, carré de 512 px), bucket privé où chacun ne lit, n'envoie, ne remplace et ne supprime que son propre fichier ; affichée par adresse signée (1 h) à son propriétaire SEULEMENT. Le classement et tout ce que voient les autres n'utilisent jamais la photo, seulement l'avatar ou l'initiale. « Supprimer ma photo » et « Supprimer mon compte » effacent le fichier.
- Avatar (migration 009) : numéro d'un dessin de l'appli, visible des autres comptes avec le pseudo ; ce n'est pas une photo de la personne.
- Photo d'un visiteur qui crée son compte : gardée seulement dans son navigateur (localStorage), 24 h au plus, effacée dès qu'elle est relue ; elle ne part sur nos serveurs qu'au moment de l'ajout au Hangar.

## Règles importantes

- Aucune clé dans le code. Les secrets sont dans `.env.local`, jamais commité :
  - `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publiques)
  - `SUPABASE_SERVICE_ROLE_KEY` (serveur uniquement : ajout automatique d'avions au catalogue, import du Calendrier, suppression de compte et limite d'analyses, à déclarer aussi sur Vercel)
  - `RATE_LIMIT_SALT` (serveur uniquement, à déclarer aussi sur Vercel) : secret de l'empreinte de la limite d'analyses (`lib/quota.js`), longue chaîne aléatoire ; la changer remet les compteurs à zéro
  - `VISION_API_KEY` (serveur uniquement)
  - `CRON_SECRET` (serveur uniquement : protège `/api/evenements/import`, à déclarer aussi sur Vercel, qui l'envoie à la tâche automatique). Lancer l'import à la main : `curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/evenements/import`
  - `N8N_CHATBOT_URL` et `N8N_CHATBOT_SECRET` (serveur uniquement, à déclarer aussi sur Vercel) : adresse de production du Webhook n8n du Copilote (`…/webhook/flight-hunter-chat`, jamais l'adresse de test `/webhook-test/`) et secret partagé, vérifié par le nœud Webhook (Header Auth) ; sans elles, `/api/chatbot` répond 503
  - `ADSB_LOL_API_KEY` (serveur uniquement, facultative) : clé adsb.lol envoyée dans l'en-tête `x-api-key` ; sans clé, 500 requêtes par jour et par adresse IP (partagées avec d'autres sites sur Vercel), remises à zéro à 00:00 UTC. Clé refusée (401) : la carte repasse aussitôt sans clé et ne l'envoie plus pendant 1 h (avertissement dans la console serveur)
- L'IA de vision n'est appelée que depuis `app/api/`, jamais depuis le navigateur.
- Supabase Auth → Redirect URLs : uniquement des adresses exactes (`http://localhost:3000/auth/confirm`, `https://www.flighthunter.net/auth/confirm`, `https://<app>.vercel.app/auth/confirm`). Jamais de joker du type `https://*-<équipe>.vercel.app/**` : n'importe qui peut créer un projet Vercel dont l'adresse se termine ainsi et recevoir les liens de connexion.
- Chaque photo est réduite avant envoi : 1600 px de côté pour la photo envoyée à Gemini, 1024 px (JPEG) pour les photos gardées dans le Hangar.
- Reconnaissance (décisions d'équipe du 13/11/2026 et du 07/12/2026) : identification libre, sans catalogue ni Supabase. Gemini reçoit la photo seule et renvoie UNIQUEMENT un JSON `{ niveau, categorie, candidats: [{ nom, confiance }], indices, immatriculation }` : niveau `categorie` / `famille` / `modele` / `appareil`, 1 à 3 candidats triés (confiance de 0 à 100, nom de la page Wikipédia anglaise, « Boeing 747 »), 2 à 3 indices visibles, immatriculation lisible ou null (affichée, jamais enregistrée). `parseIdentification` vérifie la réponse ; illisible → « non reconnu », pas d'erreur. La route rattache chaque candidat à la table `aircraft` (colonne `aliases`, `lib/catalogue.js`) ; le premier, s'il n'y est pas et si le niveau dépasse la catégorie, est cherché sur Wikidata (`lib/wikidata.js`) et ajouté au catalogue avec `verified = false` si sa confiance est d'au moins 70 et si l'utilisateur a un compte (un visiteur voit la fiche lue sur Wikidata, sans rien ajouter, avec « Tu veux garder cette photo dans ton Hangar ? Crée ton compte ou connecte-toi » ; à l'ajout au Hangar, une fiche Wikidata « Q… » est d'abord ajoutée au catalogue par la Server Action `addWikidataAircraft` de `app/photo/actions.js`, qui vérifie la session et relit elle-même la fiche sur Wikidata, puis l'avion entre au Hangar avec ses points s'il était un candidat de Gemini). Confiance < 70 ou niveau `categorie` : « Je ne suis pas sûr » et les candidats au lieu d'une réponse.
- L'avion reconnu est désigné par son identifiant du catalogue (`b747`), sinon par son numéro Wikidata (`Q179`, si l'ajout au catalogue n'a pas eu lieu), sinon par le nom donné par Gemini. La fiche renvoyée a les mêmes champs que la table `aircraft`, et sa rareté suit la même règle (`units_built`). Nombre d'exemplaires inconnu → rareté 3 (Or), décision d'équipe du 16/11/2026.
- Wikidata bloque les appels trop nombreux : une seule fiche cherchée par photo (celle de l'avion reconnu), jamais de recherches en rafale.
- Row Level Security activée sur toutes les tables Supabase : un utilisateur ne lit et n'écrit que ses propres photos (table `photos`, vue `hangar`). La table `aircraft` est en lecture publique (anon + authenticated).
- La clé service_role n'est pas utilisée pour les données des utilisateurs : profils et photos passent toujours par la session de l'utilisateur et la RLS. Exceptions : « Supprimer mon compte » supprime la ligne `auth.users` de l'appelant (id lu dans sa session), ce que Supabase ne permet qu'avec cette clé ; la limite d'analyses (`lib/quota.js`) appelle `consume_identify_quota` avec cette clé (compteur anonyme, pas une donnée d'utilisateur). Chaque Server Action et route vérifie elle-même la session (`lib/auth.js`), sans compter sur `proxy.js`.
- Analyse d'une photo sans compte autorisée, avec une limite (quota Gemini) : `/api/identifier` renvoie 429 (`quota-visiteur` ou `quota-compte`) quand elle est atteinte, et 503 (`quota-indisponible`) à un visiteur si le compteur Supabase ne répond pas.
- Position de l'utilisateur (écran `/ciel`) : demandée seulement à l'ouverture de l'écran, jamais enregistrée en base ni écrite dans les journaux, envoyée uniquement à `/api/ciel`, qui l'arrondit à environ 5 km avant de l'envoyer à adsb.lol. Le navigateur ne contacte jamais adsb.lol.
- Position pour le croisement de `/photo` : demandée au moment de l'envoi d'une photo prise à l'instant, une seule fois (jamais en continu), arrondie à 0,01° (~1 km) dans le navigateur puis de nouveau par `/api/identifier` ; jamais enregistrée (ni photo, ni base, ni journaux), absente de la réponse ; `lib/adsb.js` l'arrondit encore à ~5 km avant adsb.lol. `photos.confidence` et `proposed_name` gardent les valeurs d'origine de Gemini, sans la hausse du ciel.
- Carte : crédits « © OpenStreetMap » et « Vols : adsb.lol (ODbL) » toujours visibles. Données de vol : uniquement adsb.lol.
- Partage d'une carte : texte seul, sans lien (la carte est privée).
- Musées : liste venue de Wikidata (`npm run import:musees`), relue par l'équipe (`musees.json`, puis `visible = false` dans le Table Editor pour masquer un musée fermé) ; photos uniquement Wikimedia Commons avec auteur et licence ; jamais de scraping de sites de musées ou de guides.
- Calendrier : jamais de scraping de sites de meetings (Milavia, thisisflight…) ; les sources automatiques passent par une API ouverte (OpenAgenda) et chaque événement est relu avant d'être affiché.
- Photos des fiches : uniquement Wikimedia Commons, avec auteur et licence affichés sous chaque image. Jamais de photos Planespotters, JetPhotos ou Airliners.net.
- `loadCatalogue()` dans `lib/identification.js` (utilisé seulement par `npm run test:vision`) lit d'abord Supabase (`id, name, manufacturer, recognition_hints`) ; si indisponible, bascule sur `scripts/test-vision/catalogue.json` avec un `console.warn`.

## Chatbot (n8n)

Décision du 10/12/2026 : un chatbot branché avec n8n lit les données d'un utilisateur pour l'informer sur ses photos et ses avions. Il ne lit que les vues du schéma `chatbot` (migration 014, refaites sur `photos` et `hangar` par la 016, colonne `status` retirée), avec le rôle `n8n_reader` (lecture seule, mot de passe gardé hors du dépôt et saisi seulement dans n8n), jamais avec la clé service_role. Chaque requête du chatbot filtre par `user_id`, qui doit venir du serveur de l'appli (session vérifiée), jamais du navigateur ni de ce que tape l'utilisateur. Les photos sont dans le bucket privé `captures` : le chatbot n'a que leur chemin (`photo_path`), pas d'accès au Storage.

Branchement (11/12/2026) : le Copilote apparaît pour un compte connecté à deux endroits (décision d'équipe du 12/12/2026) : sur l'écran du résultat de `/photo`, sous la fiche, seulement pour un avion reconnu par l'analyse (pas pour « Je ne suis pas sûr » ni pour un avion choisi à la main), avant même l'ajout au Hangar ; et sur la fiche ouverte depuis le Hangar (`?depuis=hangar`), plus sur une fiche ouverte depuis la recherche (`components/CopiloteChat.js` : bouton « Demande au Copilote », panneau qui monte du bas, bulles, les `**` du texte retirés à l'affichage ; avatar Capitaine Hunter, `components/CaptainHunter.js`, validé le 11/12/2026 : casque bleu nuit, yeux dans la visière, micro, veste bleue ; petite tête fixe dans le bouton et à côté de chaque réponse, grand en haut du panneau : il écoute, réfléchit pendant que la réponse arrive, puis parle 3 s ; états et mouvements en CSS, classes `captain-*` de `app/globals.css`, coupés si moins d'animations ; couleurs : jetons de la charte seulement). Le navigateur appelle `/api/chatbot`, jamais n8n. Workflow n8n : Webhook (POST, Header Auth) → AI Agent (Claude, Anthropic) avec la mémoire courte « Simple Memory » (clé de session = `userId`), l'outil Postgres « Mon Hangar » (`chatbot.user_hangar` filtrée par `$1` = `userId`) et l'outil Wikipédia. Pas encore de limite de questions : chaque réponse coûte des crédits à l'IA. Données envoyées à n8n et Anthropic écrites dans `/confidentialite`.

## Façon de travailler

- Une tâche = une branche (`feat/fiche-avion`, `fix/upload-photo`) = une pull request relue par un autre membre.
- Faire de petits changements ciblés et expliquer ce qui est modifié.
- Ne pas toucher aux fichiers hors du périmètre de la tâche sans le signaler.
- Pas de refonte globale ni de changement de stack sans décision d'équipe.
- Messages de commit en français, au présent : « ajoute l'écran fiche avion ».

## Appli Android

APK généré avec [PWABuilder](https://www.pwabuilder.com) à partir de https://www.flighthunter.net (Trusted Web Activity : le site s'affiche en plein écran dans une vraie appli Android, via Chrome). Pas de Play Store pour l'instant (décision du 01/12/2026) : l'APK s'installe directement sur les téléphones.

- Toute mise à jour du site arrive dans l'appli sans réinstaller l'APK. Regénérer l'APK seulement si le nom, l'icône, les couleurs ou l'adresse changent.
- La clé de signature (`signing.keystore`) et ses mots de passe, fournis par PWABuilder, ne vont **jamais** dans le dépôt : ils sont gardés hors de GitHub par l'équipe. Sans eux, impossible de publier une mise à jour de l'APK sous le même nom.
- `public/.well-known/assetlinks.json` contient l'empreinte SHA-256 de cette clé : sans lui, l'appli affiche une barre d'adresse en haut.

## Améliorations futures (après la soutenance)

- Anti-triche : pour le MVP, toute photo (appareil photo ou galerie) compte comme « vu en vrai ». Plus tard : vérifier la date de prise de vue (EXIF) ou n'accepter que l'appareil photo.
- Anti-triche, points (décision du 07/12/2026) : `proposed_aircraft_ids` est écrit depuis le navigateur ; une écriture directe dans l'API Supabase peut l'omettre (NULL → points) ou y mettre l'avion de son choix. Deux chantiers :
  - migration 017 (la 015 est prise par les musées, la 016 par la refonte `photos`) : trigger qui force `proposed_aircraft_ids = '{}'` à l'INSERT d'une ligne de `photos` quand la liste est absente (les photos d'avant la 011, copiées par la 016, gardent leurs points) ;
  - écriture des photos côté serveur : `/api/identifier` signe son résultat (candidats rattachés au catalogue), une Server Action vérifie la signature et écrit `proposed_*` elle-même, au lieu du navigateur (`lib/enregistrer-capture.js`).

## Hors périmètre du MVP

Ne pas développer : recherche par immatriculation, messagerie, marketplace, pages constructeurs ou organisateurs, fil d'actualité, suivi d'actualité par avion.
