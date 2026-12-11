/** Shared pure classification for web/mobile and native Node runtime. */
const normalizeIngredientName=(name:string)=>name.trim().toLowerCase().replace(/\s+/g,' ');
export const SHOPPING_CATEGORIES = ['produce', 'bakery', 'dairy', 'meat', 'frozen', 'dry', 'spices', 'drinks', 'household', 'other'] as const;
export type ShoppingCategory = (typeof SHOPPING_CATEGORIES)[number];

export const SHOPPING_CATEGORY_LABELS: Record<ShoppingCategory, string> = {
  produce: 'Frugt og grønt',
  bakery: 'Brød og bagværk',
  dairy: 'Mejeri og æg',
  meat: 'Kød og fisk',
  frozen: 'Frost',
  dry: 'Kolonial',
  spices: 'Krydderier',
  drinks: 'Drikkevarer',
  household: 'Husholdning',
  other: 'Andet',
};

// Order = typical walk through a Danish supermarket.
export const SHOPPING_CATEGORY_ORDER: ShoppingCategory[] = ['produce', 'bakery', 'meat', 'dairy', 'dry', 'spices', 'frozen', 'drinks', 'household', 'other'];

const KEYWORDS: Array<[ShoppingCategory, string[]]> = [
  ['spices', ['kanel', 'kardemomme', 'peber', 'salt', 'paprika', 'karry', 'spidskommen', 'oregano', 'timian', 'rosmarin', 'laurbær', 'muskat', 'vanilje', 'nellike', 'chiliflager', 'gurkemeje', 'ingefærpulver', 'bouillon', 'krydderi', 'stjerneanis', 'allehånde']],
  ['frozen', ['frosne', 'frossen', 'frost', 'is ', 'isvafler']],
  ['dairy', ['mælk', 'fløde', 'smør', 'ost', 'yoghurt', 'skyr', 'kærnemælk', 'creme fraiche', 'crème fraîche', 'æg', 'parmesan', 'mozzarella', 'feta', 'hytteost', 'kvark', 'margarine', 'mascarpone', 'ymer', 'piskefløde', 'madlavningsfløde']],
  ['meat', ['kylling', 'oksekød', 'svinekød', 'hakket', 'flæsk', 'bacon', 'skinke', 'pølse', 'fisk', 'laks', 'torsk', 'rejer', 'tun', 'lam', 'and', 'kalkun', 'medister', 'frikadelle', 'mørbrad', 'kotelet', 'steg', 'filet', 'rullepølse', 'leverpostej', 'sild', 'makrel', 'rødspætte']],
  ['bakery', ['brød', 'boller', 'rugbrød', 'franskbrød', 'tortilla', 'pitabrød', 'toast', 'baguette', 'wienerbrød', 'knækbrød']],
  ['produce', ['løg', 'hvidløg', 'kartoffel', 'kartofler', 'gulerod', 'gulerødder', 'tomat', 'agurk', 'salat', 'spinat', 'kål', 'broccoli', 'blomkål', 'porre', 'selleri', 'peberfrugt', 'squash', 'aubergine', 'champignon', 'svampe', 'æble', 'æbler', 'pære', 'banan', 'citron', 'lime', 'appelsin', 'bær', 'jordbær', 'hindbær', 'blåbær', 'persille', 'dild', 'purløg', 'basilikum', 'koriander', 'mynte', 'ingefær', 'chili', 'avocado', 'ærter', 'bønner', 'majs', 'rabarber', 'druer', 'mango', 'ananas', 'rødbede', 'pastinak', 'græskar', 'forårsløg', 'skalotteløg', 'rosenkål']],
  ['drinks', ['vin', 'øl', 'juice', 'saft', 'sodavand', 'kaffe', 'te ', 'vand ', 'rom', 'snaps']],
  ['household', ['bagepapir', 'folie', 'køkkenrulle', 'opvask', 'servietter', 'poser']],
  ['dry', ['mel', 'hvedemel', 'rugmel', 'sukker', 'farin', 'gær', 'bagepulver', 'natron', 'havregryn', 'ris', 'pasta', 'spaghetti', 'nudler', 'couscous', 'bulgur', 'linser', 'kikærter', 'olie', 'eddike', 'sennep', 'ketchup', 'mayonnaise', 'honning', 'sirup', 'chokolade', 'kakao', 'kokos', 'mandler', 'nødder', 'rosiner', 'marmelade', 'dåse', 'hakkede tomater', 'tomatpuré', 'kokosmælk', 'soja', 'makroner', 'kerner', 'maizena', 'gelatine', 'syltetøj', 'rasp', 'cornflakes', 'müsli']],
];

/** Guesses the supermarket section for an ingredient name. Deterministic, Danish-first. */
export function categorizeIngredient(name: string): ShoppingCategory {
  const n = ` ${normalizeIngredientName(name)} `;
  // Specific multi-word matches first ("hakkede tomater" is dry goods, not produce).
  for (const [cat, words] of KEYWORDS) {
    for (const w of words) if (w.includes(' ') && n.includes(` ${w.trim()} `)) return cat;
  }
  for (const [cat, words] of KEYWORDS) {
    for (const w of words) {
      const word = w.trim();
      if (n.includes(` ${word} `) || n.includes(` ${word}`) || (word.length >= 4 && n.includes(word))) return cat;
    }
  }
  return 'other';
}

/** Singular/plural folding so "æble" and "æbler", "kartoffel" and "kartofler" merge. */
export function ingredientKey(name: string): string {
  const n = normalizeIngredientName(name).replace(/[,.;:]+$/g, '');
  const irregular: Record<string, string> = { kartofler: 'kartoffel', gulerødder: 'gulerod', æbler: 'æble', løg: 'løg', æg: 'æg', tomater: 'tomat', citroner: 'citron', pærer: 'pære', bananer: 'banan' };
  if (irregular[n]) return irregular[n]!;
  return n;
}

