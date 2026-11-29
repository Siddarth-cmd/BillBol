import { normalize, type Category, type Price } from './engine';

export type StarterCatalogueItem = {
  id: string;
  name: string;
  category: Category;
  unit: string;
  suggestedPriceInr: number;
  suggestedStockQty: number;
  aliases: string[];
  compatibilityNote: string;
};

/**
 * Illustrative starter catalogue for Indian two-wheeler (motorcycle, scooter, EV) garages.
 * Values are starter suggestions only and are never treated as approved garage prices or real stock
 * until explicitly reviewed, approved, and imported by the garage owner.
 */
export const STARTER_PARTS: StarterCatalogueItem[] = [
  {
    id: 'part-engine-oil',
    name: 'Engine oil (1 litre)',
    category: 'Part',
    unit: 'litre',
    suggestedPriceInr: 350,
    suggestedStockQty: 20,
    aliases: ['engine oil', 'motor oil', 'oil', 'engine tel'],
    compatibilityNote: 'Check 10W-30 scooter vs 10W-40 / 20W-40 motorcycle grade',
  },
  {
    id: 'part-brake-pad-set',
    name: 'Brake pad set',
    category: 'Part',
    unit: 'set',
    suggestedPriceInr: 450,
    suggestedStockQty: 12,
    aliases: ['brake pad', 'brake pads', 'disc pad'],
    compatibilityNote: 'Front disc caliper varies by scooter/motorcycle model',
  },
  {
    id: 'part-brake-shoe-set',
    name: 'Brake shoe set',
    category: 'Part',
    unit: 'set',
    suggestedPriceInr: 300,
    suggestedStockQty: 12,
    aliases: ['brake shoe', 'brake shoes', 'drum brake shoe'],
    compatibilityNote: '110mm / 130mm drum diameter varies by model',
  },
  {
    id: 'part-air-filter',
    name: 'Air filter',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 180,
    suggestedStockQty: 10,
    aliases: ['air filter', 'air cleaner'],
    compatibilityNote: 'Viscous paper vs foam element is model-specific',
  },
  {
    id: 'part-oil-filter',
    name: 'Oil filter',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 120,
    suggestedStockQty: 10,
    aliases: ['oil filter'],
    compatibilityNote: 'Verify cartridge size for commuter vs 150cc+ bikes',
  },
  {
    id: 'part-spark-plug',
    name: 'Spark plug',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 150,
    suggestedStockQty: 15,
    aliases: ['spark plug', 'plug'],
    compatibilityNote: 'Match thread reach and heat range to engine',
  },
  {
    id: 'part-clutch-cable',
    name: 'Clutch cable',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 180,
    suggestedStockQty: 8,
    aliases: ['clutch wire', 'clutch cable'],
    compatibilityNote: 'Manual motorcycles only; length varies by model',
  },
  {
    id: 'part-accelerator-cable',
    name: 'Accelerator cable',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 160,
    suggestedStockQty: 8,
    aliases: ['throttle cable', 'accelerator wire'],
    compatibilityNote: 'Carburetted vs FI dual-cable routing varies by model',
  },
  {
    id: 'part-clutch-plate-set',
    name: 'Clutch plate set',
    category: 'Part',
    unit: 'set',
    suggestedPriceInr: 650,
    suggestedStockQty: 5,
    aliases: ['clutch plate', 'clutch plates'],
    compatibilityNote: 'Plate count and diameter vary by motorcycle engine',
  },
  {
    id: 'part-chain-sprocket-kit',
    name: 'Chain and sprocket kit',
    category: 'Part',
    unit: 'set',
    suggestedPriceInr: 1200,
    suggestedStockQty: 5,
    aliases: ['chain sprocket', 'chain set', 'sprocket kit'],
    compatibilityNote: '420 / 428 pitch and tooth count are model-specific',
  },
  {
    id: 'part-drive-belt',
    name: 'Drive belt',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 850,
    suggestedStockQty: 5,
    aliases: ['CVT belt', 'scooter belt', 'drive belt'],
    compatibilityNote: 'Scooter CVT belt length varies by 110cc / 125cc model',
  },
  {
    id: 'part-cvt-roller-set',
    name: 'CVT roller set',
    category: 'Part',
    unit: 'set',
    suggestedPriceInr: 350,
    suggestedStockQty: 6,
    aliases: ['roller', 'rollers', 'variator roller'],
    compatibilityNote: 'Roller weight (grams) and size vary by scooter',
  },
  {
    id: 'part-headlight-bulb',
    name: 'Headlight bulb',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 180,
    suggestedStockQty: 10,
    aliases: ['headlamp bulb', 'headlight bulb'],
    compatibilityNote: 'Halogen HS1/H4 vs LED assembly',
  },
  {
    id: 'part-indicator-bulb',
    name: 'Indicator bulb',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 80,
    suggestedStockQty: 15,
    aliases: ['indicator bulb', 'signal bulb'],
    compatibilityNote: '12V 10W amber / clear socket check',
  },
  {
    id: 'part-rear-view-mirror',
    name: 'Rear-view mirror',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 250,
    suggestedStockQty: 8,
    aliases: ['mirror', 'side mirror'],
    compatibilityNote: '8mm vs 10mm clockwise/reverse thread check',
  },
  {
    id: 'part-brake-fluid',
    name: 'Brake fluid',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 150,
    suggestedStockQty: 10,
    aliases: ['brake oil', 'brake fluid'],
    compatibilityNote: 'DOT 3 / DOT 4 per master cylinder cap',
  },
  {
    id: 'part-wheel-bearing',
    name: 'Wheel bearing',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 220,
    suggestedStockQty: 8,
    aliases: ['wheel bearing'],
    compatibilityNote: '6201 / 6301 / 6202 bearing number varies by hub',
  },
  {
    id: 'part-front-tyre',
    name: 'Front tyre',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 1450,
    suggestedStockQty: 4,
    aliases: ['front tyre', 'front tire'],
    compatibilityNote: 'Match rim size (10/12/17/18 inch) and tube/tubeless',
  },
  {
    id: 'part-rear-tyre',
    name: 'Rear tyre',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 1650,
    suggestedStockQty: 4,
    aliases: ['rear tyre', 'rear tire'],
    compatibilityNote: 'Match rim size and load rating',
  },
  {
    id: 'part-tubeless-valve',
    name: 'Tubeless valve',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 60,
    suggestedStockQty: 20,
    aliases: ['tyre valve', 'tubeless valve'],
    compatibilityNote: 'Straight vs bent stem for scooter alloy rims',
  },
  {
    id: 'part-puncture-repair-kit',
    name: 'Puncture repair kit',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 100,
    suggestedStockQty: 15,
    aliases: ['puncture kit'],
    compatibilityNote: 'Tubeless strip / mushroom plug consumable',
  },
  {
    id: 'part-two-wheeler-battery',
    name: 'Two-wheeler battery',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 1450,
    suggestedStockQty: 4,
    aliases: ['battery', 'bike battery'],
    compatibilityNote: '12V 4Ah / 5Ah / 7Ah VRLA varies by starter/EV aux',
  },
  {
    id: 'part-fuse',
    name: 'Fuse',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 30,
    suggestedStockQty: 20,
    aliases: ['fuse'],
    compatibilityNote: 'Match 10A / 15A / 20A blade or glass rating',
  },
  {
    id: 'part-handlebar-grip-set',
    name: 'Handlebar grip set',
    category: 'Part',
    unit: 'set',
    suggestedPriceInr: 150,
    suggestedStockQty: 10,
    aliases: ['handle grip', 'grip set'],
    compatibilityNote: 'Standard 22mm handlebar',
  },
  {
    id: 'part-chain-lubricant',
    name: 'Chain lubricant',
    category: 'Part',
    unit: 'unit',
    suggestedPriceInr: 250,
    suggestedStockQty: 8,
    aliases: ['chain lube', 'chain lubricant'],
    compatibilityNote: 'O-ring / X-ring safe spray',
  },
];

