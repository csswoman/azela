export interface FoodTranslation {
  nameEs?: string;
  nameEn: string;
  servingUnitNameEs?: string;
  servingUnitNameEn?: string;
  highlightEs?: string;
  highlightEn?: string;
}

export const FOOD_TRANSLATIONS: Record<string, FoodTranslation> = {
  'pechuga-pollo': {
    nameEs: 'Pechuga de pollo (sin piel, cocida)',
    nameEn: 'Chicken breast (skinless, cooked)',
    highlightEs: 'Proteína magra por excelencia: máxima proteína con mínimas calorías.',
    highlightEn: 'The ultimate lean protein source: maximum protein with minimal calories.'
  },
  'salmon-cocinado': {
    nameEs: 'Salmón (cocinado)',
    nameEn: 'Salmon (cooked)',
    highlightEs: 'Rico en Omega-3 antiinflamatorio para recuperación muscular y articular.',
    highlightEn: 'Rich in anti-inflammatory Omega-3 fatty acids for muscle and joint recovery.'
  },
  'ternera-magra': {
    nameEs: 'Carne de res / Ternera magra (cocida)',
    nameEn: 'Lean beef / Sirloin (cooked)',
    highlightEs: 'Aporte de creatina natural y hierro hemo para rendimiento de fuerza.',
    highlightEn: 'Natural source of creatine and heme iron for strength and vitality.'
  },
  'atun-en-agua': {
    nameEs: 'Atún (en lata, al natural)',
    nameEn: 'Canned tuna in water',
    highlightEs: 'Ultra magro y práctico, ideal para llegar a la meta proteica diaria.',
    highlightEn: 'Ultra-lean and convenient, perfect for hitting your daily protein target.'
  },
  'huevo-cocido': {
    nameEs: 'Huevo entero (cocido)',
    nameEn: 'Whole egg (hard-boiled)',
    servingUnitNameEs: '2 huevos (~100g)',
    servingUnitNameEn: '2 eggs (~100g)',
    highlightEs: 'Proteína de referencia (6g por huevo grande) rica en colina y leucina.',
    highlightEn: 'Gold standard complete protein (~6g per large egg), rich in choline and leucine.'
  },
  'claras-huevo': {
    nameEs: 'Claras de huevo',
    nameEn: 'Egg whites',
    highlightEs: 'Pura proteína libre de grasa para añadir volumen al plato.',
    highlightEn: 'Pure fat-free protein to add volume and satiety to your meal.'
  },
  'camaron-gamba': {
    nameEs: 'Camarones / Gambas (cocinados)',
    nameEn: 'Shrimp / Prawns (cooked)',
    highlightEs: 'Casi 100% de sus calorías provienen de proteína pura.',
    highlightEn: 'Nearly 100% of calories come from pure lean protein.'
  },
  'bacalao': {
    nameEs: 'Bacalao (cocinado)',
    nameEn: 'Cod (cooked)',
    highlightEs: 'Pescado blanco muy digerible y ligero para la cena.',
    highlightEn: 'Light, highly digestible white fish ideal for an evening meal.'
  },
  'tofu-firme': {
    nameEs: 'Tofu firme',
    nameEn: 'Firm tofu',
    highlightEs: 'Proteína vegetal completa con isoflavonas cardioprotectoras.',
    highlightEn: 'Complete plant protein rich in heart-healthy isoflavones and calcium.'
  },
  'queso-cottage': {
    nameEs: 'Queso cottage (bajo en grasa)',
    nameEn: 'Low-fat cottage cheese',
    highlightEs: 'Rico en caseína de absorción sostenida, ideal entre comidas o noche.',
    highlightEn: 'Rich in slow-release casein protein, ideal between meals or before sleep.'
  },
  'yogur-griego': {
    nameEs: 'Yogur griego (natural, sin azúcar)',
    nameEn: 'Greek yogurt (plain, unsweetened)',
    highlightEs: 'Alta densidad proteica con probióticos para salud intestinal.',
    highlightEn: 'High protein density with gut-friendly active probiotics.'
  },
  'leche-entera': {
    nameEs: 'Leche entera',
    nameEn: 'Whole milk',
    servingUnitNameEs: '1 vaso (200ml)',
    servingUnitNameEn: '1 glass (200ml)'
  },
  'arroz-blanco': {
    nameEs: 'Arroz blanco (cocido)',
    nameEn: 'White rice (cooked)',
    highlightEs: 'Carbohidrato de rápida digestión para recargar glucógeno post-entreno.',
    highlightEn: 'Fast-digesting carbohydrate to replenish muscle glycogen after training.'
  },
  'papa-patata': {
    nameEs: 'Papa / Patata cocida',
    nameEn: 'Boiled potato',
    highlightEs: 'El alimento con mayor índice de saciedad por caloría.',
    highlightEn: 'The highest-ranking food on the satiety index per calorie.'
  },
  'camote-batata': {
    nameEs: 'Camote / Batata dulce cocida',
    nameEn: 'Sweet potato (cooked)',
    highlightEs: 'Liberación energética sostenida y alto contenido de betacarotenos.',
    highlightEn: 'Sustained energy release rich in beta-carotene and minerals.'
  },
  'avena': {
    nameEs: 'Avena (en hojuelas, sin cocer)',
    nameEn: 'Rolled oats (raw)',
    highlightEs: 'Fibra betaglucano que equilibra la glucosa y aporta saciedad prolongada.',
    highlightEn: 'Soluble beta-glucan fiber that steadies blood glucose and provides long-lasting satiety.'
  },
  'quinoa': {
    nameEs: 'Quinoa (cocida)',
    nameEn: 'Quinoa (cooked)',
    highlightEs: 'Pseudocereal sin gluten con aminoácidos esenciales y magnesio.',
    highlightEn: 'Gluten-free pseudocereal with complete essential amino acids and magnesium.'
  },
  'pasta-cocida': {
    nameEs: 'Pasta (cocida)',
    nameEn: 'Pasta (cooked)'
  },
  'pan-integral': {
    nameEs: 'Pan integral',
    nameEn: 'Whole wheat bread',
    servingUnitNameEs: '2 rebanadas (~60g)',
    servingUnitNameEn: '2 slices (~60g)'
  },
  'lentejas-cocidas': {
    nameEs: 'Lentejas (cocidas)',
    nameEn: 'Lentils (cooked)',
    highlightEs: 'Excelente combinación de carbohidratos lentos, fibra y proteína vegetal.',
    highlightEn: 'Superb combination of complex slow carbs, prebiotic fiber, and plant protein.'
  },
  'garbanzos-cocidos': {
    nameEs: 'Garbanzos (cocidos)',
    nameEn: 'Chickpeas (cooked)',
    highlightEs: 'Favorece el control insulínico y la microbiota intestinal.',
    highlightEn: 'Supports healthy insulin response and a diverse gut microbiome.'
  },
  'frijoles-negros': {
    nameEs: 'Frijoles negros / Alubias negras (cocidas)',
    nameEn: 'Black beans (cooked)'
  },
  'maiz': {
    nameEs: 'Maíz tierno / Choclo',
    nameEn: 'Sweet corn'
  },
  'cuscus': {
    nameEs: 'Cuscús (cocido)',
    nameEn: 'Couscous (cooked)'
  },
  'cebada': {
    nameEs: 'Cebada perlada',
    nameEn: 'Pearl barley'
  },
  'trigo-sarraceno': {
    nameEs: 'Trigo Sarraceno / Alforfón',
    nameEn: 'Buckwheat'
  },
  'tapioca': {
    nameEs: 'Tapioca / Fécula de mandioca',
    nameEn: 'Tapioca'
  },
  'brocoli-cocido': {
    nameEs: 'Brócoli (cocido)',
    nameEn: 'Broccoli (steamed/cooked)',
    highlightEs: 'Sulforafano antioxidante y ayuda a depurar estrógenos.',
    highlightEn: 'Antioxidant sulforaphane to aid cellular detox and estrogen clearance.'
  },
  'espinaca-cruda': {
    nameEs: 'Espinacas (crudas)',
    nameEn: 'Spinach (raw)',
    highlightEs: 'Rica en nitratos naturales para flujo sanguíneo y oxigenación celular.',
    highlightEn: 'Rich in natural dietary nitrates for blood flow and cellular oxygenation.'
  },
  'zanahoria': {
    nameEs: 'Zanahoria',
    nameEn: 'Carrot'
  },
  'tomate': {
    nameEs: 'Tomate',
    nameEn: 'Tomato',
    highlightEs: 'Licopeno protector y alto aporte de hidratación celular.',
    highlightEn: 'Lycopene powerhouse providing high cellular hydration and antioxidant defense.'
  },
  'pepino': {
    nameEs: 'Pepino',
    nameEn: 'Cucumber',
    highlightEs: '96% de agua: hidratación pura con prácticamente cero calorías.',
    highlightEn: '96% water content: pure hydration with virtually zero calories.'
  },
  'lechuga': {
    nameEs: 'Lechuga',
    nameEn: 'Lettuce'
  },
  'coliflor': {
    nameEs: 'Coliflor',
    nameEn: 'Cauliflower'
  },
  'calabacin': {
    nameEs: 'Calabacín / Zucchini',
    nameEn: 'Zucchini / Courgette'
  },
  'berenjena': {
    nameEs: 'Berenjena',
    nameEn: 'Eggplant / Aubergine'
  },
  'pimiento-rojo': {
    nameEs: 'Pimiento rojo',
    nameEn: 'Red bell pepper',
    highlightEs: 'Más vitamina C que una naranja: estimula la síntesis de colágeno.',
    highlightEn: 'More vitamin C than an orange: stimulates natural collagen synthesis.'
  },
  'cebolla': {
    nameEs: 'Cebolla',
    nameEn: 'Onion'
  },
  'ajo': {
    nameEs: 'Ajo',
    nameEn: 'Garlic'
  },
  'rucula': {
    nameEs: 'Rúcula',
    nameEn: 'Arugula / Rocket'
  },
  'repollo': {
    nameEs: 'Repollo / Col',
    nameEn: 'Cabbage'
  },
  'platano-banana': {
    nameEs: 'Plátano / Banana',
    nameEn: 'Banana',
    servingUnitNameEs: '1 plátano mediano (~110g)',
    servingUnitNameEn: '1 medium banana (~110g)',
    highlightEs: 'Rico en potasio para balance hidroelectrolítico y evitar calambres.',
    highlightEn: 'Potassium-rich to balance electrolytes and prevent muscle cramping.'
  },
  'manzana': {
    nameEs: 'Manzana',
    nameEn: 'Apple',
    servingUnitNameEs: '1 manzana mediana (~150g)',
    servingUnitNameEn: '1 medium apple (~150g)'
  },
  'fresa': {
    nameEs: 'Fresas',
    nameEn: 'Strawberries',
    highlightEs: 'Bajo índice glucémico e ideal para déficit calórico con volumen.',
    highlightEn: 'Low glycemic index and ideal for high-volume, low-calorie snacking.'
  },
  'arandanos': {
    nameEs: 'Arándanos',
    nameEn: 'Blueberries',
    highlightEs: 'Polifenoles antiinflamatorios que aceleran la recuperación.',
    highlightEn: 'Anti-inflammatory anthocyanins that accelerate muscle recovery.'
  },
  'frambuesa': {
    nameEs: 'Frambuesas',
    nameEn: 'Raspberries'
  },
  'sandia': {
    nameEs: 'Sandía',
    nameEn: 'Watermelon',
    highlightEs: 'Citrulina natural que ayuda a reducir el dolor muscular post-entreno.',
    highlightEn: 'Natural L-citrulline that reduces delayed-onset muscle soreness.'
  },
  'kiwi': {
    nameEs: 'Kiwi',
    nameEn: 'Kiwi'
  },
  'pina': {
    nameEs: 'Piña',
    nameEn: 'Pineapple',
    highlightEs: 'Bromelina para favorecer la digestión y absorción de proteínas.',
    highlightEn: 'Bromelain enzyme that aids digestion and optimal protein absorption.'
  },
  'uva': {
    nameEs: 'Uva',
    nameEn: 'Grapes'
  },
  'mango': {
    nameEs: 'Mango',
    nameEn: 'Mango'
  },
  'pera': {
    nameEs: 'Pera',
    nameEn: 'Pear'
  },
  'naranja': {
    nameEs: 'Naranja',
    nameEn: 'Orange'
  },
  'aguacate': {
    nameEs: 'Aguacate / Palta',
    nameEn: 'Avocado',
    highlightEs: 'Grasas monoinsaturadas esenciales para la producción hormonal femenina.',
    highlightEn: 'Heart-healthy monounsaturated fats essential for female hormone balance.'
  },
  'almendras': {
    nameEs: 'Almendras',
    nameEn: 'Almonds',
    highlightEs: '21g de proteína y alto contenido de magnesio y vitamina E.',
    highlightEn: '21g protein per 100g with high levels of magnesium and vitamin E.'
  },
  'nueces': {
    nameEs: 'Nueces',
    nameEn: 'Walnuts',
    highlightEs: 'Ácido alfa-linolénico vegetal protector del sistema nervioso.',
    highlightEn: 'Plant-based alpha-linolenic acid (ALA) protecting brain and nervous system health.'
  },
  'avellanas': {
    nameEs: 'Avellanas',
    nameEn: 'Hazelnuts'
  },
  'anacardos': {
    nameEs: 'Anacardo / Castaña de Cajú',
    nameEn: 'Cashews'
  },
  'cacahuetes': {
    nameEs: 'Cacahuetes / Maní',
    nameEn: 'Peanuts',
    highlightEs: 'Alta densidad proteica (25g/100g) y gran poder saciante.',
    highlightEn: 'High protein density (25g/100g) and powerful natural satiety.'
  },
  'mantequilla-cacahuete': {
    nameEs: 'Mantequilla de cacahuete (100% natural)',
    nameEn: 'Peanut butter (100% natural)',
    servingUnitNameEs: '1 cucharada colmada (~20g)',
    servingUnitNameEn: '1 heaping tablespoon (~20g)'
  },
  'semillas-chia': {
    nameEs: 'Semillas de Chía',
    nameEn: 'Chia seeds',
    highlightEs: 'Fibra soluble mucilaginosa y Omega-3 vegetal concentrado.',
    highlightEn: 'Mucilaginous soluble prebiotic fiber and concentrated plant Omega-3.'
  },
  'semillas-girasol': {
    nameEs: 'Semillas de Girasol',
    nameEn: 'Sunflower seeds'
  },
  'aceitunas': {
    nameEs: 'Aceitunas',
    nameEn: 'Olives'
  },
  'aceite-oliva': {
    nameEs: 'Aceite de oliva virgen extra',
    nameEn: 'Extra virgin olive oil',
    servingUnitNameEs: '1 cucharada sopera (~10g)',
    servingUnitNameEn: '1 tablespoon (~10g)',
    highlightEs: 'Grasa antiinflamatoria número uno para aderezar tus platos.',
    highlightEn: 'The gold standard anti-inflammatory healthy fat for dressing your meals.'
  },
  'queso-cheddar': {
    nameEs: 'Queso Cheddar',
    nameEn: 'Cheddar cheese'
  },
  'coco': {
    nameEs: 'Coco rallado / pulpa',
    nameEn: 'Grated coconut / fresh coconut'
  },
  'limon': {
    nameEs: 'Limón / Zumo de limón',
    nameEn: 'Lemon / Lime juice',
    highlightEs: 'Rico en vitamina C y antioxidantes cítricos para favorecer la digestión y asimilación de hierro.',
    highlightEn: 'Rich in vitamin C and citrus antioxidants to boost non-heme iron absorption.'
  },
  'miel': {
    nameEs: 'Miel / Miel de abeja',
    nameEn: 'Raw honey',
    highlightEs: 'Endulzante natural con propiedades antimicrobianas y prebióticas.',
    highlightEn: 'Natural unrefined sweetener with antimicrobial and prebiotic enzymes.'
  },
  'canela': {
    nameEs: 'Canela / Canela en polvo',
    nameEn: 'Cinnamon / Ground cinnamon',
    highlightEs: 'Excelente apoyo para la sensibilidad a la insulina y regulación de la glucosa en sangre.',
    highlightEn: 'Excellent ally for insulin sensitivity and healthy post-meal blood sugar levels.'
  },
  'azucar': {
    nameEs: 'Azúcar / Azúcar moreno / Panela',
    nameEn: 'Sugar / Brown sugar / Panela'
  },
  'cilantro': {
    nameEs: 'Cilantro fresco',
    nameEn: 'Fresh cilantro / coriander',
    highlightEs: 'Hierba desintoxicante natural rica en flavonoides y frescura digestiva.',
    highlightEn: 'Natural detoxifying herb rich in protective flavonoids and digestive freshness.'
  },
  'perejil': {
    nameEs: 'Perejil fresco',
    nameEn: 'Fresh parsley',
    highlightEs: 'Dosis concentrada de vitamina K, vitamina C y apoyo diurético natural.',
    highlightEn: 'Concentrated dose of vitamin K, vitamin C, and gentle fluid balance support.'
  },
  'menta': {
    nameEs: 'Menta / Hierbabuena',
    nameEn: 'Fresh mint / spearmint',
    highlightEs: 'Calmante gástrico natural y frescura revitalizante.',
    highlightEn: 'Natural digestive soother providing clean, revitalizing freshness.'
  },
  'mantequilla': {
    nameEs: 'Mantequilla / Ghee',
    nameEn: 'Butter / Ghee',
    highlightEs: 'Grasa tradicional rica en ácido butírico beneficioso para la barrera intestinal.',
    highlightEn: 'Traditional culinary fat rich in butyric acid supporting intestinal lining health.'
  },
  'remolacha': {
    nameEs: 'Remolacha / Betabel',
    nameEn: 'Beetroot',
    highlightEs: 'Potente aporte de betalaínas antiinflamatorias y nitratos pro-circulatorios.',
    highlightEn: 'Potent supply of anti-inflammatory betalains and nitric-oxide-boosting nitrates.'
  },
  'arvejas': {
    nameEs: 'Arvejas / Guisantes',
    nameEn: 'Green peas',
    highlightEs: 'Excelente equilibrio vegetal entre proteína, fibra saciante e hidratos lentos.',
    highlightEn: 'Excellent plant balance of protein, satiating fiber, and slow carbohydrates.'
  },
  'comino': {
    nameEs: 'Comino / Comino molido',
    nameEn: 'Cumin / Ground cumin',
    highlightEs: 'Especia carminativa clave que estimula la secreción de enzimas digestivas.',
    highlightEn: 'Carminative spice that stimulates the secretion of pancreatic digestive enzymes.'
  },
  'polvo-hornear': {
    nameEs: 'Polvo de hornear / Levadura química',
    nameEn: 'Baking powder'
  },
  'pechuga-pavo': {
    nameEs: 'Pechuga de pavo (cocida / asada)',
    nameEn: 'Turkey breast (roasted / cooked)',
    highlightEs: 'Proteína ultra magra con triptófano, favorece la síntesis de serotonina y descanso nocturno.',
    highlightEn: 'Ultra-lean protein rich in tryptophan, promoting natural serotonin synthesis and deep sleep.'
  },
  'proteina-suero': {
    nameEs: 'Proteína en polvo (Whey / Aislado)',
    nameEn: 'Protein powder (Whey / Plant isolate)',
    servingUnitNameEs: '1 scoop / cacito (~30g)',
    servingUnitNameEn: '1 scoop (~30g)',
    highlightEs: 'Máxima concentración proteica y leucina por porción para estimular síntesis muscular rápida.',
    highlightEn: 'Highest protein and leucine concentration per serving to trigger rapid muscle synthesis.'
  },
  'edamame': {
    nameEs: 'Edamame (habas de soja cocidas)',
    nameEn: 'Edamame (steamed young soybeans)',
    highlightEs: 'Proteína vegetal completa rica en isoflavonas y folato para regular el eje hormonal.',
    highlightEn: 'Complete plant protein rich in beneficial isoflavones and folate for hormone health.'
  },
  'tempeh': {
    nameEs: 'Tempeh (fermentado)',
    nameEn: 'Tempeh (fermented soy)',
    highlightEs: 'Superalimento fermentado probiótico: alta biodisponibilidad de aminoácidos y fácil digestión.',
    highlightEn: 'Probiotic fermented superfood with superior amino acid bioavailability and easy digestion.'
  },
  'esparragos': {
    nameEs: 'Espárragos verdes',
    nameEn: 'Green asparagus',
    highlightEs: 'Efecto diurético natural rico en asparagina, potasio y glutatión protector celular.',
    highlightEn: 'Natural diuretic loaded with asparagine, potassium, and protective glutathione.'
  },
  'champinones': {
    nameEs: 'Champiñones / Setas',
    nameEn: 'Mushrooms (cremini / button)',
    highlightEs: 'Ricos en beta-glucanos inmunomoduladores y selenio con mínimas calorías.',
    highlightEn: 'Rich in immunomodulating beta-glucans and antioxidant selenium with minimal calories.'
  },
  'kale': {
    nameEs: 'Col rizada / Kale',
    nameEn: 'Kale (curly green)',
    highlightEs: 'Súper antioxidante con vitamina K, calcio biodisponible y apoyo al metabolismo hepático.',
    highlightEn: 'Antioxidant super-green packed with vitamin K, bioavailable calcium, and liver detox support.'
  },
  'semillas-lino': {
    nameEs: 'Semillas de lino / Linaza (molida)',
    nameEn: 'Flaxseeds (ground linaza)',
    servingUnitNameEs: '1 cucharada sopera (~10g)',
    servingUnitNameEn: '1 tablespoon (~10g)',
    highlightEs: 'Pilar del Seed Cycling: lignanos vegetales que modulan y equilibran los estrógenos.',
    highlightEn: 'Seed cycling staple: plant lignans that safely modulate and balance estrogen levels.'
  },
  'semillas-calabaza': {
    nameEs: 'Semillas de calabaza / Pepitas',
    nameEn: 'Pumpkin seeds (pepitas)',
    servingUnitNameEs: '1 cucharada sopera (~15g)',
    servingUnitNameEn: '1 tablespoon (~15g)',
    highlightEs: 'Bomba de zinc y magnesio para la fase lútea, favorece la progesterona y frena andrógenos.',
    highlightEn: 'Zinc and magnesium powerhouse for the luteal phase, boosting progesterone and curbing androgens.'
  },
  'cacao-nibs': {
    nameEs: 'Cacao puro 100% / Nibs de cacao',
    nameEn: 'Pure 100% cacao / Cacao nibs',
    servingUnitNameEs: '1 cucharada (~10g)',
    servingUnitNameEn: '1 tablespoon (~10g)',
    highlightEs: 'Magnesio concentrado y teobromina para saciar antojos dulces premenstruales sin azúcar.',
    highlightEn: 'Concentrated magnesium and theobromine to calm premenstrual sweet cravings with zero sugar.'
  },
  'jengibre': {
    nameEs: 'Jengibre fresco / en polvo',
    nameEn: 'Fresh ginger root / ground ginger',
    highlightEs: 'Gingeroles antiinflamatorios probados para aliviar cólicos menstruales y mejorar sensibilidad a insulina.',
    highlightEn: 'Anti-inflammatory gingerols shown to soothe menstrual cramps and improve insulin sensitivity.'
  },
  'curcuma': {
    nameEs: 'Cúrcuma / Cúrcuma en polvo',
    nameEn: 'Turmeric / Ground turmeric',
    highlightEs: 'Curcumina antiinflamatoria de espectro amplio para reducir marcadores inflamatorios en PMOS.',
    highlightEn: 'Broad-spectrum anti-inflammatory curcumin helping reduce systemic inflammatory markers in PMOS.'
  }
};
