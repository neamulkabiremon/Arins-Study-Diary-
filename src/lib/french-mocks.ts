// Four original listening documents, then four reading documents per paper.
// Each prompt has three alternatives. The first is the answer before rotation.
export const papers = [
  [
    [
      "Bonjour, c’est Léa. Le cours de français commence à neuf heures demain, dans la salle douze. Apporte ton dictionnaire. À demain !",
      "Quel cours ?|Français|Anglais|Histoire",
      "À quelle heure ?|9 h|12 h|8 h",
      "Que faut-il apporter ?|Un dictionnaire|Un ordinateur|Un billet",
    ],
    [
      "Attention, le train pour Lille va partir voie six à quinze heures dix. Arrivée prévue à seize heures vingt. Le wagon-bar est fermé.",
      "Destination ?|Lille|Paris|Lyon",
      "Quelle voie ?|6|10|16",
      "Heure de départ ?|15 h 10|16 h 20|15 h 20",
    ],
    [
      "Salut Sam, c’est Inès. Samedi je fête mon anniversaire chez moi à dix-huit heures. Peux-tu acheter du jus de pomme ? Mon frère prépare le gâteau.",
      "Quel jour ?|Samedi|Dimanche|Vendredi",
      "Où est la fête ?|Chez Inès|Au café|À l’école",
      "Sam doit acheter…|Du jus|Un gâteau|Des pommes",
    ],
    [
      "Bonjour madame. Votre rendez-vous avec le docteur Martin est déplacé à jeudi matin à onze heures. Merci de rappeler le secrétariat pour confirmer.",
      "Qui faut-il voir ?|Un médecin|Une amie|Un professeur",
      "Quand ?|Jeudi matin|Jeudi soir|Mardi matin",
      "Que faut-il faire ?|Téléphoner|Écrire une lettre|Aller à la gare",
    ],
    [
      "Médiathèque Victor Hugo · Ouverte du mardi au samedi de 10 h à 18 h. Entrée gratuite. Carte obligatoire pour emprunter des livres. Espace enfants au premier étage.",
      "Quel jour est-elle fermée ?|Lundi|Mardi|Samedi",
      "Pour emprunter, il faut…|Une carte|Un billet|Dix euros",
      "Où est l’espace enfants ?|Au premier étage|Au sous-sol|Au jardin",
    ],
    [
      "De Nina à Luc — Je suis au marché. Pour venir chez moi, prends le bus 3, descends à Mairie et tourne à droite après la pharmacie. J’habite au 14, porte bleue.",
      "Quel bus ?|3|14|4",
      "À quel arrêt descendre ?|Mairie|Marché|Pharmacie",
      "Après la pharmacie ?|À droite|À gauche|Tout droit",
    ],
    [
      "Café des Arts · Menu du midi 13 € : soupe, poulet et riz, fruit. Boisson en supplément. Service de 12 h à 14 h. Réservation par téléphone uniquement.",
      "Quand manger ce menu ?|À 13 h|À 11 h|À 19 h",
      "Que paie-t-on en plus ?|La boisson|Le riz|Le fruit",
      "Comment réserver ?|Par téléphone|Par courriel|Par courrier",
    ],
    [
      "Club étudiant — Sortie à vélo dimanche 8 juin. Départ devant le gymnase à 8 h 30. Retour à midi. Apportez de l’eau et un casque. Inscription avant vendredi.",
      "Quelle activité ?|Vélo|Football|Natation",
      "Où est le départ ?|Devant le gymnase|Au parc|À la mairie",
      "Que faut-il apporter ?|Un casque|Une raquette|Un maillot",
    ],
  ],
  [
    [
      "Bonjour, ici la librairie du Centre. Votre livre de cuisine est arrivé. Vous pouvez passer aujourd’hui avant dix-neuf heures. Nous sommes fermés demain.",
      "Qui appelle ?|Une librairie|Une école|Un restaurant",
      "Quel livre ?|Cuisine|Sport|Français",
      "Quand passer ?|Aujourd’hui|Demain|La semaine prochaine seulement",
    ],
    [
      "Bienvenue au musée. La visite en anglais commence à dix heures trente près de la boutique. Les photos sont autorisées sans flash. Le café est au deuxième étage.",
      "Langue de la visite ?|Anglais|Français|Italien",
      "Où attendre ?|Près de la boutique|Au café|Dans le jardin",
      "Que peut-on faire ?|Prendre des photos sans flash|Utiliser le flash|Manger dans les salles",
    ],
    [
      "Salut Hugo ! Il pleut. On ne joue pas au tennis ce soir. Je propose un film au cinéma Soleil à vingt heures. On se retrouve devant le cinéma à dix-neuf heures quarante-cinq ?",
      "Quel temps fait-il ?|Il pleut|Il neige|Il fait beau",
      "Quelle activité est proposée ?|Voir un film|Jouer au tennis|Danser",
      "Heure du rendez-vous ?|19 h 45|20 h|20 h 45",
    ],
    [
      "Le prochain bus pour la plage arrive dans cinq minutes. Le billet coûte deux euros pour les adultes. Les enfants de moins de six ans voyagent gratuitement.",
      "Où va le bus ?|À la plage|Au centre-ville|À la gare",
      "Combien de minutes faut-il attendre ?|5|6|2",
      "Prix pour un adulte ?|2 €|5 €|Gratuit",
    ],
    [
      "Résidence des Lilas · Chambre meublée à louer à partir du 1er septembre. 420 euros par mois, eau comprise. Cuisine commune. À dix minutes à pied de la faculté. Contactez Zoé par courriel.",
      "À partir de quel mois ?|Septembre|Octobre|Août",
      "Que comprend le loyer ?|L’eau|Les repas|Le transport",
      "Comment contacter Zoé ?|Par courriel|Par téléphone|Par lettre",
    ],
    [
      "Cher Ali, je pars à Nantes vendredi pour trois jours. Peux-tu nourrir mon chat le matin ? Les clés sont chez ma voisine au numéro 7. Merci ! Paul",
      "Qui voyage ?|Paul|Ali|La voisine",
      "Que doit faire Ali ?|Nourrir le chat|Arroser les plantes|Acheter des clés",
      "Où sont les clés ?|Chez la voisine|Dans le jardin|À Nantes",
    ],
    [
      "Piscine municipale — Travaux du 2 au 6 mars. Réouverture le 7 mars à 9 h. Bonnet obligatoire. Cours débutants le mercredi à 17 h, inscription à l’accueil.",
      "Pourquoi la fermeture ?|Des travaux|Une fête|Un cours",
      "Quelle date pour revenir ?|7 mars|6 mars|2 mars",
      "Quand est le cours débutant ?|Mercredi|Lundi|Samedi",
    ],
    [
      "Atelier cuisine · Préparez des crêpes avec Camille samedi à 15 h au centre social. Durée : deux heures. Tarif étudiant : 4 €. Matériel fourni. Apportez seulement une boîte pour emporter vos crêpes.",
      "Que prépare-t-on ?|Des crêpes|Une soupe|Du pain",
      "À quelle heure finit l’atelier ?|17 h|15 h|16 h",
      "Que faut-il apporter ?|Une boîte|Une poêle|Du lait",
    ],
  ],
];
export const writing = [
  "Vous invitez un ami à passer le week-end chez vous. Donnez la date, expliquez le trajet et proposez deux activités.",
  "Vous êtes en vacances. Écrivez à une amie. Décrivez votre logement, le temps et vos activités. Proposez une prochaine rencontre.",
];
export const oral = [
  [
    "Présentez-vous. Où habitez-vous et que faites-vous le week-end ?",
    "Posez six questions à votre partenaire. Mots : nom, ville, travail, famille, sport, vacances.",
    "À la boulangerie, demandez les prix, commandez deux produits et payez. Le vendeur n’a plus de croissants.",
  ],
  [
    "Parlez de vos études, de votre famille et de votre journée habituelle.",
    "Posez six questions à votre partenaire. Mots : âge, pays, études, langues, loisirs, adresse.",
    "À la gare, demandez les horaires et le prix. Achetez un billet. Le premier train est complet.",
  ],
];
export function item(id: number, paper: number) {
  const [q, ...values] =
    papers[paper][Math.floor(id / 3)][(id % 3) + 1].split("|");
  const offset =
    ([1, 0, 2, 2, 1, 0, 1, 2, 0, 0, 2, 1, 0, 2, 1, 1, 0, 2, 2, 0, 1, 0, 1, 2][
      id
    ] +
      paper) %
    3;
  return {
    q,
    answer: values[0],
    options: [...values.slice(offset), ...values.slice(0, offset)],
  };
}
export const minutes = [20, 30, 30, 10, 7];
export const sections = [
  "Listening",
  "Reading",
  "Writing",
  "Preparation",
  "Speaking",
];
export function result(scores: number[]) {
  return (
    scores.length === 4 &&
    scores.every((s) => s >= 5 && s <= 25) &&
    scores.reduce((a, b) => a + b, 0) >= 50
  );
}