export const STARTER_SERVICES: StarterCatalogueItem[] = [
  {
    id: 'svc-general-service-labour',
    name: 'General service labour',
    category: 'Labour',
    unit: 'unit',
    suggestedPriceInr: 350,
    suggestedStockQty: 0,
    aliases: ['general service', 'periodic service', 'full service'],
    compatibilityNote: 'Labour only; consumables billed separately',
  },
  {
    id: 'svc-engine-oil-change-labour',
    name: 'Engine oil change labour',
    category: 'Labour',
    unit: 'unit',
    suggestedPriceInr: 100,
    suggestedStockQty: 0,
    aliases: ['oil change labour', 'engine oil labour'],
    compatibilityNote: 'Labour only',
  },
  {
    id: 'svc-brake-pad-replacement-labour',
    name: 'Brake pad replacement labour',
    category: 'Labour',
    unit: 'unit',
    suggestedPriceInr: 150,
    suggestedStockQty: 0,
    aliases: ['brake pad labour', 'disc pad labour'],
    compatibilityNote: 'Labour only',
  },
  {
    id: 'svc-chain-adjustment',
    name: 'Chain adjustment',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 150,
    suggestedStockQty: 0,
    aliases: ['chain tight', 'chain adjustment'],
    compatibilityNote: 'Motorcycle drive chain tensioning',
  },
  {
    id: 'svc-chain-lubrication',
    name: 'Chain lubrication',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 100,
    suggestedStockQty: 0,
    aliases: ['chain cleaning and lube', 'chain lubrication'],
    compatibilityNote: 'Service charge',
  },
  {
    id: 'svc-puncture-repair',
    name: 'Puncture repair',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 100,
    suggestedStockQty: 0,
    aliases: ['puncture', 'puncture repair'],
    compatibilityNote: 'Tubeless / tube puncture service',
  },
  {
    id: 'svc-vehicle-washing',
    name: 'Vehicle washing',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 150,
    suggestedStockQty: 0,
    aliases: ['wash', 'water wash', 'foam wash', 'vehicle washing'],
    compatibilityNote: 'Avoid high-pressure spray on EV connectors',
  },
  {
    id: 'svc-clutch-replacement-labour',
    name: 'Clutch replacement labour',
    category: 'Labour',
    unit: 'unit',
    suggestedPriceInr: 350,
    suggestedStockQty: 0,
    aliases: ['clutch labour', 'clutch plate labour'],
    compatibilityNote: 'Labour only',
  },
  {
    id: 'svc-carburettor-cleaning',
    name: 'Carburettor cleaning',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 250,
    suggestedStockQty: 0,
    aliases: ['carburetor cleaning', 'carburettor tuning', 'carb cleaning'],
    compatibilityNote: 'BS4 / carburetted two-wheelers',
  },
  {
    id: 'svc-battery-installation',
    name: 'Battery installation',
    category: 'Labour',
    unit: 'unit',
    suggestedPriceInr: 100,
    suggestedStockQty: 0,
    aliases: ['battery fitting', 'battery installation'],
    compatibilityNote: 'Labour only',
  },
  {
    id: 'svc-electrical-diagnosis',
    name: 'Electrical diagnosis',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 200,
    suggestedStockQty: 0,
    aliases: ['wiring check', 'electrical check', 'electrical diagnosis'],
    compatibilityNote: 'Multimeter / harness fault finding',
  },
  {
    id: 'svc-scooter-cvt-servicing',
    name: 'Scooter CVT servicing',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 350,
    suggestedStockQty: 0,
    aliases: ['cvt service', 'clutch pulley cleaning', 'scooter cvt servicing'],
    compatibilityNote: 'Variator, belt & clutch shoe cleaning',
  },
  {
    id: 'svc-ev-diagnostic-inspection',
    name: 'EV diagnostic inspection',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 300,
    suggestedStockQty: 0,
    aliases: ['ev diagnosis', 'ev checkup', 'ev diagnostic inspection'],
    compatibilityNote: 'Electric two-wheeler controller & BMS check',
  },
  {
    id: 'svc-tyre-replacement-labour',
    name: 'Tyre replacement labour',
    category: 'Labour',
    unit: 'unit',
    suggestedPriceInr: 150,
    suggestedStockQty: 0,
    aliases: ['tyre fitting', 'tyre change labour', 'tyre replacement labour'],
    compatibilityNote: 'Labour only',
  },
  {
    id: 'svc-general-inspection',
    name: 'General inspection',
    category: 'Service',
    unit: 'unit',
    suggestedPriceInr: 100,
    suggestedStockQty: 0,
    aliases: ['checkup', 'inspection', 'general inspection'],
    compatibilityNote: 'Safety & road-test inspection',
  },
];

