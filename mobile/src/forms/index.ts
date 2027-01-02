import { inStock, netKg, owed, payFcfa, plotArea, plotLimit, soldOn, totalFcfa, yearlyKg } from '../core/calc';
import { ANSWERS, asked, CRITERIA, currentDecision, inspectionResult, withoutFix } from '../core/criteria';
import { ageFrom, fcfa, ha, isoToFr, kg, norm, num, todayIso } from '../core/format';
import { distanceM, overlapRatio, polygonProblem } from '../core/geo';
import type { LatLng, PolygonValue, RecordType, Values } from '../core/types';
import { DEPARTMENTS } from './cameroon';
import { opts, type Ctx, type Field, type Form, type Issue } from './engine';

export const PAID_BY = ['Espèces', 'Orange Money', 'MTN MoMo', 'Virement'];
const n = (v: unknown) => (typeof v === 'number' ? v : 0);
const yes = (key: string) => (v: Values) => v[key] === true;
const CULTURES = opts('Cacao', 'Café', 'Maïs', 'Banane plantain', 'Palmier à huile', 'Élevage', 'Autre');
const MONTHS = opts('Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre');
const age: Field = {
  key: 'age', label: 'Âge', type: 'computed',
  compute: (v) => { const a = ageFrom(v.dateNaissance); return a === null || a < 0 ? '' : `${a} ans`; },
};
const pastDate = (v: Values, key: string): Issue[] =>
  typeof v[key] === 'string' && (v[key] as string) > todayIso() ? [{ field: key, message: 'La date ne peut pas être dans le futur.' }] : [];

/** Deux tracés GPS voisins se touchent souvent un peu : on n'alerte qu'au-dessus de 5 %. */
const OVERLAP_ALERT = 0.05;

const producer: Form = {
  type: 'producer',
  title: 'Producteur',
  defaults: (ctx) => ({
    dateCollecte: todayIso(), pays: 'Cameroun', region: 'Centre', actif: true, signataire: 'Le producteur',
    ...(ctx.sectors.length === 1 ? { secteur: ctx.sectors[0] } : {}),
  }),
  sections: [
    {
      title: 'Identité',
      fields: [
        { key: 'nom', label: 'Nom complet', type: 'text', required: true },
        { key: 'genre', label: 'Genre', type: 'select', required: true, options: opts('Femme', 'Homme') },
        { key: 'dateNaissance', label: 'Date de naissance', type: 'date' },
        age,
        { key: 'photo', label: 'Photo du producteur', type: 'photo' },
        { key: 'typeProducteur', label: 'Type de producteur', type: 'select', options: opts('Membre', 'Non-membre', 'Fournisseur agréé') },
        { key: 'codeExterne', label: 'Code externe', type: 'text', help: 'Par exemple le code du producteur dans KoltiTrace.' },
        { key: 'situation', label: 'Situation matrimoniale', type: 'select', options: opts('Célibataire', 'Marié(e)', 'Union libre', 'Divorcé(e)', 'Veuf ou veuve') },
        { key: 'etudes', label: "Niveau d'études", type: 'select', options: opts('Aucun', 'Primaire', 'Secondaire', 'Technique', 'Supérieur') },
        { key: 'dateCollecte', label: 'Date de collecte', type: 'date', required: true },
      ],
    },
    {
      title: "Pièce d'identité",
      fields: [
        { key: 'pieceType', label: 'Type de pièce', type: 'select', required: true, options: opts('CNI', 'Récépissé', 'Passeport', 'Carte de séjour', 'Acte de naissance', 'Aucune') },
        { key: 'pieceNumero', label: 'Numéro', type: 'text', showIf: (v) => !!v.pieceType && v.pieceType !== 'Aucune' },
        { key: 'pieceRecto', label: 'Photo recto', type: 'photo', showIf: (v) => !!v.pieceType && v.pieceType !== 'Aucune' },
        { key: 'pieceVerso', label: 'Photo verso', type: 'photo', showIf: (v) => !!v.pieceType && v.pieceType !== 'Aucune' },
      ],
    },
    {
      title: 'Localisation',
      fields: [
        { key: 'secteur', label: 'Secteur', type: 'select', required: true, options: (_, ctx) => opts(...ctx.sectors) },
        { key: 'pays', label: 'Pays', type: 'text', required: true },
        { key: 'region', label: 'Région', type: 'select', required: true, options: opts(...Object.keys(DEPARTMENTS)) },
        { key: 'departement', label: 'Département', type: 'select', options: (v) => opts(...(DEPARTMENTS[String(v.region)] ?? [])) },
        { key: 'arrondissement', label: 'Arrondissement', type: 'text' },
        { key: 'village', label: 'Village', type: 'text', required: true },
        { key: 'adresse', label: 'Repère ou adresse', type: 'text' },
        { key: 'gps', label: 'Position GPS', type: 'gps' },
        { key: 'vitPlantation', label: 'Vit-il ou elle dans la plantation ?', type: 'yesno' },
      ],
    },
    {
      title: 'Contact et activité',
      fields: [
        { key: 'telephone', label: 'Téléphone (+237)', type: 'phone' },
        { key: 'smartphone', label: 'A un smartphone ?', type: 'yesno' },
        { key: 'email', label: 'Email', type: 'text' },
        { key: 'cultures', label: 'Productions', type: 'multi', required: true, options: CULTURES },
        { key: 'nbPlantations', label: 'Nombre total de plantations', type: 'number', min: 0, integer: true },
        { key: 'certifie', label: 'A une certification ?', type: 'yesno' },
        { key: 'certification', label: 'Laquelle ?', type: 'text', showIf: yes('certifie'), required: true },
        { key: 'groupe', label: 'Groupe de producteurs', type: 'text' },
        { key: 'compteBancaire', label: 'Le ménage a un compte bancaire ?', type: 'yesno' },
        { key: 'mobileMoney', label: 'Utilise le paiement mobile ?', type: 'yesno' },
        { key: 'actif', label: 'Producteur actif', type: 'yesno' },
        { key: 'commentaires', label: 'Commentaires', type: 'longtext' },
      ],
    },
    {
      title: 'Consentement',
      fields: [
        { key: 'consentement', label: "Le producteur accepte que COOPACE enregistre et utilise ces informations pour le suivi, l'achat et la traçabilité de sa production", type: 'yesno', required: true },
        { key: 'signataire', label: 'Qui signe ?', type: 'select', required: true, options: opts('Le producteur', 'Un témoin') },
        { key: 'temoin', label: 'Nom du témoin', type: 'text', required: true, showIf: (v) => v.signataire === 'Un témoin' },
        { key: 'signature', label: 'Signature', type: 'signature', required: true },
      ],
    },
  ],
  validate: (v) => {
    const issues = pastDate(v, 'dateNaissance');
    const a = ageFrom(v.dateNaissance);
    if (a !== null && (a > 110 || (a >= 0 && a < 12))) issues.push({ field: 'dateNaissance', message: `Vérifiez la date : cela donne ${a} ans.` });
    if (v.consentement === false) issues.push({ field: 'consentement', message: "Sans accord, la fiche ne peut pas être enregistrée. Vous pouvez l'abandonner." });
    if (v.departement && !DEPARTMENTS[String(v.region)]?.includes(String(v.departement))) issues.push({ field: 'departement', message: 'Ce département ne correspond pas à la région.' });
    return issues;
  },
  warn: (v, ctx) => {
    const others = ctx.list('producer').filter((p) => p.id !== ctx.id && p.data);
    const twin = others.find(({ data }) =>
      (norm(v.pieceNumero) && norm(data!.pieceNumero) === norm(v.pieceNumero)) ||
      (norm(data!.nom) === norm(v.nom) && norm(data!.village) === norm(v.village)));
    return twin ? [`${twin.data!.nom} (${twin.data!.village}) existe déjà avec les mêmes informations. C'est peut-être un doublon.`] : [];
  },
};

