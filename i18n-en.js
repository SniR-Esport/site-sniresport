/* Traduction française → anglaise du site public (chargée uniquement quand la langue est EN).
   Principe : un traducteur de texte qui parcourt la page (et les contenus ajoutés ensuite) et remplace les textes français connus.
   Les contenus saisis par l'équipe (noms d'équipes, de joueurs, de cartes, règlements, histoire…) ne sont pas traduits. */
(function(){
"use strict";
var N=function(s){return String(s).replace(/[’‘]/g,"'")};

/* ---- textes entiers ---- */
var EX0={
"Accueil":"Home","Boutique":"Shop","Le merch officiel de SniR Esport.":"Official SniR Esport merch.","La boutique ouvre bientôt.":"The shop opens soon.","Acheter ↗":"Buy ↗","Épuisé":"Sold out","EN DIRECT":"LIVE","REPLAY":"REPLAY","Mode sombre":"Dark mode","Nos souvenirs":"Our memories","Toutes":"All","Voir toutes les photos":"See all photos","Toutes les photos":"All photos","Prochains matchs":"Upcoming matches","Planning":"Schedule","Aucun match à venir pour le moment.":"No upcoming matches yet.","Aucun match ce mois-ci.":"No matches this month.","Aucun match prévu pour le reste du mois.":"No more matches scheduled this month.","Aujourd’hui":"Today","Annulé":"Cancelled","Journée":"All day","Les prochains matchs et nos derniers résultats.":"Upcoming matches and our latest results.","Cette semaine":"This week","Aucun match cette semaine.":"No matches this week.","Rien de prévu":"Nothing planned","Semaine précédente":"Previous week","Semaine suivante":"Next week","Autres photos":"Other photos","Vidéos":"Videos","Voir la vidéo":"Watch the video","Quelques moments qui font notre histoire.":"A few moments that shape our story.","Avec le drapeau SniR":"With the SniR flag","Pleine concentration":"Fully focused","L'émotion du match":"The thrill of the match","Le trophée en main":"Trophy in hand","TEAM D'AMIS":"A TEAM OF FRIENDS","DEPUIS 2020":"SINCE 2020","Lire la suite":"Read more","Effectif":"Roster","Palmarès":"Achievements","SniRDecks":"SniRDecks","SNIR TOURNAMENT":"SNIR TOURNAMENT","Profil":"Profile","Compte":"Account","Paramètres du compte":"Account settings",
"Association esport. Retrouve nos équipes et nos résultats.":"Esports association. Check out our teams and our results.",
"Découvrir l'effectif":"Discover the roster","Voir l'effectif":"See the roster","Voir le staff":"See the staff","Notre histoire":"Our story","Notre actualité":"Our news","Connecte-toi pour ouvrir des decks. Redirection vers ton compte…":"Log in to open decks. Redirecting to your account…","Calendrier":"Calendar","Aucune actualité pour le moment.":"No news yet.","Aucun évènement à afficher":"No events to display",
"Voir la suite de l'histoire":"Read more of our story","Réduire l'histoire":"Collapse the story",
"Résultats":"Results","Résultat":"Result","Résultats plus anciens":"Older results","Résultats plus récents":"Newer results","Voir le classement complet":"See the full standings",
"Le palmarès sera bientôt publié.":"The achievements will be published soon.","Les derniers matchs de l'association.":"The association's latest matches.",
"Les pôles de l'association et leurs joueurs.":"The association's divisions and their players.","Voir le bracket":"View bracket","Date":"Date","Place":"Place","Type":"Type","Tournoi":"Tournament","Joueurs":"Players","2e":"2nd","3e":"3rd","Gain":"Prize","Mensuel":"Monthly","Hebdomadaire":"Weekly","Ligue":"League","Coupe":"Cup","1er":"1st","Podiums":"Podiums","Podium":"Podium","Tournois remportés":"Tournaments won","Tournoi remporté":"Tournament won","De cash-prize remportés":"in prize money won","Les titres et performances de l'association.":"The association's titles and performances.",
"Les tournois organisés par SniR Esport.":"The tournaments organised by SniR Esport.","Les responsables de l'association.":"The association's leaders.",
"Ouvre des decks, découvre les cartes SniR Esport et complète ta collection.":"Open decks, discover the SniR Esport cards and complete your collection.",
"Chaque deck contient 5 cartes.":"Each deck contains 5 cards.",
"Ouvrir":"Open","Collection":"Collection","Chargement…":"Loading…","Fermer":"Close","Fiche joueur":"Player card","← Retour à l'effectif":"← Back to the roster","← Retour":"← Back",
"← Retour au profil":"← Back to profile","← Retour au tournoi":"← Back to the tournament","← Retour à l'effectif ":"← Back to the roster","← Tous les tournois":"← All tournaments","← Groupes":"← Groups",
"Accède à la gestion interne de l'association.":"Access the association's internal management.","Ouvrir l'espace membres":"Open the members area","Espace membres":"Members area",
"Effectif bientôt présenté":"Roster coming soon","Effectif bientôt présenté.":"Roster coming soon.","Réseaux bientôt disponibles":"Socials coming soon","Cartes bientôt disponibles.":"Cards coming soon.","Les cartes arrivent bientôt.":"Cards are coming soon.",
"Pas encore d'informations.":"No information yet.","Pas encore de détail des manches.":"No game details yet.","Pas encore de matchs.":"No matches yet.",
"Les autres informations ne sont pas disponibles pour le moment.":"The other information isn't available at the moment.",
"Aucun match pour le moment.":"No matches at the moment.","Aucun résultat pour le moment.":"No results at the moment.","Aucun tournoi en cours pour le moment.":"No tournament in progress at the moment.",
"Aucun tournoi terminé.":"No finished tournaments.","Aucun tournoi à venir pour le moment.":"No upcoming tournaments at the moment.","Aucune récompense renseignée.":"No prizes listed.",
"Le règlement de ce tournoi n’a pas encore été publié.":"The rules of this tournament haven't been published yet.","Le bracket des playoffs n’a pas encore été tiré.":"The playoffs bracket hasn't been drawn yet.",
"Il sera affiché dès que toutes les équipes seront placées, à la fin de la phase précédente.":"It will be displayed once all the teams are placed, at the end of the previous phase.",
"La couleur du numéro indique où l’équipe se qualifie selon sa place au classement du groupe.":"The number's colour shows where the team qualifies depending on its place in the group standings.",
"Estimation basée uniquement sur le seeding des équipes : ce n’est pas un résultat.":"Estimate based only on the teams' seeding: it is not a result.",
"Vue d'ensemble":"Overview","Bracket":"Bracket","Matchs":"Matches","Match":"Match","Participants":"Participants","Règles":"Rules","Règlement":"Rules","Récompenses":"Prizes",
"En cours":"In progress","Inscriptions ouvertes":"Registration open","Terminés":"Finished","Terminé":"Finished","Terminée":"Finished","Passé":"Past","À venir":"Upcoming","À déterminer":"To be determined",
"Date du tournoi":"Tournament date","Dates":"Dates","Format":"Format","Statut":"Status","Classement":"Standings","Classement final":"Final standings","Qualification":"Qualification","Qualification à la phase suivante":"Qualification to the next phase","Phase suivante":"Next phase",
"Éliminé":"Eliminated","Vainqueur":"Winner","Perdant":"Loser","Vainqueur Losers":"Losers winner","Vainqueur Winners":"Winners winner","Champion":"Champion",
"Groupes":"Groups","Playoffs":"Playoffs","Championnat":"League","Double élimination":"Double elimination","Simple élimination":"Single elimination","Système suisse":"Swiss system","Groupes « round-robin »":"“Round-robin” groups","Round-robin (tous contre tous)":"Round-robin (everyone plays everyone)",
"Finale":"Final","Grande finale":"Grand final","Demi-finales":"Semi-finals","Quarts de finale":"Quarter-finals","Losers bracket":"Losers bracket",
"Manches":"Games","Manches gagnées":"Games won","Manches perdues":"Games lost","Diff manches":"Game diff.","ÉGALITÉ":"TIE","DÉFAITE":"DEFEAT","⭐ MVP":"⭐ MVP","💡 ANECDOTE":"💡 TRIVIA","Statut ":"Status",
"Adversaire":"Opponent","Exempt":"Bye","Exempt ":"Bye","Titulaire":"Starter","Equipe":"Team","Équipe":"Team","Joueur":"Player","Membre":"Member","Autres":"Others","Tous":"All","Staff":"Staff","Casters":"Casters","Caster":"Caster",
"Président & Fondateur":"President & Founder","Vice Président":"Vice President","Rosters":"Rosters","Afficher les rosters":"Show the rosters","Roster":"Roster",
"Tracker":"Tracker","Tracker RL ↗":"Tracker RL ↗","Nationalité":"Nationality","Prénom":"First name","Téléphone":"Phone",
"Seeding":"Seeding","Informations":"Information","Informations de l’équipe":"Team information","Nom de l’équipe":"Team name","Nom du joueur":"Player name","Logo de l’équipe (facultatif)":"Team logo (optional)",
"TAG (2 à 4 caractères, facultatif)":"TAG (2 to 4 characters, optional)","PNG 500 × 500 px, carré et sans fond (transparent).":"PNG 500 × 500 px, square with a transparent background.",
"Réduire":"Collapse","Zoomer":"Zoom in","Dézoomer":"Zoom out","Taille normale":"Normal size","Remettre en pile":"Put back in a pile",
/* inscription */
"Inscription":"Registration","Inscriptions":"Registration","Inscriptions fermées":"Registration closed","S’inscrire":"Sign up","Procéder à l’inscription":"Proceed to registration","Envoyer ma demande":"Send my request",
"Modifier mon inscription":"Edit my registration","Annuler l’inscription":"Cancel registration","Se désinscrire":"Unregister","Oui, me désinscrire":"Yes, unregister me","Annuler":"Cancel",
"Voir mon inscription":"See my registration","Voir ma demande":"See my request","Refaire une demande":"Make a new request","Reprendre mon inscription":"Resume my registration","Reprendre ma modification":"Resume my edit",
"Se connecter pour s’inscrire":"Sign in to register","Aller à mon profil":"Go to my profile","Rejoindre le Discord":"Join the Discord","Vérifier que je suis sur le Discord":"Check that I'm on the Discord","Vérifier à nouveau":"Check again","Vérification en cours…":"Checking…",
"Avant de t’inscrire, lis ces informations et le règlement.":"Before registering, read this information and the rules.",
"Remplis la fiche de ton équipe, un admin validera ta demande.":"Fill in your team's sheet, an admin will validate your request.","Remplis ta fiche joueur, un admin validera ta demande.":"Fill in your player sheet, an admin will validate your request.",
"Brouillon récupéré · Repartir de zéro":"Draft restored · Start from scratch","📝 Brouillon enregistré, non envoyé":"📝 Draft saved, not sent","📝 Modification non envoyée (brouillon)":"📝 Edit not sent (draft)",
"Ce que tu remplis est enregistré automatiquement (sans être envoyé) : tu peux quitter ce formulaire, naviguer sur le tournoi (bracket, matchs…) puis reprendre via « Reprendre mon inscription ».":"What you fill in is saved automatically (without being sent): you can leave this form, browse the tournament (bracket, matches…) and resume via “Resume my registration”.",
"Tant que le tournoi n’a pas commencé, tu peux modifier ton inscription (elle repasse alors en validation) ou te désinscrire.":"As long as the tournament hasn't started, you can edit your registration (it then goes back to validation) or unregister.",
"Le tournoi a commencé : ton inscription ne peut plus être modifiée.":"The tournament has started: your registration can no longer be edited.",
"⏳ Demande envoyée — en attente de validation par un admin.":"⏳ Request sent — waiting for validation by an admin.","⏳ Modification envoyée — en attente de validation par un admin.":"⏳ Edit sent — waiting for validation by an admin.",
"⏳ Ta demande est en attente de validation":"⏳ Your request is waiting for validation","⏳ Ta modification est en attente de validation":"⏳ Your edit is waiting for validation",
"✅ Ton inscription est acceptée":"✅ Your registration is accepted","✅ Ton inscription est acceptée : ton équipe fait partie des participants.":"✅ Your registration is accepted: your team is among the participants.",
"❌ Inscription refusée : à modifier":"❌ Registration declined: needs changes","❌ Inscription refusée, elle doit être modifiée":"❌ Registration declined, it must be edited","❌ Ta demande a été refusée":"❌ Your request has been declined",
"Êtes-vous sûr de vouloir vous désinscrire de ce tournoi ? Ton équipe sera retirée et tu devras refaire une inscription pour participer.":"Are you sure you want to unregister from this tournament? Your team will be removed and you'll have to register again to take part.",
"J’ai lu et j’accepte le règlement du tournoi, et je m’engage à rester sur le serveur Discord de la SniR jusqu’à la fin du tournoi.":"I have read and accept the tournament rules, and I commit to staying on the SniR Discord server until the end of the tournament.",
"Pour t’inscrire, tu dois être membre du serveur Discord de la SniR. Tu dois ensuite rester sur le serveur jusqu’à la fin du tournoi : c’est là que nous communiquons toutes les informations (horaires, brackets, changements) et il faut les recevoir à temps.":"To register, you must be a member of the SniR Discord server. You must then stay on the server until the end of the tournament: that's where we share all the information (schedules, brackets, changes) and you need to receive it in time.",
"Pour t’inscrire, ton compte doit être connecté avec Discord. Associe Discord depuis ton profil.":"To register, your account must be connected with Discord. Link Discord from your profile.",
"Connecte-toi avec ton compte pour inscrire ton équipe.":"Sign in with your account to register your team.",
"Connecte-toi d’abord avec ton compte Discord pour que nous puissions vérifier ton appartenance au serveur.":"Sign in with your Discord account first so that we can check that you're on the server.",
"Ton compte n’est pas connecté avec Discord. Associe ton compte Discord depuis ton profil, puis réessaie.":"Your account isn't connected with Discord. Link your Discord account from your profile, then try again.",
"Tu n’es pas membre du serveur Discord de la SniR. Rejoins-le avec le compte Discord relié à ton profil, puis réessaie.":"You're not a member of the SniR Discord server. Join it with the Discord account linked to your profile, then try again.",
"Une fois sur le serveur, reviens sur cette page : la vérification se relance automatiquement.":"Once you're on the server, come back to this page: the check restarts automatically.",
"✅ Tu es bien membre du serveur Discord de la SniR.":"✅ You are indeed a member of the SniR Discord server.",
"Vérification Discord impossible pour le moment, réessaie dans un instant.":"Discord check impossible at the moment, try again in a moment.",
"Impossible de charger l’inscription pour le moment.":"Unable to load the registration at the moment.","Désinscription impossible, réessaie.":"Unregistration failed, try again.",
"Indique le nom de l’équipe.":"Enter the team name.","Indique ton nom de joueur.":"Enter your player name.","Le TAG doit faire 2 à 4 caractères.":"The TAG must be 2 to 4 characters long.","Le même compte est choisi deux fois.":"The same account is chosen twice.",
"Informations enregistrées.":"Information saved.","Le logo doit être sans fond (transparent) : les coins de ton image sont pleins.":"The logo must have a transparent background: the corners of your image are filled.",
"Le logo doit être un PNG (ou WebP) sans fond.":"The logo must be a PNG (or WebP) with a transparent background.","Logo trop lourd : réduis son poids (moins de 350 Ko).":"Logo too heavy: reduce its size (under 350 KB).","Image illisible.":"Unreadable image.",
"Aucun compte trouvé : le joueur doit d’abord se connecter sur le site.":"No account found: the player must first sign in on the site.","Cherche un compte (pseudo Discord)…":"Search for an account (Discord username)…","Recherche impossible pour le moment.":"Search unavailable at the moment.",
"— Choisir —":"— Choose —","Retirer ce sub":"Remove this sub","Pseudo":"Username","Choisis un pseudo.":"Choose a username.",
"Estimation":"Estimate","🔮 Prévision des gagnants":"🔮 Winners forecast","✕ Masquer la prévision":"✕ Hide the forecast",
/* cartes */
"Ouvrir un deck":"Open a deck","Ouvrir un autre deck":"Open another deck","Mélange des cartes…":"Shuffling the cards…","Clique pour terminer":"Click to finish","Clique pour passer à la carte suivante":"Click for the next card",
"Clique sur la pile pour étaler tes 5 cartes.":"Click the pile to spread out your 5 cards.","Tout révéler":"Reveal all","Reprendre mon deck":"Resume my deck","Un deck a été interrompu pendant son ouverture. Le prochain que tu ouvres sera celui-là : il est déjà compté.":"A deck was interrupted while you were opening it. The next one you open will be that one: it is already counted.","Voici le deck que tu étais en train d'ouvrir quand il a été interrompu. Ses cartes sont déjà dans ta collection.":"This is the deck you were opening when it was interrupted. Its cards are already in your collection.","Récap des cartes":"Card recap","Voir ma collection":"See my collection",
"Son : activé":"Sound: on","Son : désactivé":"Sound: off","NOUVEAU":"NEW","✦ BRILLANTE":"✦ SHINY","✦ BRILLANTE ✦":"✦ SHINY ✦","SÉRIE 1":"SERIES 1","ÉDITION SNIR · SÉRIE 1":"SNIR EDITION · SERIES 1","ÉDITION SNIR":"SNIR EDITION","Ranger dans la collection":"Add to collection","Rangement dans ta collection…":"Adding to your collection…","COLLECTION OFFICIELLE":"OFFICIAL COLLECTION","5 CARTES":"5 CARDS",
"PC":"UC","+1 deck dans":"+1 deck in","Prochain deck dans":"Next deck in","Prochain pack dans":"Next deck in","+1 pack dans":"+1 deck in","Commune":"Common","Peu commune":"Uncommon","Rare":"Rare","Super rare":"Super rare","Ultra rare":"Ultra rare","Légendaire":"Legendary","Mythique":"Mythic",
"Ta collection est enregistrée sur ton compte : tu la retrouves sur tous tes appareils.":"Your collection is saved on your account: you'll find it on all your devices.",
"Connecte-toi (bouton Compte) pour garder ta collection sur ton compte et la retrouver sur tous tes appareils.":"Sign in (Account button) to keep your collection on your account and find it on all your devices.",
/* profil */
"Paramètres du profil":"Profile settings","Se connecter":"Sign in","Se déconnecter":"Sign out","Créer un compte":"Create an account","Créer mon compte":"Create my account","Connexion…":"Signing in…","Création…":"Creating…","Réessayer":"Try again",
"Continuer avec Discord":"Continue with Discord","Associer Discord":"Link Discord","Dissocier Discord":"Unlink Discord","Connexions":"Connections","E-mail et mot de passe":"Email and password","E-mail":"Email","Adresse e-mail":"Email address","Nouvel e-mail":"New email",
"Mot de passe":"Password","Nouveau mot de passe":"New password","Confirmer le mot de passe":"Confirm the password","Mot de passe oublié ?":"Forgot your password?","Changer le mot de passe":"Change the password","Changer l'e-mail":"Change the email","Changer":"Change",
"Ajouter un mot de passe":"Add a password","Ajouter une adresse e-mail":"Add an email address","Aucune adresse e-mail ajoutée":"No email address added","Mot de passe ajouté.":"Password added.","Mot de passe modifié.":"Password changed.",
"Mot de passe trop court (10 caractères min.).":"Password too short (10 characters min.).","Mot de passe trop court (10 caractères minimum).":"Password too short (10 characters minimum).","Les mots de passe ne correspondent pas.":"The passwords don't match.",
"E-mail ou mot de passe incorrect.":"Incorrect email or password.","E-mail invalide.":"Invalid email.","Renseigne ton e-mail et ton mot de passe.":"Enter your email and your password.","Entre ton e-mail ci-dessus d'abord.":"Enter your email above first.",
"Crée un compte avec ton e-mail, sans passer par Discord.":"Create an account with your email, without going through Discord.","Compte créé ! Vérifie ta boîte mail et clique sur le lien pour confirmer.":"Account created! Check your inbox and click the link to confirm.",
"Confirme d'abord ton e-mail (lien reçu par mail).":"Confirm your email first (link received by email).","Un compte existe déjà avec cet e-mail.":"An account already exists with this email.","Connexion impossible, réessaie.":"Sign-in failed, try again.",
"Trop d'essais, réessaie dans un instant.":"Too many attempts, try again in a moment.","Envoi impossible, réessaie dans un instant.":"Could not send, try again in a moment.",
"Si un compte existe, un e-mail de réinitialisation vient d'être envoyé.":"If an account exists, a reset email has just been sent.","Tu peux définir un nouveau mot de passe ci-dessous.":"You can set a new password below.",
"Un e-mail de confirmation a été envoyé (vérifie l'ancienne et la nouvelle adresse).":"A confirmation email has been sent (check the old and the new address).",
"Impossible : Discord est ta seule méthode de connexion. Ajoute d'abord un e-mail et un mot de passe.":"Not possible: Discord is your only sign-in method. Add an email and a password first.",
"Action impossible : ajoute d'abord un e-mail + mot de passe, ou active la liaison manuelle côté Supabase.":"Action not possible: add an email + password first, or enable manual linking on the Supabase side.",
"activé":"enabled","non activé (utilise « Ajouter un mot de passe » ci-dessus)":"not enabled (use “Add a password” above)","associé":"linked","non associé":"not linked","aucun":"none",
"Choisis un compte pour « ":"Pick an account for “",
/* pays */
"Algérie":"Algeria","Angleterre":"England","Allemagne":"Germany","Belgique":"Belgium","Canada":"Canada","Danemark":"Denmark","Espagne":"Spain","États-Unis":"United States","France":"France","Guadeloupe":"Guadeloupe","Irlande":"Ireland","Italie":"Italy","Luxembourg":"Luxembourg","Maroc":"Morocco","Martinique":"Martinique","Pays-Bas":"Netherlands","Pologne":"Poland","Portugal":"Portugal","République tchèque":"Czech Republic","Royaume-Uni":"United Kingdom","Suède":"Sweden","Suisse":"Switzerland","Tunisie":"Tunisia","Turquie":"Turkey",
/* divers */
"Tracker RL : —":"Tracker RL: —","Titulaire ":"Starter","Valider":"Confirm","Confirmer":"Confirm","Modifier":"Edit","Supprimer":"Delete","Enregistrer":"Save","Retirer":"Remove","Reset":"Reset","Retour":"Back",
"Esport":"Esport","ou":"or","© SniR Esport":"© SniR Esport"
};

/* ---- fragments (composés dynamiques) : remplacement à l'intérieur d'un texte ---- */
var PH0=[["MAINTENANT","NOW"],["Maintenant","Now"],["maintenant","now"],["AUJOURD'HUI","TODAY"],["Aujourd'hui","Today"],["aujourd'hui","today"],
["(cliquer pour copier)","(click to copy)"],["Clique sur « Modifier » puis renvoie-la.","Click “Edit” then send it again."],
[" · prochain dans "," · next in "],["Packs : ","Packs: "],["Plus de pack · patiente ","No packs left · wait "],["Prochain pack dans ","Next pack in "],["Prochain deck dans ","Next deck in "],["+1 deck dans ","+1 deck in "],["DECKS","DECKS"],["Navigation","Navigation"],["Communauté","Community"],["Suivez-nous","Follow us"],["Mon compte","My account"],["Ouvrir un deck","Open a deck"],["Ma collection","My collection"],
["+ Ajouter un sub (","+ Add a sub ("],["Clique sur la carte du dessus pour la retourner (","Click the top card to flip it ("],
["Pseudo Discord copié : ","Discord name copied: "],["Refusé : ","Declined: "],["Inscription — ","Registration — "],
["Ouvertes jusqu’au ","Open until "],["Ouvertes jusqu'au ","Open until "],["Closes depuis le ","Closed since "],
["Connexion impossible : ","Sign-in failed: "],["Envoi impossible : ","Could not send: "],["Impossible : ","Not possible: "],
["Qualification au ","Qualification to "],["Grande finale simple","Single grand final"],["Grande finale double","Double grand final"],
["Losers · Tour ","Losers · Round "],["Winners · ","Winners · "],[" · Groupe "," · Group "],["Tracker de ","Tracker for "],
["Coach : ","Coach: "],["Manager : ","Manager: "],["Structure : ","Structure: "],["Roster : ","Roster: "],["Discord : ","Discord: "],
["Peak MMR 2v2 : ","Peak MMR 2v2: "],["Peak MMR 3v3 : ","Peak MMR 3v3: "],["Peak MMR : ","Peak MMR: "],["Manches : ","Games: "],
["E-mail actuel : ","Current email: "],["par un admin","by an admin"],
["le script SQL des inscriptions n’a pas été exécuté dans Supabase.","the registration SQL script hasn't been run in Supabase."],
["refusé par la base (compte non relié à Discord, ou demande trop lourde)","refused by the database (account not linked to Discord, or request too large)"]
];

/* ---- motifs ---- */
var MONTHS={"janvier":"January","février":"February","mars":"March","avril":"April","mai":"May","juin":"June","juillet":"July","août":"August","septembre":"September","octobre":"October","novembre":"November","décembre":"December",
"janv.":"Jan","févr.":"Feb","avr.":"Apr","juil.":"Jul","sept.":"Sep","oct.":"Oct","nov.":"Nov","déc.":"Dec"};
var MRX=/(^|[^A-Za-zÀ-ÿ])(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv\.|févr\.|avr\.|juil\.|sept\.|oct\.|nov\.|déc\.)(?![A-Za-zÀ-ÿ])/gi;
var DAYE={"dimanche":"Sunday","lundi":"Monday","mardi":"Tuesday","mercredi":"Wednesday","jeudi":"Thursday","vendredi":"Friday","samedi":"Saturday"};
var MONE={"janv":"Jan","févr":"Feb","mars":"Mar","avr":"Apr","mai":"May","juin":"Jun","juil":"Jul","août":"Aug","sept":"Sep","oct":"Oct","nov":"Nov","déc":"Dec"};
function lc(x){return x.toLowerCase()}
function hm(h,m){h=+h;var ap=h>=12?"PM":"AM",h2=h%12||12;return h2+":"+m+" "+ap}
function matchDate(m){var up=m[0]===m[0].toUpperCase(),d=DAYE[lc(m[1])],mo=MONE[lc(m[3])];if(!d||!mo)return m[0];var o=d.slice(0,3)+", "+mo+" "+m[2];if(m[4])o+=" · "+hm(m[5],m[6]);return up?o.toUpperCase():o}
var RX=[
[/^(\d+)e$/,"$1th"],
[/^(\d{1,2}(?:er)?(?: [a-zéû]+)?(?: \d{4})?) au (\d{1,2}(?:er)? [a-zéû]+ \d{4})$/,function(m){return(m[1]+" to "+m[2]).replace(/\b1er\b/g,"1")}],
[/^(dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi) (\d{1,2}) (janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)\.?( · (\d{1,2})[Hh:](\d{2}))?$/i,matchDate],
[/^VICTOIRE$/,"VICTORY"],[/^DÉFAITE$/,"DEFEAT"],[/^ÉGALITÉ$/,"DRAW"],
[/^PC (\d+\/\d+)$/,"UC $1"],[/^(\d+) cartes? différentes? sur (\d+) dans ta collection$/,function(m){return m[1]+" different card"+(+m[1]>1?"s":"")+" out of "+m[2]+" in your collection"}],
[/^Résultats (\d+) à (\d+) sur (\d+)$/,"Results $1 to $2 of $3"],
[/^DOUBLON ×(\d+)$/,"DUPLICATE ×$1"],
[/^Choisis un compte pour « (.*) »\.$/,"Pick an account for “$1”."],
[/^Indique le Peak MMR 2v2 et 3v3 de « (.*) »\.$/,"Enter the 2v2 and 3v3 Peak MMR of “$1”."],
[/^Indique le lien du Tracker RL de « (.*) »\.$/,"Enter the Tracker RL link of “$1”."],
[/^Le lien du Tracker de « (.*) » est invalide\.$/,"The Tracker link of “$1” is invalid."],
[/^Le logo doit être carré \(500 × 500 px\)\. Le tien fait (\d+) × (\d+)\.$/,"The logo must be square (500 × 500 px). Yours is $1 × $2."],
[/^Logo trop petit \((\d+) px\) : il faut au moins 500 × 500 px\.$/,"Logo too small ($1 px): at least 500 × 500 px is required."],
[/^Ancien joueur : (.*) — sélectionne son compte\.$/,"Former player: $1 — select their account."],
[/^E-mail \/ mot de passe : activé$/,"Email / password: enabled"],
[/^E-mail \/ mot de passe : non activé.*$/,"Email / password: not enabled (use “Add a password” above)"],
[/^E-mail actuel : aucun$/,"Current email: none"],
[/^Discord : (non associé)$/,"Discord: not linked"],[/^Discord : associé$/,"Discord: linked"],
[/^(\d+) équipes?$/,"$1 teams"],
[/^Tour (\d+)$/,"Round $1"],[/^Manche (\d+)$/,"Game $1"],[/^Joueur (\d+)$/,"Player $1"],
[/^Vainqueur (.+)$/,"Winner $1"],[/^Perdant (.+)$/,"Loser $1"],
[/^Inscriptions? ouvertes? (.*)$/,"Registration open $1"],
[/^Résultats (.+)$/,"Results $1"],
[/^Ouvertes jusqu'au (.*) à (\d.*)$/,"Open until $1 at $2"],[/^Closes depuis le (.*) à (\d.*)$/,"Closed since $1 at $2"]
];

var EX={},PH=[],RXN=[];
Object.keys(EX0).forEach(function(k){EX[N(k)]=EX0[k]});
PH0.forEach(function(p){PH.push([N(p[0]),p[1]])});PH.sort(function(a,b){return b[0].length-a[0].length});

function tr(s){
  if(typeof s!=="string"||!s)return s;
  var core=s.trim();if(!core)return s;
  var lead=s.slice(0,s.indexOf(core)),trail=s.slice(s.indexOf(core)+core.length);
  var k=N(core),r=EX[k];if(r!=null)return lead+r+trail;
  var ar=/^(.+?)\s*([→↗])$/.exec(k);if(ar&&ar[1]!==k){var ti=tr(ar[1]);if(ti!==ar[1])return lead+ti+" "+ar[2]+trail}
  var i,m;
  for(i=0;i<RX.length;i++){m=RX[i][0].exec(k);if(m){var o=typeof RX[i][1]==="function"?RX[i][1](m):k.replace(RX[i][0],RX[i][1]);return lead+dates(o)+trail}}
  var out=k,hit=false;
  for(i=0;i<PH.length;i++){if(out.indexOf(PH[i][0])>=0){out=out.split(PH[i][0]).join(PH[i][1]);hit=true}}
  var d=dates(hit?out:core);if(d!==(hit?out:core)){return lead+d+trail}
  return hit?lead+out+trail:s;
}
function dates(t){return /\d/.test(t)?t.replace(MRX,function(a,p,mo){var en=MONTHS[mo.toLowerCase()];if(!en)return a;return p+(mo.length>1&&mo===mo.toUpperCase()?en.toUpperCase():en)}):t}

/* ---- parcours de la page ---- */
var ATTR=["placeholder","title","aria-label","alt"],SKIP={SCRIPT:1,STYLE:1,NOSCRIPT:1,TEXTAREA:1,CODE:1};
var OWN=new WeakMap();
function skipEl(e){while(e&&e.nodeType===1){if(SKIP[e.tagName]||e.hasAttribute("data-notr")||(e.classList&&e.classList.contains("notranslate")))return true;e=e.parentNode}return false}
function doText(n){var v=n.data;if(OWN.get(n)===v)return;var t=tr(v);if(t!==v){n.data=t;OWN.set(n,t)}}
function doAttrs(e){ATTR.forEach(function(a){var v=e.getAttribute&&e.getAttribute(a);if(v){var t=tr(v);if(t!==v)e.setAttribute(a,t)}})}
function walk(root){
  if(!root)return;
  if(root.nodeType===3){if(!skipEl(root.parentNode))doText(root);return}
  if(root.nodeType!==1||skipEl(root))return;
  doAttrs(root);
  var w=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,null),n;
  while((n=w.nextNode())){
    if(n.nodeType===3){if(!skipEl(n.parentNode))doText(n)}
    else{if(SKIP[n.tagName]||n.hasAttribute("data-notr")){/* on saute les enfants au passage suivant via skipEl */}else doAttrs(n)}
  }
}
function start(){
  document.documentElement.lang="en";
  try{document.title=tr(document.title)==="SniR Esport – Association esport Rocket League & Valorant"?document.title:document.title}catch(e){}
  if(/Association esport/.test(document.title))document.title="SniR Esport – Esports association · Rocket League & Valorant";
  var md=document.querySelector('meta[name="description"]');if(md)md.setAttribute("content","SniR Esport is a French esports association (Rocket League and Valorant): roster, achievements, SNIR TOURNAMENT tournaments, upcoming matches and results.");
  walk(document.body);
  var q=[],sch=false;
  var flush=function(){sch=false;var l=q;q=[];l.forEach(function(x){walk(x)})};
  new MutationObserver(function(ms){
    ms.forEach(function(m){
      if(m.type==="childList"){Array.prototype.forEach.call(m.addedNodes,function(n){q.push(n)})}
      else if(m.type==="characterData"){q.push(m.target)}
      else if(m.type==="attributes"){q.push(m.target)}
    });
    if(!sch){sch=true;(window.requestAnimationFrame||setTimeout)(flush)}
  }).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR});
}
window.SNIR_I18N={tr:tr,start:start};
if(document.body)start();else document.addEventListener("DOMContentLoaded",start);
})();
