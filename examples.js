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
  laCigaleEtLaFourmi: {
    label: 'La Cigale et la Fourmi',
    category: 'Poésie',
    lines: true,
  },
  leCorbeauEtLeRenard: {
    label: 'Le Corbeau et le Renard',
    category: 'Poésie',
    lines: true,
  },
  jeVisJeMeurs: {
    label: 'Je vis, je meurs (version modernisée)',
    category: 'Poésie',
    lines: true,
  },
  lEmpreinte: {
    label: 'L’Empreinte',
    category: 'Poésie',
    lines: true,
  },
  tiradeDuNez: {
    label: 'La tirade du nez',
    category: 'Théâtre',
    lines: true,
  },
  bateauIvre: {
    label: 'Le Bateau ivre',
    category: 'Poésie',
    lines: true,
  },
  leMot: {
    label: 'Le mot',
    category: 'Poésie',
    lines: true,
  },
  rosesDeSaadi: {
    label: 'Les Roses de Saadi',
    category: 'Poésie',
    lines: true,
  },
  charteDeMunich: {
    label: 'Charte de Munich',
    category: 'Journalisme',
    lines: false,
  },
  declarationDesDroitsDeLHomme: {
    label: 'Déclaration des droits de l’homme et du citoyen',
    category: 'Droit',
    lines: false,
  },
};

await Promise.all(Object.entries(examples).map(async ([key, example]) => {
  example.slug = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const file = `examples/${example.slug}.md`;
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  example.text = await response.text();
}));