const plot: Form = {
  type: 'plot',
  title: 'Parcelle',
  defaults: () => ({ dateCollecte: todayIso(), produit: 'Cacao' }),
  sections: [
    {
      title: 'Situation et contour',
      fields: [
        { key: 'nom', label: 'Nom ou numéro de la parcelle', type: 'text', required: true },
        { key: 'produit', label: 'Production principale', type: 'select', required: true, options: CULTURES },
        { key: 'dateCollecte', label: 'Date de collecte', type: 'date', required: true },
        { key: 'gps', label: 'Position GPS', type: 'gps', required: true },
        { key: 'contour', label: 'Contour de la parcelle', type: 'polygon', help: 'Relevez un point à chaque coin avec le GPS, puis tapez-les ici dans l’ordre.' },
        { key: 'surfaceDeclaree', label: 'Superficie déclarée', type: 'number', unit: 'ha', min: 0.01, max: 1000 },
        { key: 'ecart', label: 'Déclarée / mesurée', type: 'computed', compute: (v) => {
          const c = v.contour as PolygonValue | undefined;
          if (!c || !n(v.surfaceDeclaree)) return '';
          const d = Math.round(((n(v.surfaceDeclaree) - c.areaHa) / c.areaHa) * 100);
          return `${ha(n(v.surfaceDeclaree))} / ${ha(c.areaHa)} (${d > 0 ? '+' : ''}${d} %)`;
        } },
      ],
    },
    {
      title: 'Propriété des terres',
      fields: [
        { key: 'statutTerre', label: 'Statut de la terre', type: 'select', required: true, options: opts('Propriétaire', 'Locataire', 'Métayer', 'Terre familiale', 'Terre communautaire', 'Autre') },
        { key: 'proprietaire', label: 'Nom du propriétaire', type: 'text', required: true, showIf: (v) => !!v.statutTerre && v.statutTerre !== 'Propriétaire' },
        { key: 'documentTerre', label: 'Document foncier', type: 'select', required: true, options: opts('Titre foncier', 'Certificat', 'Attestation coutumière', 'Contrat', 'Aucun') },
        { key: 'origineTerre', label: 'Origine de la terre', type: 'select', options: opts('Héritage', 'Achat', 'Don', 'Location', 'Défrichement', 'Autre') },
      ],
    },
    {
      title: 'Culture',
      fields: [
        { key: 'variete', label: 'Variété ou clone', type: 'text' },
        { key: 'anneePlantation', label: 'Année de première plantation', type: 'number', integer: true, min: 1900, max: 2100 },
        { key: 'etatAvant', label: 'Le terrain avant la plantation', type: 'select', required: true, options: opts('Forêt', 'Jachère', 'Autre culture', 'Ancienne plantation', 'Savane', 'Ne sait pas') },
        { key: 'nbArbres', label: "Nombre d'arbres", type: 'number', integer: true, min: 0 },
        { key: 'intercalaire', label: 'Y a-t-il des cultures intercalaires ?', type: 'yesno' },
        { key: 'intercalaires', label: 'Lesquelles ?', type: 'text', required: true, showIf: yes('intercalaire') },
        { key: 'remarques', label: 'Remarques', type: 'longtext' },
      ],
    },
    {
      title: 'Production',
      fields: [
        { key: 'moisGrande', label: 'Mois de la grande saison', type: 'multi', options: MONTHS },
        { key: 'frequenceGrande', label: 'Récoltes par mois, grande saison', type: 'number', min: 0, max: 31 },
        { key: 'kgGrande', label: 'Production par récolte, grande saison', type: 'number', unit: 'kg', min: 0, help: 'En fèves sèches.' },
        { key: 'moisPetite', label: 'Mois de la petite saison', type: 'multi', options: MONTHS },
        { key: 'frequencePetite', label: 'Récoltes par mois, petite saison', type: 'number', min: 0, max: 31 },
        { key: 'kgPetite', label: 'Production par récolte, petite saison', type: 'number', unit: 'kg', min: 0, help: 'En fèves sèches.' },
        { key: 'totalAn', label: 'Production annuelle estimée', type: 'computed', compute: (v) => { const t = yearlyKg(v); return t ? kg(t) : ''; } },
        { key: 'rendement', label: 'Rendement estimé', type: 'computed', compute: (v) => {
          const s = plotArea(v);
          return s && yearlyKg(v) ? `${num(yearlyKg(v) / s, 0)} kg/ha` : '';
        } },
      ],
    },
  ],
  validate: (v) => {
    const issues: Issue[] = [];
    const contour = v.contour as PolygonValue | undefined;
    const problem = contour && polygonProblem(contour.points);
    if (problem) issues.push({ field: 'contour', message: problem });
    if (n(v.anneePlantation) > new Date().getFullYear()) issues.push({ field: 'anneePlantation', message: "L'année ne peut pas être dans le futur." });
    const both = ((v.moisGrande as string[]) ?? []).filter((m) => ((v.moisPetite as string[]) ?? []).includes(m));
    if (both.length) issues.push({ field: 'moisPetite', message: `Déjà dans la grande saison : ${both.join(', ')}.` });
    return issues;
  },
  warn: (v, ctx) => {
    const out: string[] = [];
    const contour = v.contour as PolygonValue | undefined;
    if (!contour) return [n(v.surfaceDeclaree) > 4
      ? "Cette parcelle fait plus de 4 ha. Pour vendre en Europe, son contour complet est demandé : un simple point GPS ne suffit pas."
      : "Le contour n'est pas tracé. La parcelle sera enregistrée avec un simple point GPS."];
    const gps = v.gps as LatLng | undefined;
    const away = gps ? Math.min(...contour.points.map((p) => distanceM(p, gps))) : 0;
    if (away > 1000) out.push(`La position GPS est à ${num(away / 1000, 1)} km du contour. Vérifiez les coordonnées.`);
    for (const p of ctx.list('plot')) {
      const other = (p.data?.contour as PolygonValue | undefined)?.points;
      if (p.id === ctx.id || !other) continue;
      const r = overlapRatio(contour.points, other as LatLng[]);
      if (r > OVERLAP_ALERT) out.push(`Cette parcelle recouvre « ${p.data!.nom} » (${Math.round(r * 100)} % de la plus petite des deux).`);
    }
    return out;
  },
};

