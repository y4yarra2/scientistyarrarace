import { ScienceQuestion } from '../types/game';

export const SCIENCE_QUESTIONS: ScienceQuestion[] = [
  // ROOTS & STEMS
  {
    id: 'rs-1',
    category: 'Roots & Stems',
    question: 'Which part of a plant anchors it in the soil and absorbs water?',
    options: ['Leaf', 'Root', 'Petal', 'Seed'],
    correctIndex: 1,
    fact: 'Roots anchor the plant firmly and soak up water and dissolved minerals.',
  },
  {
    id: 'rs-2',
    category: 'Roots & Stems',
    question: 'Which plant part supports leaves and flowers and carries water upward?',
    options: ['Stem', 'Root cap', 'Anther', 'Ovule'],
    correctIndex: 0,
    fact: 'The stem holds the plant upright and acts as a transport highway.',
  },
  {
    id: 'rs-3',
    category: 'Roots & Stems',
    question: 'What are the tiny extensions on roots that increase water absorption?',
    options: ['Root hairs', 'Stomata', 'Sepals', 'Tendrils'],
    correctIndex: 0,
    fact: 'Root hairs create massive surface area to absorb water quickly.',
  },
  {
    id: 'rs-4',
    category: 'Roots & Stems',
    question: 'Which type of root system has one thick main root growing straight down?',
    options: ['Fibrous root', 'Taproot', 'Aerial root', 'Runner'],
    correctIndex: 1,
    fact: 'Carrots and dandelions have taproots that store food and reach deep water.',
  },
  {
    id: 'rs-5',
    category: 'Roots & Stems',
    question: 'Which root system spreads out in many thin branches near the soil surface?',
    options: ['Taproot', 'Fibrous root', 'Bulb', 'Stamen'],
    correctIndex: 1,
    fact: 'Grasses have fibrous roots that hold topsoil together tightly.',
  },
  {
    id: 'rs-6',
    category: 'Roots & Stems',
    question: 'What protects the delicate growing tip of a root as it pushes through soil?',
    options: ['Root cap', 'Sepal', 'Bark', 'Cuticle'],
    correctIndex: 0,
    fact: 'The root cap shields dividing cells at the root tip from friction.',
  },

  // LEAVES
  {
    id: 'lv-1',
    category: 'Leaves',
    question: 'Which part of the plant is the main site of photosynthesis?',
    options: ['Root', 'Leaf', 'Seed coat', 'Bark'],
    correctIndex: 1,
    fact: 'Leaves are shaped like solar panels to capture sunlight and make food.',
  },
  {
    id: 'lv-2',
    category: 'Leaves',
    question: 'What are the tiny pores on leaves that let gases in and out?',
    options: ['Stomata', 'Xylem', 'Petals', 'Nodes'],
    correctIndex: 0,
    fact: 'Stomata open to take in carbon dioxide and release oxygen and water vapor.',
  },
  {
    id: 'lv-3',
    category: 'Leaves',
    question: 'Which green pigment inside leaves absorbs light energy from the Sun?',
    options: ['Melanin', 'Chlorophyll', 'Keratin', 'Cellulose'],
    correctIndex: 1,
    fact: 'Chlorophyll captures red and blue light, giving leaves their green color.',
  },
  {
    id: 'lv-4',
    category: 'Leaves',
    question: 'What is the flat, broad green part of a leaf called?',
    options: ['Petiole', 'Leaf blade', 'Anther', 'Radicle'],
    correctIndex: 1,
    fact: 'The leaf blade (lamina) maximizes exposure to sunlight.',
  },
  {
    id: 'lv-5',
    category: 'Leaves',
    question: 'What is the thin stalk that attaches a leaf blade to the stem?',
    options: ['Petiole', 'Stigma', 'Filament', 'Calyx'],
    correctIndex: 0,
    fact: 'The petiole angles the leaf toward sunlight and carries veins into the stem.',
  },
  {
    id: 'lv-6',
    category: 'Leaves',
    question: 'What waxy outer layer on a leaf helps prevent water loss?',
    options: ['Cuticle', 'Phloem', 'Pith', 'Pollen'],
    correctIndex: 0,
    fact: 'The waxy cuticle seals moisture inside the leaf on hot days.',
  },

  // FLOWERS
  {
    id: 'fl-1',
    category: 'Flowers',
    question: 'Which colorful part of a flower attracts bees, butterflies, and birds?',
    options: ['Sepals', 'Petals', 'Roots', 'Vessels'],
    correctIndex: 1,
    fact: 'Bright petals signal pollinators with color and scent guides.',
  },
  {
    id: 'fl-2',
    category: 'Flowers',
    question: 'Which green leaf-like parts protect a flower bud before it opens?',
    options: ['Petals', 'Sepals', 'Stamens', 'Stigmas'],
    correctIndex: 1,
    fact: 'Sepals wrap around the closed bud like a protective shield.',
  },
  {
    id: 'fl-3',
    category: 'Flowers',
    question: 'What is the male reproductive part of a flower called?',
    options: ['Pistil', 'Stamen', 'Sepal', 'Ovary'],
    correctIndex: 1,
    fact: 'Each stamen consists of a pollen-making anther on top of a filament.',
  },
  {
    id: 'fl-4',
    category: 'Flowers',
    question: 'Which part of the stamen produces pollen grains?',
    options: ['Anther', 'Stigma', 'Style', 'Ovule'],
    correctIndex: 0,
    fact: 'The anther releases powdery pollen grains for pollination.',
  },
  {
    id: 'fl-5',
    category: 'Flowers',
    question: 'What is the female reproductive structure at the center of a flower?',
    options: ['Stamen', 'Pistil', 'Filament', 'Petal'],
    correctIndex: 1,
    fact: 'The pistil (carpel) includes the stigma, style, and ovary.',
  },
  {
    id: 'fl-6',
    category: 'Flowers',
    question: 'Which sticky tip of the pistil catches pollen grains?',
    options: ['Anther', 'Stigma', 'Sepal', 'Petiole'],
    correctIndex: 1,
    fact: 'The sticky stigma traps pollen brought by wind or pollinators.',
  },

  // SEEDS & FRUITS
  {
    id: 'sf-1',
    category: 'Seeds & Fruits',
    question: 'Which part of a flower swells to become a fruit after fertilization?',
    options: ['Anther', 'Ovary', 'Petal', 'Sepal'],
    correctIndex: 1,
    fact: 'The ovary ripens into a fruit that protects and helps disperse seeds.',
  },
  {
    id: 'sf-2',
    category: 'Seeds & Fruits',
    question: 'What is the tough outer covering that protects a seed?',
    options: ['Seed coat', 'Endosperm', 'Cotyledon', 'Cuticle'],
    correctIndex: 0,
    fact: 'The seed coat guards the baby plant from drying out or injury.',
  },
  {
    id: 'sf-3',
    category: 'Seeds & Fruits',
    question: 'Which part inside a seed grows into a new baby plant?',
    options: ['Embryo', 'Sepal', 'Stomata', 'Petiole'],
    correctIndex: 0,
    fact: 'The embryo contains the first tiny root (radicle) and shoot.',
  },
  {
    id: 'sf-4',
    category: 'Seeds & Fruits',
    question: 'What are the seed leaves that store food for a sprouting seedling?',
    options: ['Cotyledons', 'Lenticels', 'Anthers', 'Nodes'],
    correctIndex: 0,
    fact: 'Cotyledons supply energy until the seedling grows true green leaves.',
  },
  {
    id: 'sf-5',
    category: 'Seeds & Fruits',
    question: 'Which tiny structure inside the ovary develops into a seed?',
    options: ['Ovule', 'Filament', 'Stigma', 'Xylem'],
    correctIndex: 0,
    fact: 'Once fertilized by pollen, each ovule matures into a seed.',
  },
  {
    id: 'sf-6',
    category: 'Seeds & Fruits',
    question: 'What is the main job of a fruit in a flowering plant?',
    options: ['Absorb sunlight', 'Protect and spread seeds', 'Anchor the stem', 'Make pollen'],
    correctIndex: 1,
    fact: 'Fruits attract animals, float on water, or pop open to scatter seeds.',
  },

  // PLANT TISSUES
  {
    id: 'pt-1',
    category: 'Plant Tissues',
    question: 'Which vascular tissue carries water from roots up to the leaves?',
    options: ['Phloem', 'Xylem', 'Epidermis', 'Cortex'],
    correctIndex: 1,
    fact: 'Xylem vessels transport water and minerals upward from the roots.',
  },
  {
    id: 'pt-2',
    category: 'Plant Tissues',
    question: 'Which vascular tissue carries sugars made in leaves to the rest of the plant?',
    options: ['Xylem', 'Phloem', 'Root cap', 'Guard cell'],
    correctIndex: 1,
    fact: 'Phloem distributes sugar food both up and down the plant.',
  },
  {
    id: 'pt-3',
    category: 'Plant Tissues',
    question: 'Which specialized cells open and close each stoma on a leaf?',
    options: ['Guard cells', 'Root hairs', 'Xylem tubes', 'Pollen grains'],
    correctIndex: 0,
    fact: 'Pairs of guard cells swell or shrink to control gas exchange and water loss.',
  },
  {
    id: 'pt-4',
    category: 'Plant Tissues',
    question: 'What are the places along a stem where leaves and buds grow?',
    options: ['Nodes', 'Ovules', 'Sepals', 'Caps'],
    correctIndex: 0,
    fact: 'Stems have nodes where leaves sprout, separated by internodes.',
  },
  {
    id: 'pt-5',
    category: 'Plant Tissues',
    question: 'What tough outer layer protects the woody stem of a tree?',
    options: ['Bark', 'Petal', 'Stigma', 'Cotyledon'],
    correctIndex: 0,
    fact: 'Tree bark shields living inner tissues from insects, cold, and drying.',
  },
  {
    id: 'pt-6',
    category: 'Plant Tissues',
    question: 'What are the bundles of xylem and phloem running through a leaf called?',
    options: ['Leaf veins', 'Root hairs', 'Filaments', 'Stomata'],
    correctIndex: 0,
    fact: 'Leaf veins deliver water to leaf cells and carry away newly made sugars.',
  },
];

export function shuffleQuestions(excludeIds?: Set<string>): ScienceQuestion[] {
  const pool = excludeIds
    ? SCIENCE_QUESTIONS.filter((q) => !excludeIds.has(q.id))
    : [...SCIENCE_QUESTIONS];
  const source = pool.length > 0 ? pool : [...SCIENCE_QUESTIONS];
  for (let i = source.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [source[i], source[j]] = [source[j], source[i]];
  }
  return source;
}
