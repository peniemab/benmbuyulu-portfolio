# Cahier des charges — Portfolio Ben Mbuyulu

Document vivant. À mettre à jour après chaque décision produit / technique.

Dernière mise à jour : 2026-12-02

---

## 1. Produit

- Site web public (`/`) : le portfolio, pour tout le monde.
- **Atelier** (`/atelier`) : l’espace privé de Ben (PWA installable), bilingue FR / EN, pensé pour un non-dev.
- Une seule page publique : une **exposition 3D** qu’on visite en descendant (Œuvres → In situ → Publications), puis Bio → Contact en lecture simple.
- **Site privé de Ben**, mono-artiste, avec son propre domaine. Le SaaS de portfolios pour artistes (**Mon Atelier**, monatelier.com) est un **projet séparé** (`F:\dev_pro\mon_atelier`), parti de ce code, avec sa propre base et son propre déploiement.

## 2. Décisions actives

| Décision | Choix | Date |
|---|---|---|
| Langue par défaut | **Anglais (EN)** | 2026-08-22 |
| Langues supportées | EN / FR (cookie `locale`) | 2026-08-22 |
| Sélecteur de langue mobile | À côté du burger (hors menu) | 2026-08-22 |
| Images œuvres | Fichiers dans `public/` + métadonnées Neon | 2026-08-21 |
| Contact public | Bouton mailto + partage (pas de titre section) | 2026-08-22 |
| In situ / Publications | Ben via `/atelier` | 2026-08-24 |
| `/atelier` | **Atelier de Ben** (privé), pas une copie publique du site | 2026-08-24 |
| Install sur le site `/` | **Non** : pas de manifest sur le site web | 2026-08-24 |
| Auth atelier | Compte e-mail + mot de passe, reset par e-mail | 2026-08-30 |
| Inscription atelier | **Pas d’inscription publique** : 1er compte avec le code `ATELIER_SETUP_CODE`, puis uniquement sur **invitation** (modèle Odoo) | 2026-10-12 |
| Langue atelier | **FR / EN**, même cookie que le site (EN par défaut) | 2026-08-24 |
| Photos uploadées | Local `public/uploads` ; Vercel Blob si `BLOB_READ_WRITE_TOKEN` | 2026-08-24 |
| Expositions | Abandonné ; remplacé par **In situ** | 2026-08-21 |
| App installée (PWA) | Le service worker ne met **jamais** les pages en cache (seulement icônes + manifest) : sinon, après chaque mise en ligne, l’app gardait l’ancienne version et les enregistrements échouaient | 2026-10-23 |
| Photos envoyées | Toutes réduites dans le navigateur (2400 px, JPEG) avant l’envoi : limite Vercel de 4,5 Mo par requête | 2026-10-23 |
| Newsletter | Champ du menu branché : adresses en base (`NewsletterSubscriber`), piège anti-spam, liste / copie / export CSV dans `/atelier/newsletter`. Envoi des lettres : plus tard | 2026-10-16 |
| Aperçu de lien | Carte générée : portrait de la bio (accueil), photo de l’œuvre (« Découvrir »), en JPEG | 2026-10-16 |
| Fiche œuvre | Page `/oeuvres/[slug]` (lien « Découvrir » sous chaque œuvre) | 2026-10-12 |
| Fiche œuvre (style expo) | Au clic dans la salle 3D, la caméra s’avance vers l’œuvre puis la fiche s’ouvre. La fiche : l’œuvre seule sur son mur sous un spot, cartel (technique, année, titre, dimensions), texte « À propos de l’œuvre », autres vues une par une, œuvres précédente / suivante, « Retour à l’exposition » qui ramène devant cette œuvre dans la salle 3D | 2026-12-02 |
| Tapis 3D | Tapis **bordeaux** au centre du sol, de l’entrée jusqu’à l’œuvre du fond (presque noir dans la salle In situ) | 2026-12-02 |
| Technique d’une œuvre | Champ « Technique » (FR + EN) dans l’atelier, ex. « Huile sur toile ». Affiché dans le cartel 3D et sur la fiche. Le français reste dans la colonne `medium` ; les anciennes valeurs automatiques « Peinture » / « Sculpture » sont ignorées (pas de modification des données). Colonne `mediumEn` ajoutée par migration additive | 2026-12-02 |
| Ordre des œuvres | Mode « Changer l’ordre » : glisser-déposer (`@dnd-kit`, appui long sur téléphone) + flèches, puis « Enregistrer l’ordre » | 2026-10-12 |
| Photos supplémentaires | Envoyées une par une, réduites dans le navigateur (limite Vercel 4,5 Mo) | 2026-10-12 |
| Accueil | **Salle d’exposition 3D** (Three.js via React Three Fiber + Drei, maath) à la place du hero + grille d’œuvres. Choisie après 3 exemples (slider, galerie horizontale, salle 3D) | 2026-12-02 |
| Parcours 3D (aller) | En descendant : dans chaque salle, le mur de gauche de l’avant vers le fond, on traverse, puis le mur de droite du fond vers l’avant. À chaque œuvre la caméra se place **face à elle** et l’œuvre remplit l’écran (bords assombris + cartel n° / titre / technique / « Découvrir »). Pendant l’arrêt la caméra **avance doucement** : le scroll fait toujours bouger quelque chose | 2026-12-02 |
| Cadrage 3D des tableaux en largeur | Sur ordinateur, la caméra recule et décale l’œuvre vers la gauche pour que le cartel **ne recouvre jamais le tableau** (réglage automatique selon le format de l’œuvre et la taille de l’écran). Téléphone inchangé | 2026-12-27 |
| Parcours 3D (retour) | En remontant depuis la bio, **vrai chemin de retour** : on sort de la bio, on se retourne, et salle par salle depuis le fond : mur de droite du fond vers l’avant, on traverse, mur de gauche de l’avant vers le fond, puis vers l’entrée. Le chemin est choisi selon le côté d’où on arrive (haut = aller, bio = retour) ; un lien du menu ramène toujours sur l’aller | 2026-12-02 |
| Entrée dans la bio | Fin de visite : on s’avance vers le mur du fond (grande photo « Accueil »), la salle se fond dans la page de la bio | 2026-12-02 |
| Barre du haut (téléphone) | Sur l’accueil la salle 3D passe sous la barre ; dès qu’on scrolle, la barre devient **transparente** au-dessus de l’expo, puis redevient blanche à la bio | 2026-12-02 |
| Salles 3D | Salle 1 Œuvres, puis In situ et Publications si elles ont des photos. Le menu mène à chaque salle. La grande photo « Accueil » est accrochée au fond de l’expo | 2026-12-02 |
| Entrée d’une salle | Arrêt devant la porte : nom de la salle peint sur le linteau (« Salle 2 · In situ ») et petit texte de salle comme dans un musée (FR/EN) | 2026-12-02 |
| Salle In situ | Salle **sombre** (murs anthracite, la lumière baisse en entrant) ; photos in situ et presse présentées en **caissons lumineux** (sans cadre ni passe-partout), chacune éclairée par **le même spot au plafond** que l’œuvre du fond. Dans cette salle la barre du haut passe en texte clair | 2026-12-02 |
| Œuvre du fond | La photo « Accueil » (Esclaves du sexe) est accrochée en grand et éclairée au fond ; le brouillard est allongé pour qu’on la voie dès l’entrée ; un **spot au plafond** avec son faisceau l’éclaire | 2026-12-02 |
| Barre de gauche (ordinateur) | Reste **blanche** au-dessus de l’expo 3D (cartel fixe, menu lisible) | 2026-12-02 |
| Photos 3D | Versions allégées (`/_next/image`, 1080 px ordinateur, 640 px téléphone), chacune apparaît dès qu’elle arrive | 2026-12-02 |