const family: Form = {
  type: 'family',
  title: 'Membre de la famille',
  sections: [{
    title: 'Membre de la famille',
    fields: [
      { key: 'nom', label: 'Nom complet', type: 'text', required: true },
      { key: 'genre', label: 'Genre', type: 'select', required: true, options: opts('Femme', 'Homme') },
      { key: 'dateNaissance', label: 'Date de naissance', type: 'date', required: true },
      age,
      { key: 'lien', label: 'Lien avec le producteur', type: 'select', required: true, options: opts('Conjoint(e)', 'Enfant', 'Parent', 'Frère ou sœur', 'Neveu ou nièce', 'Petit-enfant', 'Autre') },
      { key: 'scolarise', label: 'Va à l’école ?', type: 'yesno', showIf: (v) => { const a = ageFrom(v.dateNaissance); return a !== null && a < 18; } },
      { key: 'telephone', label: 'Téléphone (+237)', type: 'phone' },
    ],
  }],
  validate: (v) => pastDate(v, 'dateNaissance'),
};

const worker: Form = {
  type: 'worker',
  title: 'Ouvrier',
  sections: [
    {
      title: 'Identité',
      fields: [
        { key: 'nom', label: 'Nom complet', type: 'text', required: true },
        { key: 'genre', label: 'Genre', type: 'select', required: true, options: opts('Femme', 'Homme') },
        { key: 'dateNaissance', label: 'Date de naissance', type: 'date', required: true },
        age,
        { key: 'telephone', label: 'Téléphone (+237)', type: 'phone' },
      ],
    },
    {
      title: 'Travail',
      fields: [
        { key: 'statut', label: 'Type de travail', type: 'select', options: opts('Permanent', 'Saisonnier', 'Journalier') },
        { key: 'heuresJour', label: 'Heures de travail par jour', type: 'number', min: 0, max: 24 },
        { key: 'joursMois', label: 'Jours de travail par mois', type: 'number', min: 0, max: 31 },
        { key: 'salaire', label: 'Salaire', type: 'number', unit: 'FCFA', min: 0 },
        { key: 'paiement', label: 'Payé', type: 'select', options: opts('Par jour', 'Par semaine', 'Par mois', 'À la tâche', 'En part de récolte') },
      ],
    },
    {
      title: 'Conditions',
      fields: [
        { key: 'logement', label: 'Logement correct fourni ?', type: 'yesno' },
        { key: 'eau', label: 'Accès à l’eau potable ?', type: 'yesno' },
        { key: 'equipement', label: 'Équipement de protection fourni ?', type: 'yesno' },
        { key: 'soins', label: 'Trousse de premiers soins sur place ?', type: 'yesno' },
        { key: 'remarques', label: 'Remarques', type: 'longtext' },
      ],
    },
  ],
  validate: (v) => pastDate(v, 'dateNaissance'),
  warn: (v) => {
    const a = ageFrom(v.dateNaissance);
    return a !== null && a < 18 ? [`Cette personne a ${a} ans. Signalez-le à votre superviseur.`] : [];
  },
};