export const STARTER_CATALOGUE: StarterCatalogueItem[] = [...STARTER_PARTS, ...STARTER_SERVICES];

export type PriceMatchResult =
  | { kind: 'match'; price: Price }
  | { kind: 'ambiguous'; matches: Price[] }
  | { kind: 'none' };

/**
 * Matches an extracted repair item against owner-approved active garage prices
 * using canonical names and normalized aliases without guessing ambiguous variants.
 */
export function matchApprovedPrice(
  prices: Price[],
  itemName: string,
  category?: Category,
): PriceMatchResult {
  const active = prices.filter((p) => p.active);
  const query = normalize(itemName);
  if (!query) return { kind: 'none' };

  const exactSameCat = active.filter(
    (p) => normalize(p.name) === query && (!category || p.category === category),
  );
  if (exactSameCat.length === 1) return { kind: 'match', price: exactSameCat[0] };
  if (exactSameCat.length > 1) return { kind: 'ambiguous', matches: exactSameCat };

  const exactAnyCat = active.filter((p) => normalize(p.name) === query);
  if (exactAnyCat.length === 1) return { kind: 'match', price: exactAnyCat[0] };
  if (exactAnyCat.length > 1) return { kind: 'ambiguous', matches: exactAnyCat };

  const aliasMatches = active.filter((p) => {
    const terms = [normalize(p.name), ...p.aliases.map(normalize)].filter(Boolean);
    return terms.some((t) => t === query || query.includes(t) || t.includes(query));
  });

  if (aliasMatches.length === 1) return { kind: 'match', price: aliasMatches[0] };
  if (aliasMatches.length > 1) {
    const sameCat = category ? aliasMatches.filter((m) => m.category === category) : aliasMatches;
    if (sameCat.length === 1) return { kind: 'match', price: sameCat[0] };
    return { kind: 'ambiguous', matches: sameCat.length ? sameCat : aliasMatches };
  }

  return { kind: 'none' };
}