## 3. Stack

- Next.js 16 (App Router) + React 19 + Tailwind v4
- Prisma 7 + Neon (PostgreSQL)
- Déploiement Vercel
- i18n UI : dictionnaires `src/i18n/dictionaries/{en,fr}.ts`
- Contenu éditable (bio, hero, contact) : Neon `SiteContent`

## 4. Sections (état)

| Section | État public | Qui gère le contenu |
|---|---|---|
| Expo 3D | OK (photo du fond de salle = photo « Accueil ») | Ben via `/atelier/accueil` |
| Œuvres | Salle 1 de l’expo 3D | Ben via `/atelier/oeuvres` |
| Bio | OK | Ben via `/atelier/bio` (FR + EN optionnel) |
| In situ | Salle de l’expo si fiches avec photo | Ben via `/atelier/in-situ` |
| Publications | Salle de l’expo si fiches avec photo (lien « Lire ») | Ben via `/atelier/publications` |
| Contact | Bouton + share | Ben via `/atelier/contact` |

## 5. Atelier (`/atelier`)

- Page privée, **non indexée**, non liée dans le menu public.
- Langue de l’interface : **FR / EN**, même cookie `locale` que le site public (EN par défaut).
- Accueil : cartes visuelles des sections du site.
- Chaque section : changer la photo, changer le texte, montrer / cacher.
- Pas de jargon.
- Compte : `/atelier/inscription` (premier compte avec le code d’installation, ou lien d’invitation), `/atelier/connexion`, reset via `/atelier/mot-de-passe-oublie`.
- Newsletter : `/atelier/newsletter` liste les inscrits (date), copie toutes les adresses (à coller en « Cci »), export CSV, retrait d’une adresse.
- Accès : `/atelier/acces` liste les comptes, envoie des invitations (7 jours, e-mail ou lien à copier) et permet de les annuler.

## 6. Roadmap

1. Atelier `/atelier` (hero, œuvres, bio, in situ, publications, contact) — fait  
2. Production : Vercel Blob pour les photos uploadées  
3. Fiche œuvre « Découvrir » : `/oeuvres/[slug]`, plusieurs photos, dimensions, description FR / EN — fait  
4. Réordonner les œuvres par glisser-déposer (+ flèches) dans `/atelier/oeuvres` — fait  
5. Accueil en salle d’exposition 3D — fait  
6. Page « Découvrir » dans le même style immersif — fait  
7. Tester l’expo 3D sur de vrais téléphones (dont un peu puissant) après mise en ligne  

## 7. Contacts officiels (valeurs initiales, éditables dans l’atelier)

- Email : `mbuyuluben@gmail.com`
- Instagram : https://www.instagram.com/benmbuyulu/
- Facebook : https://www.facebook.com/profile.php?id=61589274320031

## 8. Notes

- Les **titres d’œuvres**, fiches in situ et publications ont une version **FR** et **EN** ; le site affiche celle qui correspond à la langue active (repli sur l’autre langue si une traduction manque).
- Les labels UI (filtres, boutons, etc.) suivent la langue active du visiteur.
- Les **dimensions** ne sont **pas affichées sous la grille** : uniquement dans la fiche « Découvrir », avec les autres photos (`ArtworkPhoto`) et la description (FR + EN, repli sur l’autre langue).
- Ce fichier se met à jour quand une décision change.