const purchase: Form = {
  type: 'purchase',
  title: 'Achat de cacao',
  defaults: (ctx) => {
    const plots = ctx.parentId ? ctx.list('plot', ctx.parentId).filter((p) => p.data) : [];
    return { date: todayIso(), etat: 'Fèves fraîches', recu: receiptNumber(ctx.id), ...(plots.length === 1 ? { parcelle: plots[0].id } : {}) };
  },
  sections: [{
    title: 'Pesée et paiement',
    fields: [
      { key: 'recuAffiche', label: 'Reçu n°', type: 'computed', compute: (v) => String(v.recu ?? '') },
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'parcelle', label: "Parcelle d'origine", type: 'select', required: true, help: 'La parcelle doit être enregistrée : c’est elle qui rend le cacao traçable.',
        options: (_, ctx) => ctx.list('plot', ctx.parentId ?? '').filter((p) => p.data).map((p) => ({ value: p.id, label: String(p.data!.nom) })) },
      { key: 'etat', label: 'État du cacao', type: 'select', required: true, options: opts('Fèves fraîches', 'Fèves sèches') },
      { key: 'poidsBrut', label: 'Poids brut', type: 'number', unit: 'kg', required: true, min: 0.1, max: 20000 },
      { key: 'tare', label: 'Tare (sacs, seaux)', type: 'number', unit: 'kg', min: 0 },
      { key: 'net', label: 'Poids net', type: 'computed', compute: (v) => (n(v.poidsBrut) ? kg(netKg(v)) : '') },
      { key: 'sacs', label: 'Nombre de sacs', type: 'number', integer: true, min: 1, max: 500, help: 'Pour imprimer une étiquette QR par sac.' },
      { key: 'prix', label: 'Prix par kg', type: 'number', unit: 'FCFA', required: true, min: 1, max: 20000 },
      { key: 'prime', label: 'Prime par kg', type: 'number', unit: 'FCFA', min: 0, max: 20000 },
      { key: 'total', label: 'Total', type: 'computed', compute: (v) => (n(v.poidsBrut) && n(v.prix) ? fcfa(totalFcfa(v)) : '') },
      { key: 'dette', label: 'Avance à rembourser', type: 'computed', compute: (_, ctx) => { const d = ctx ? debt(ctx) : 0; return d > 0 ? fcfa(d) : ''; } },
      { key: 'retenue', label: 'Retenue sur l’avance', type: 'number', unit: 'FCFA', integer: true, min: 0, help: 'Laissez vide si le producteur n’a pas d’avance.' },
      { key: 'aPayer', label: 'Reste à lui payer', type: 'computed', compute: (v) => (n(v.retenue) && n(v.poidsBrut) && n(v.prix) ? fcfa(payFcfa(v)) : '') },
      { key: 'paiement', label: 'Paiement', type: 'select', required: true, options: opts(...PAID_BY, 'À payer') },
      { key: 'lot', label: 'Lot', type: 'select', help: 'Peut être choisi plus tard.',
        options: (v, ctx) => ctx.list('lot').filter((l) => l.data && (l.data.statut === 'Ouvert' || l.id === v.lot)).map((l) => ({ value: l.id, label: String(l.data!.code) })) },
      { key: 'signature', label: 'Signature du producteur', type: 'signature' },
    ],
  }],
  validate: (v, ctx) => {
    const issues = pastDate(v, 'date');
    if (n(v.retenue) > totalFcfa(v)) issues.push({ field: 'retenue', message: 'La retenue dépasse le total de l’achat.' });
    else if (n(v.retenue) > Math.max(0, debt(ctx))) issues.push({ field: 'retenue', message: `Le producteur ne doit que ${fcfa(Math.max(0, debt(ctx)))}.` });
    if (n(v.tare) >= n(v.poidsBrut) && n(v.poidsBrut)) issues.push({ field: 'tare', message: 'La tare doit être plus petite que le poids brut.' });
    return issues;
  },
  warn: (v, ctx) => {
    const plot = ctx.list('plot', ctx.parentId ?? '').find((p) => p.id === v.parcelle)?.data;
    const limit = plot ? plotLimit(plot) : 0;
    const sold = soldOn([...ctx.list('purchase', ctx.parentId ?? '').filter((p) => p.id !== ctx.id), { id: ctx.id, data: v }], String(v.parcelle), String(v.date));
    const out = currentDecision(ctx.list('inspection', ctx.parentId ?? '')) === 'Suspendu'
      ? ['Ce producteur est suspendu de la certification. Son cacao ne doit pas être mélangé au cacao certifié.'] : [];
    if (limit && sold > limit) out.push(`Volume inhabituel : avec cet achat, « ${plot!.nom} » aura vendu l’équivalent de ${kg(Math.round(sold))} de fèves sèches cette campagne. Elle peut en produire environ ${kg(limit)}. Vérifiez que ce cacao vient bien de cette parcelle.`);
    return out;
  },
};

