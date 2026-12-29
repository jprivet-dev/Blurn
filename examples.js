export const examples = {
  multiplicationTables: {
    label: 'Tables de multiplication',
    category: 'Mathématiques',
    lines: false,
  },
  irregularVerbs: {
    label: 'Verbes irréguliers anglais (3ᵉ)',
    category: 'Anglais',
    lines: false,
  },
  regularVerbs: {
    label: 'Verbes réguliers anglais (3ᵉ)',
    category: 'Anglais',
    lines: false,
  },
  elements: {
    label: 'Éléments chimiques',
    category: 'Sciences',
    lines: false,
    source: { title: 'Liste des éléments chimiques', site: 'Wikipédia', url: 'https://fr.wikipedia.org/wiki/Liste_des_%C3%A9l%C3%A9ments_chimiques' },
  },
  atome: {
    label: 'L’atome (2de)',
    category: 'Sciences',
    lines: false,
  },
  revolutionFrancaise: {
    label: 'La Révolution française (4ᵉ)',
    category: 'Histoire',
    lines: false,
  },
  jeVisJeMeurs: {
    label: 'Je vis, je meurs (version modernisée)',
    category: 'Poésie',
    lines: true,
    source: { title: 'Je vis, je meurs', author: 'Louise Labé', work: 'Les Muses françaises, t. I', edition: 'version modernisée, Louis-Michaud, 1908', site: 'Wikisource', url: 'https://fr.wikisource.org/wiki/Les_Muses_fran%C3%A7aises/Louise_Labb%C3%A9' },
  },
  lEmpreinte: {
    label: 'L’Empreinte',
    category: 'Poésie',
    lines: true,
    source: { title: 'L’Empreinte', author: 'Anna de Noailles', work: 'Le Cœur innombrable', edition: 'Calmann Lévy, 1901', site: 'Wikisource', url: 'https://fr.wikisource.org/wiki/Le_C%C5%93ur_innombrable/L%E2%80%99Empreinte' },
  },
  tiradeDuNez: {
    label: 'La tirade du nez',
    category: 'Théâtre',
    lines: true,
    source: { title: 'Cyrano de Bergerac', author: 'Edmond Rostand', work: 'acte I, scène IV', edition: 'E. Fasquelle, 1926', site: 'Wikisource', url: 'https://fr.wikisource.org/wiki/Cyrano_de_Bergerac_(Rostand)/Acte_I#Sc%C3%A8ne_IV' },
  },
  bateauIvre: {
    label: 'Le Bateau ivre',
    category: 'Poésie',
    lines: true,
    source: { title: 'Le Bateau ivre', author: 'Arthur Rimbaud', work: 'Poésies complètes', edition: 'L. Vanier, 1895', site: 'Wikisource', url: 'https://fr.wikisource.org/wiki/Po%C3%A9sies_(Rimbaud)/%C3%A9d._Vanier,_1895/Le_Bateau_ivre' },
  },
  leMot: {
    label: 'Le mot',
    category: 'Poésie',
    lines: true,
    source: { title: 'Jeunes gens, prenez garde aux choses que vous dites', author: 'Victor Hugo', work: 'Toute la lyre', edition: 'Ollendorf, 1935', site: 'Wikisource', url: 'https://fr.wikisource.org/wiki/Toute_la_lyre/III/XXI' },
  },
  rosesDeSaadi: {
    label: 'Les Roses de Saadi',
    category: 'Poésie',
    lines: true,
    source: { title: 'Les Roses de Saadi', author: 'Marceline Desbordes-Valmore', work: 'Poésies inédites', edition: 'Jules Fick, 1860', site: 'Wikisource', url: 'https://fr.wikisource.org/wiki/Po%C3%A9sies_in%C3%A9dites_(Marceline_Desbordes-Valmore)/Les_Roses_de_Saadi' },
  },
  charteDeMunich: {
    label: 'Charte de Munich',
    category: 'Journalisme',
    lines: false,
    source: { title: 'Déclaration des devoirs et des droits des journalistes', work: 'Munich, 24 et 25 novembre 1971', site: 'AJP', url: 'https://www.ajp.be/telechargements/droitsdevoirs.pdf' },
  },
  declarationDesDroitsDeLHomme: {
    label: 'Déclaration des droits de l’homme et du citoyen',
    category: 'Droit',
    lines: false,
    source: { title: 'Déclaration des Droits de l’Homme et du Citoyen', work: '26 août 1789', site: 'Conseil constitutionnel', url: 'https://www.conseil-constitutionnel.fr/le-bloc-de-constitutionnalite/declaration-des-droits-de-l-homme-et-du-citoyen-de-1789' },
  },
};

await Promise.all(Object.entries(examples).map(async ([key, example]) => {
  example.slug = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const file = `examples/${example.slug}.md`;
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  example.text = await response.text();
}));