/** Ce que le producteur doit, sans compter la fiche en cours de saisie. */
const debt = (ctx: Ctx) => owed(ctx.list('advance', ctx.parentId ?? ''), ctx.list('purchase', ctx.parentId ?? ''), ctx.id);
const isAdvance = (v: Values) => v.operation === 'Avance';
const inKind = (v: Values) => isAdvance(v) && !!v.nature && v.nature !== 'Argent';
const advance: Form = {
  type: 'advance',
  title: 'Avance',
  defaults: () => ({ date: todayIso(), operation: 'Avance' }),
  sections: [{
    title: 'Avance ou remboursement',
    fields: [
      { key: 'dette', label: 'Déjà dû', type: 'computed', compute: (_, ctx) => { const d = ctx ? debt(ctx) : 0; return d > 0 ? fcfa(d) : ''; } },
      { key: 'operation', label: 'Opération', type: 'select', required: true, options: opts('Avance', 'Remboursement'), help: 'Une avance peut aussi être retenue directement sur un achat.' },
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'nature', label: 'Ce qui est donné', type: 'select', required: true, showIf: isAdvance, options: opts('Argent', 'Engrais', 'Produit de traitement', 'Plants', 'Outils', 'Sacs', 'Autre') },
      { key: 'article', label: 'Détail du produit', type: 'text', required: true, showIf: inKind },
      { key: 'quantite', label: 'Quantité', type: 'text', showIf: inKind, help: 'Exemple : 2 sacs de 50 kg.' },
      { key: 'montant', label: 'Montant ou valeur', type: 'number', unit: 'FCFA', integer: true, required: true, min: 1, max: 50_000_000 },
      { key: 'paiement', label: 'Payé en', type: 'select', required: true, showIf: (v) => v.operation === 'Remboursement' || v.nature === 'Argent', options: opts(...PAID_BY) },
      { key: 'signature', label: 'Signature du producteur', type: 'signature', required: true },
      { key: 'observations', label: 'Observations', type: 'longtext' },
    ],
  }],
  validate: (v, ctx) => {
    const issues = pastDate(v, 'date');
    if (v.operation === 'Remboursement' && n(v.montant) > Math.max(0, debt(ctx))) issues.push({ field: 'montant', message: `Le producteur ne doit que ${fcfa(Math.max(0, debt(ctx)))}.` });
    return issues;
  },
};

const moving = (...ops: string[]) => (v: Values) => ops.includes(String(v.operation));
const stock: Form = {
  type: 'stock',
  title: 'Mouvement de magasin',
  defaults: (ctx) => ({ date: todayIso(), operation: 'Entrée', etat: 'Fèves sèches', magasin: ctx.list('stock').find((m) => m.data)?.data!.magasin ?? 'Centre de Ndzana' }),
  sections: [{
    title: 'Mouvement',
    fields: [
      { key: 'operation', label: 'Opération', type: 'select', required: true, options: opts('Entrée', 'Séchage', 'Sortie', 'Perte') },
      { key: 'magasin', label: 'Magasin', type: 'text', required: true },
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'lots', label: 'Lots concernés', type: 'multi', options: (_, ctx) => ctx.list('lot').filter((l) => l.data).map((l) => ({ value: l.id, label: String(l.data!.code) })) },
      { key: 'etat', label: 'État du cacao', type: 'select', required: true, showIf: moving('Entrée', 'Sortie', 'Perte'), options: opts('Fèves fraîches', 'Fèves sèches') },
      { key: 'poids', label: 'Poids', type: 'number', unit: 'kg', required: true, min: 0.1, max: 1_000_000, help: 'Pour un séchage : le poids des fèves fraîches utilisées.' },
      { key: 'poidsSec', label: 'Poids sec obtenu', type: 'number', unit: 'kg', required: true, min: 0.1, showIf: moving('Séchage') },
      { key: 'sacs', label: 'Nombre de sacs', type: 'number', integer: true, min: 1, max: 20000 },
      { key: 'humidite', label: 'Humidité', type: 'number', unit: '%', min: 0, max: 100, showIf: moving('Entrée', 'Séchage', 'Sortie') },
      { key: 'qualite', label: 'Qualité', type: 'select', showIf: moving('Entrée', 'Séchage', 'Sortie'), options: opts('Grade I', 'Grade II', 'Hors standard') },
      { key: 'destination', label: 'Acheteur ou destination', type: 'text', required: true, showIf: moving('Sortie') },
      { key: 'bordereau', label: 'Numéro du bordereau', type: 'text', showIf: moving('Entrée', 'Sortie') },
      { key: 'motif', label: 'Raison', type: 'select', required: true, showIf: moving('Perte'), options: opts('Tri', 'Moisissure', 'Vol', 'Écart d’inventaire', 'Autre') },
      { key: 'observations', label: 'Observations', type: 'longtext' },
    ],
  }],
  validate: (v) => {
    const issues = pastDate(v, 'date');
    if (v.operation === 'Séchage' && n(v.poidsSec) >= n(v.poids) && n(v.poids)) issues.push({ field: 'poidsSec', message: 'Le poids sec doit être plus petit que le poids frais.' });
    return issues;
  },
  // Sans réseau, un mouvement fait par un collègue peut manquer sur ce téléphone : on prévient sans bloquer.
  warn: (v, ctx) => {
    const out: string[] = [], moves = ctx.list('stock');
    const etat = v.operation === 'Séchage' ? 'Fèves fraîches' : String(v.etat);
    const have = inStock(moves, String(v.magasin), etat, ctx.id);
    if (v.operation !== 'Entrée' && n(v.poids) > have) out.push(`Le stock connu est de ${kg(have)} (${etat.toLowerCase()}). Ce mouvement le rendrait négatif.`);
    if (v.operation === 'Entrée') {
      const twice = ((v.lots as string[]) ?? []).filter((l) => moves.some((m) => m.id !== ctx.id && m.data?.operation === 'Entrée' && (m.data.lots as string[] | undefined)?.includes(l)));
      if (twice.length) out.push(`Déjà entré au magasin : ${ctx.list('lot').filter((l) => twice.includes(l.id)).map((l) => l.data?.code).join(', ')}.`);
    }
    if (!(v.lots as string[] | undefined)?.length && moving('Entrée', 'Sortie')(v)) out.push('Aucun lot choisi : l’origine de ce cacao ne pourra pas être prouvée.');
    if (etat === 'Fèves sèches' || v.operation === 'Séchage') if (n(v.humidite) > 8) out.push(`Humidité de ${num(n(v.humidite))} % : au-dessus de 8 %, le cacao risque de moisir.`);
    return out;
  },
};

const lot: Form = {
  type: 'lot',
  title: 'Lot',
  defaults: (ctx) => ({ code: `LOT-${todayIso().replace(/-/g, '').slice(2)}-${short(ctx.id)}`, date: todayIso(), destination: 'Centre de Ndzana', statut: 'Ouvert' }),
  sections: [{
    title: 'Lot',
    fields: [
      { key: 'code', label: 'Code du lot', type: 'text', required: true },
      { key: 'date', label: 'Date de création', type: 'date', required: true },
      { key: 'destination', label: 'Destination', type: 'text', required: true },
      { key: 'statut', label: 'Statut', type: 'select', required: true, options: opts('Ouvert', 'En route', 'Reçu au centre') },
      { key: 'transport', label: 'Véhicule ou transporteur', type: 'text' },
      { key: 'poidsRecu', label: 'Poids reçu au centre', type: 'number', unit: 'kg', min: 0, required: true, showIf: (v) => v.statut === 'Reçu au centre' },
      { key: 'observations', label: 'Observations', type: 'longtext' },
    ],
  }],
  validate: (v, ctx) =>
    ctx.list('lot').some((l) => l.id !== ctx.id && l.data && norm(l.data.code) === norm(v.code)) ? [{ field: 'code', message: 'Ce code existe déjà.' }] : [],
};

const minors = (ctx: Ctx) => ctx.list('family', ctx.parentId ?? '').filter((f) => { const a = ageFrom(f.data?.dateNaissance); return a !== null && a < 18; });
const RISKY = opts('Défrichement', 'Abattage d’arbres', 'Brûlage', 'Produits chimiques', 'Machette ou outil tranchant', 'Charges lourdes', 'Chasse avec arme', 'Exploitation forestière', 'Charbon de bois', 'Travail de nuit');
const some = (key: string) => (v: Values) => Array.isArray(v[key]) && (v[key] as unknown[]).length > 0;

const child: Form = {
  type: 'child',
  title: 'Suivi d’un enfant',
  defaults: (ctx) => ({ date: todayIso(), ...(minors(ctx).length === 1 ? { enfant: minors(ctx)[0].id } : {}) }),
  sections: [
    {
      title: 'Enfant',
      fields: [
        { key: 'enfant', label: 'Enfant', type: 'select', required: true, help: 'L’enfant doit d’abord être enregistré dans la famille, avec sa date de naissance.', options: (_, ctx) => minors(ctx).map((f) => ({ value: f.id, label: String(f.data!.nom) })) },
        { key: 'date', label: 'Date de l’entretien', type: 'date', required: true },
        { key: 'source', label: 'Qui a répondu ?', type: 'select', required: true, options: opts('L’enfant', 'Un parent', 'Le tuteur', 'Autre') },
        { key: 'accord', label: 'Un parent ou le tuteur accepte cet entretien', type: 'yesno', required: true },
      ],
    },
    {
      title: 'École et santé',
      fields: [
        { key: 'lireEcrire', label: 'Sait lire et écrire ?', type: 'yesno', required: true },
        { key: 'scolarise', label: 'Va à l’école ?', type: 'yesno', required: true },
        { key: 'raisonEcole', label: 'Pourquoi pas ?', type: 'select', required: true, showIf: (v) => v.scolarise === false, options: opts('Trop jeune', 'Coût', 'École trop loin', 'Travail', 'Maladie ou handicap', 'Pas d’acte de naissance', 'Autre') },
        { key: 'malade', label: 'Souvent malade ?', type: 'yesno', required: true },
      ],
    },
    {
      title: 'Activités',
      fields: [
        { key: 'travaille', label: 'Aide ou travaille à la plantation ?', type: 'yesno', required: true },
        { key: 'dangers', label: 'Activités dangereuses constatées ou déclarées', type: 'multi', showIf: yes('travaille'), options: RISKY },
        { key: 'joursSemaine', label: 'Jours par semaine', type: 'number', min: 0, max: 7, showIf: yes('travaille') },
        { key: 'heuresJour', label: 'Heures par jour', type: 'number', min: 0, max: 24, showIf: yes('travaille') },
        { key: 'paye', label: 'Est payé ?', type: 'yesno', showIf: yes('travaille') },
      ],
    },
    {
      title: 'Conclusion',
      fields: [
        { key: 'signes', label: 'Points relevés', type: 'computed', compute: (v) => childSigns(v).join(', ') },
        { key: 'conclusion', label: 'Soupçon de travail des enfants', type: 'select', required: true, options: opts('Aucun signe', 'Soupçon, à vérifier', 'Cas confirmé') },
        { key: 'observations', label: 'Observations', type: 'longtext' },
      ],
    },
  ],
  validate: (v) => {
    const issues = pastDate(v, 'date');
    if (v.accord === false) issues.push({ field: 'accord', message: 'Sans cet accord, ne faites pas l’entretien.' });
    return issues;
  },
  warn: (v) => (v.conclusion === 'Aucun signe' && childSigns(v).length ? [`Vous avez relevé : ${childSigns(v).join(', ')}. Vérifiez la conclusion « Aucun signe ».`] : []),
};

const endAfterStart = (v: Values) => {
  const issues: Issue[] = [];
  if (String(v.cible ?? '') < String(v.debut ?? '')) issues.push({ field: 'cible', message: 'La fin prévue doit suivre le début.' });
  if (v.fin && String(v.fin) < String(v.debut ?? '')) issues.push({ field: 'fin', message: 'La fin doit suivre le début.' });
  return issues;
};
const action: Form = {
  type: 'action',
  title: 'Action de remédiation',
  defaults: () => ({ debut: todayIso(), statut: 'En cours' }),
  sections: [{
    title: 'Action de remédiation',
    fields: [
      { key: 'suivi', label: 'Enfant concerné', type: 'select', required: true, options: (_, ctx) => {
        const kids = ctx.list('family', ctx.parentId ?? '');
        return ctx.list('child', ctx.parentId ?? '').filter((c) => c.data).map((c) => ({
          value: c.id, label: `${kids.find((k) => k.id === c.data!.enfant)?.data?.nom ?? 'Enfant'}, ${isoToFr(c.data!.date)}`,
        }));
      } },
      { key: 'action', label: 'Action', type: 'select', required: true, options: opts('Sensibilisation de la famille', 'Inscription à l’école', 'Fournitures scolaires', 'Acte de naissance', 'Orientation vers un service social', 'Orientation vers un centre de santé', 'Autre') },
      { key: 'precision', label: 'Précisions', type: 'longtext' },
      { key: 'debut', label: 'Date de début', type: 'date', required: true },
      { key: 'cible', label: 'Date prévue de fin', type: 'date', required: true },
      { key: 'statut', label: 'Statut', type: 'select', required: true, options: opts('Prévue', 'En cours', 'Terminée') },
      { key: 'fin', label: 'Date réelle de fin', type: 'date', required: true, showIf: (v) => v.statut === 'Terminée' },
      { key: 'signature', label: 'Signature de confirmation', type: 'signature', required: true, showIf: (v) => v.statut === 'Terminée' },
    ],
  }],
  validate: (v) => {
    return [...pastDate(v, 'fin'), ...endAfterStart(v)];
  },
};

const inspection: Form = {
  type: 'inspection',
  title: 'Inspection interne',
  defaults: (ctx) => ({ date: todayIso(), inspecteur: ctx.user, parcelles: ctx.list('plot', ctx.parentId ?? '').filter((p) => p.data).map((p) => p.id) }),
  sections: [
    {
      title: 'Visite',
      fields: [
        { key: 'decisionVue', label: 'Décision du responsable', type: 'computed', compute: (v) => [v.decision, v.decision && `le ${isoToFr(v.decisionDate)} par ${v.decisionPar}`, v.decisionMotif].filter(Boolean).join(', ') },
        { key: 'date', label: 'Date de la visite', type: 'date', required: true },
        { key: 'inspecteur', label: 'Inspecteur ou inspectrice', type: 'text', required: true },
        { key: 'lien', label: 'A un lien de famille ou d’argent avec le producteur ?', type: 'yesno', required: true },
        { key: 'certifications', label: 'Pour quelle certification ?', type: 'multi', required: true, options: opts('Rainforest Alliance', 'Fairtrade', 'Bio', 'Programme d’un acheteur', 'Autre') },
        { key: 'parcelles', label: 'Parcelles visitées', type: 'multi', required: true, options: (_, ctx) => ctx.list('plot', ctx.parentId ?? '').filter((p) => p.data).map((p) => ({ value: p.id, label: String(p.data!.nom) })) },
        { key: 'gps', label: 'Position pendant la visite', type: 'gps' },
      ],
    },
    ...CRITERIA.map((g) => ({
      title: g.title,
      fields: g.items.flatMap((c): Field[] => [
        { key: c.key, label: c.label, type: 'select', required: true, options: opts(...ANSWERS), showIf: (v) => asked(c, v), help: c.critical ? 'Point critique.' : undefined },
        { key: `${c.key}Constat`, label: 'Ce que vous avez constaté', type: 'longtext', required: true, showIf: (v) => asked(c, v) && v[c.key] === 'Non conforme' },
      ]),
    })),
    {
      title: 'Conclusion',
      fields: [
        { key: 'resultat', label: 'Conformité', type: 'computed', compute: (v) => { const r = inspectionResult(v); return r.score === null ? '' : `${r.score} %`; } },
        { key: 'aCorriger', label: 'Points à corriger', type: 'computed', compute: (v) => inspectionResult(v).bad.map((c) => c.label + (c.critical ? ' (critique)' : '')).join('\n') },
        { key: 'avis', label: 'Votre avis', type: 'select', required: true, options: opts('Approuver', 'Approuver avec corrections', 'Suspendre'), help: 'Le responsable prend la décision finale.' },
        { key: 'photo', label: 'Photo', type: 'photo' },
        { key: 'observations', label: 'Observations', type: 'longtext', help: 'Un soupçon de travail d’enfant se note dans le suivi des enfants, qui est confidentiel. Pas ici.' },
        { key: 'signature', label: 'Signature du producteur', type: 'signature', required: true },
      ],
    },
  ],
  validate: (v) => {
    const issues = pastDate(v, 'date'), r = inspectionResult(v);
    if (r.critical.length && v.avis === 'Approuver') issues.push({ field: 'avis', message: 'Un point critique n’est pas conforme.' });
    else if (r.bad.length && v.avis === 'Approuver') issues.push({ field: 'avis', message: 'Il reste des points à corriger.' });
    return issues;
  },
  warn: (v) => (v.lien === true ? ['Vous avez un lien avec ce producteur. Une autre personne devrait faire cette inspection.'] : []),
};

const visits = (ctx: Ctx) => ctx.list('inspection', ctx.parentId ?? '').filter((i) => i.data);
const correction: Form = {
  type: 'correction',
  title: 'Action corrective',
  defaults: (ctx) => {
    const fixes = ctx.list('correction', ctx.parentId ?? ''), visit = visits(ctx).find((i) => withoutFix(i, fixes).length);
    return { debut: todayIso(), statut: 'En cours', ...(visit ? { inspection: visit.id, point: withoutFix(visit, fixes)[0].key } : {}) };
  },
  sections: [{
    title: 'Action corrective',
    fields: [
      { key: 'inspection', label: 'Inspection', type: 'select', required: true, options: (_, ctx) => visits(ctx).map((i) => ({ value: i.id, label: `Visite du ${isoToFr(i.data!.date)}` })) },
      { key: 'point', label: 'Point à corriger', type: 'select', required: true, options: (v, ctx) => inspectionResult(visits(ctx).find((i) => i.id === v.inspection)?.data ?? {}).bad.map((c) => ({ value: c.key, label: c.label })) },
      { key: 'mesure', label: 'Ce qu’il faut faire', type: 'longtext', required: true },
      { key: 'responsable', label: 'Qui doit le faire ?', type: 'text' },
      { key: 'debut', label: 'Date de début', type: 'date', required: true },
      { key: 'cible', label: 'À finir avant le', type: 'date', required: true },
      { key: 'statut', label: 'Statut', type: 'select', required: true, options: opts('En cours', 'Terminée') },
      { key: 'fin', label: 'Vérifiée le', type: 'date', required: true, showIf: (v) => v.statut === 'Terminée' },
      { key: 'verification', label: 'Comment l’avez-vous vérifié ?', type: 'longtext', required: true, showIf: (v) => v.statut === 'Terminée' },
      { key: 'preuve', label: 'Photo de la correction', type: 'photo', showIf: (v) => v.statut === 'Terminée' },
    ],
  }],
  validate: (v, ctx) => {
    const issues = [...pastDate(v, 'fin'), ...endAfterStart(v)];
    const visit = visits(ctx).find((i) => i.id === v.inspection);
    if (visit && !inspectionResult(visit.data!).bad.some((c) => c.key === v.point)) issues.push({ field: 'point', message: 'Ce point n’est pas à corriger dans cette visite.' });
    return issues;
  },
};

const training: Form = {
  type: 'training',
  title: 'Formation',
  defaults: (ctx) => ({ date: todayIso(), ...(ctx.sectors.length === 1 ? { secteur: ctx.sectors[0] } : {}) }),
  sections: [{
    title: 'Formation',
    fields: [
      { key: 'theme', label: 'Thème', type: 'select', required: true, options: opts('Techniques agricoles', 'Gestion coopérative', 'Transformation', 'Certification', 'Travail des enfants', 'Environnement', 'Autre') },
      { key: 'themeAutre', label: 'Lequel ?', type: 'text', required: true, showIf: (v) => v.theme === 'Autre' },
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'secteur', label: 'Secteur', type: 'select', required: true, options: (_, ctx) => opts(...ctx.sectors) },
      { key: 'lieu', label: 'Lieu', type: 'text', required: true },
      { key: 'formateur', label: 'Formateur ou formatrice', type: 'text', required: true },
      { key: 'duree', label: 'Durée', type: 'number', unit: 'heures', min: 0.5, max: 80 },
      { key: 'participants', label: 'Producteurs présents', type: 'multi', required: true, options: (_, ctx) => ctx.list('producer').filter((p) => p.data).map((p) => ({ value: p.id, label: `${p.data!.nom}, ${p.data!.village}` })).sort((a, b) => a.label.localeCompare(b.label, 'fr')) },
      { key: 'autres', label: 'Autres personnes présentes', type: 'number', integer: true, min: 0, max: 5000 },
      { key: 'photo', label: 'Photo de la séance', type: 'photo' },
      { key: 'observations', label: 'Observations', type: 'longtext' },
    ],
  }],
  validate: (v) => pastDate(v, 'date'),
};

export const childSigns = (v: Values) => [
  ...(some('dangers')(v) && v.travaille ? (v.dangers as string[]) : []),
  ...(v.scolarise === false && v.raisonEcole !== 'Trop jeune' ? ['non scolarisé'] : []),
];
export const isLate = (v: Values) => v.statut !== 'Terminée' && String(v.cible ?? '9999') < todayIso();

const short = (id: string) => id.replace(/-/g, '').slice(0, 6).toUpperCase();
export const receiptNumber = (id: string) => `R-${todayIso().replace(/-/g, '').slice(2)}-${short(id)}`;
export const FORMS: Record<RecordType, Form> = { producer, plot, family, worker, purchase, lot, child, action, training, advance, stock, inspection, correction };
export * from '../core/criteria';
export * from '../core/calc';
export type { Ctx };
