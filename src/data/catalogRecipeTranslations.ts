import catalogData from './catalogRecipes.json';

const catalog = catalogData as any[];

// Map of translations and accent/Spanish spelling polish
// Key: original title (or key pattern)
export const RECIPE_TRANSLATIONS: Record<string, {
  titleEs?: string;
  descriptionEs?: string;
  titleEn: string;
  descriptionEn: string;
}> = {
  "Pasta con Calabacin y Huevos": {
    titleEs: "Pasta con Calabacín y Huevos",
    descriptionEs: "Pasta ligera con calabacín en tiras finas y tortilla de huevo cortada en rodajas, con opción de salsa fría o picante.",
    titleEn: "Zucchini & Egg Pasta",
    descriptionEn: "Light pasta with finely sliced zucchini ribbon noodles and sliced egg omelet, served with your choice of cold or spicy dressing."
  },
  "Noquis de Calabaza": {
    titleEs: "Ñoquis de Calabaza",
    descriptionEs: "Ñoquis caseros hechos con puré de calabaza, huevo y harina, servidos con tu salsa favorita.",
    titleEn: "Pumpkin Gnocchi",
    descriptionEn: "Homemade tender gnocchi made with pumpkin purée, egg, and flour, served with your favorite sauce."
  },
  "Pastel de Frijoles (Bunuelos)": {
    titleEs: "Pastel de Frijoles (Buñuelos)",
    descriptionEs: "Buñuelos de frijoles blancos con zanahoria rallada. Se pueden hacer en sartén, horneados o fritos.",
    titleEn: "White Bean Fritters",
    descriptionEn: "Savory white bean fritters with grated carrots. Can be pan-seared, baked, or air-fried."
  },
  "Pastel de Remolacha": {
    titleEs: "Pastel de Remolacha",
    descriptionEs: "Bizcocho dulce de remolacha con cobertura de chocolate.",
    titleEn: "Beetroot Chocolate Cake",
    descriptionEn: "Moist sweet beetroot cake finished with a luscious dark chocolate glaze."
  },
  "Zumo de Cascara de Fruta": {
    titleEs: "Zumo de Cáscara de Fruta",
    descriptionEs: "Jugo nutritivo elaborado con cáscaras de frutas variadas. Rico en Vitaminas C y B1, Potasio, Fósforo, Calcio y Magnesio.",
    titleEn: "Citrus & Fruit Peel Juice",
    descriptionEn: "Nutrient-packed juice crafted from assorted fruit peels. Rich in vitamins C, B1, potassium, phosphorus, calcium, and magnesium."
  },
  "Jugo de Naranja, Hinojo y Menta": {
    titleEs: "Jugo de Naranja, Hinojo y Menta",
    descriptionEs: "Jugo refrescante con naranja, hinojo y menta.",
    titleEn: "Orange, Fennel & Mint Juice",
    descriptionEn: "Crisp and invigorating fresh juice blending sweet orange, digestive fennel, and cooling mint."
  },
  "Pastel de Frijoles (Dulce)": {
    titleEs: "Pastel de Frijoles (Dulce)",
    descriptionEs: "Bizcocho dulce hecho con frijoles cocidos licuados.",
    titleEn: "Sweet Bean Sponge Cake",
    descriptionEn: "Nutritious and tender sweet cake naturally sweetened, made with smooth puréed cooked beans."
  },
  "Pastel de Avena": {
    titleEs: "Pastel de Avena",
    descriptionEs: "Bizcocho sencillo de avena con opción de cobertura de chocolate.",
    titleEn: "Oatmeal Cake",
    descriptionEn: "Simple high-fiber whole oat sponge cake with an optional melted dark chocolate glaze."
  },
  "Albondigas en Salsa de Papaya": {
    titleEs: "Albóndigas en Salsa de Papaya",
    descriptionEs: "Albóndigas de carne picada con una salsa cremosa de papaya.",
    titleEn: "Meatballs in Papaya Sauce",
    descriptionEn: "Juicy lean minced beef meatballs gently simmered in a creamy, tangy tropical papaya sauce."
  },
  "Arroz Verde": {
    titleEs: "Arroz Verde",
    descriptionEs: "Arroz salteado con verduras de hoja verde: tallos de berro, perejil y hojas de zanahoria.",
    titleEn: "Garden Green Rice",
    descriptionEn: "Fragrant rice tossed with vibrant sautéed leafy greens, watercress stems, fresh parsley, and tender carrot tops."
  },
  "Crema de Naranja y Zanahoria": {
    titleEs: "Crema de Naranja y Zanahoria",
    descriptionEs: "Crema dulce de naranja y zanahoria, ideal como relleno para tartas.",
    titleEn: "Orange & Carrot Sweet Cream",
    descriptionEn: "Silky citrus and carrot sweet cream, ideal as a light pastry filling or fruit dip."
  },
  "Pastel de Naranja con Cascara": {
    titleEs: "Pastel de Naranja con Cáscara",
    descriptionEs: "Bizcocho de naranja preparado con naranjas enteras (con cáscara).",
    titleEn: "Whole Orange Cake",
    descriptionEn: "Aromatic and moist citrus cake prepared using whole fresh oranges including the nutrient-dense peel."
  },
  "Galletas de Hojas, Tallos o Cascaras de Vegetales": {
    titleEs: "Galletas de Hojas, Tallos o Cáscaras de Vegetales",
    descriptionEs: "Galletas saladas hechas con hojas, tallos o cáscaras de vegetales.",
    titleEn: "Zero-Waste Veggie Stem Crackers",
    descriptionEn: "Crispy savory homemade crackers baked with tender leafy greens, vegetable stems, and peels."
  },
  "Receta con Pan Duro (Version Dulce)": {
    titleEs: "Pudín Dulce de Pan con Manzana",
    descriptionEs: "Aprovechamiento de pan duro en un pudín dulce con manzana y pasas.",
    titleEn: "Sweet Bread & Apple Pudding",
    descriptionEn: "Comforting zero-waste bread pudding baked with tender apples, sweet raisins, and warm spices."
  },
  "Receta con Pan Duro (Version Salada)": {
    titleEs: "Cazuela Salada de Pan con Tomate y Queso",
    descriptionEs: "Aprovechamiento de pan duro en un plato salado con tomate, cebolla y queso.",
    titleEn: "Savory Tomato, Onion & Cheese Bake",
    descriptionEn: "Rustic Italian-style savory bake with wholesome bread, ripe tomatoes, sweet caramelized onions, and melted cheese."
  },
  "Panqueque de Arroz (Salado)": {
    titleEs: "Panqueque Salado de Arroz",
    descriptionEs: "Panqueques salados hechos con arroz blanco sobrante.",
    titleEn: "Savory Rice Pancakes",
    descriptionEn: "Golden, crispy savory pancakes made from leftover cooked rice, eggs, and herbs."
  },
  "Arroz Dulce con Especias": {
    titleEs: "Arroz Dulce con Especias",
    descriptionEs: "Arroz cremoso dulce con canela, clavo, jengibre, nuez moscada y cúrcuma.",
    titleEn: "Spiced Sweet Rice Pudding",
    descriptionEn: "Creamy warming sweet rice gently simmered with cinnamon, cloves, ginger, nutmeg, and anti-inflammatory turmeric."
  },
  "Pastel Rico en Vitaminas (con Cascaras)": {
    titleEs: "Pastel Multivitamínico con Chía y Linaza",
    descriptionEs: "Bizcocho nutritivo hecho con naranjas, remolacha, zanahorias con cáscara, chía y linaza.",
    titleEn: "Nutrient-Dense Root & Citrus Cake",
    descriptionEn: "Wholesome vitamin-packed cake prepared with whole citrus, beets, fresh carrots, chia, and flaxseeds."
  },
  "Ensalada de Cascaras Sobrantes": {
    titleEs: "Ensalada Tibia de Vegetales y Cáscaras",
    descriptionEs: "Ensalada ligera hecha con cáscaras de calabaza, berenjena y chayote.",
    titleEn: "Zero-Waste Warm Veggie Salad",
    descriptionEn: "Light, fiber-rich warm salad crafted with tender sautéed squash, eggplant, and chayote peels."
  },
  "Solterito Arequipeno": {
    titleEs: "Solterito Arequipeño",
    descriptionEs: "Ensalada fría arequipeña con habas, choclo, queso fresco, aceitunas y rocoto.",
    titleEn: "Arequipa-Style Fava & Corn Salad (Solterito)",
    descriptionEn: "Traditional Peruvian cold salad packed with tender fava beans, sweet corn, fresh Andean cheese, olives, and a touch of rocoto."
  },
  "Pastel de Aguacate": {
    titleEs: "Pastel de Aguacate",
    descriptionEs: "Bizcocho húmedo de aguacate con leche de coco y semillas de chía.",
    titleEn: "Avocado & Coconut Loaf",
    descriptionEn: "Moist, heart-healthy loaf cake made with creamy ripe avocado, coconut milk, and chia seeds."
  },
  "Panqueque Super Facil": {
    titleEs: "Panqueques Rápidos de Maíz y Zanahoria",
    descriptionEs: "Panqueques rápidos con zanahoria, harina de maíz y leche de coco.",
    titleEn: "Golden Corn & Carrot Pancakes",
    descriptionEn: "Quick and fluffy golden pancakes made with sweet carrot, corn flour, and rich coconut milk."
  },
  "Pastel de Calabacin y Remolacha": {
    titleEs: "Pastel de Calabacín y Remolacha con Cacao",
    descriptionEs: "Bizcocho saludable de calabacín y remolacha con cacao.",
    titleEn: "Zucchini, Beet & Cacao Loaf",
    descriptionEn: "Naturally moist chocolate sponge loaf packed with grated zucchini, sweet beets, and antioxidant-rich pure cacao."
  },
  "Yuquitas Fritas": {
    titleEs: "Yuquitas Fritas Saludables",
    descriptionEs: "Bastones de yuca crujientes por fuera y suaves por dentro, clásico acompañamiento peruano.",
    titleEn: "Crispy Golden Cassava Sticks",
    descriptionEn: "Classic Peruvian tender cassava batons, golden and crisp on the outside, fluffy inside."
  },
  "Pastel de Verduras": {
    titleEs: "Pastel Salado de Verduras",
    descriptionEs: "Bizcocho salado con mezcla de verduras cocidas y picadas finamente.",
    titleEn: "Savory Vegetable Loaf",
    descriptionEn: "Nutritious oven-baked vegetable loaf loaded with colorful diced garden vegetables and eggs."
  },
  "Tortilla de Verduras": {
    titleEs: "Tortilla de Verduras",
    descriptionEs: "Tortilla jugosa de huevo con papa, arvejas y pimiento. Ideal para almuerzo rápido o cena ligera.",
    titleEn: "Garden Vegetable Frittata / Omelette",
    descriptionEn: "Juicy high-protein Spanish-style omelette with potatoes, sweet peas, and bell peppers. Ideal for a quick lunch or light dinner."
  },
  "Tallarines Verdes con Pollo": {
    titleEs: "Tallarines Verdes con Pollo",
    descriptionEs: "Pasta peruana en salsa verde de albahaca y espinaca con pollo a la plancha. Clásico de la cocina criolla.",
    titleEn: "Peruvian Green Pesto Pasta with Chicken",
    descriptionEn: "Classic Peruvian pasta tossed in a creamy basil and spinach sauce, served with grilled seasoned chicken breast."
  },
  "Compota de Entrecascara de Naranja": {
    titleEs: "Compota de Cáscara de Naranja",
    descriptionEs: "Compota dulce hecha con la parte blanca de la cáscara de naranja.",
    titleEn: "Candied Citrus Peel Compote",
    descriptionEn: "Sweet artisanal compote prepared by tenderizing citrus albedo in aromatic spices and raw honey."
  },
  "Tamal de Pollo": {
    titleEs: "Tamal Criollo de Pollo",
    descriptionEs: "Tamal peruano de masa de maíz relleno de pollo, aceitunas y huevo, envuelto en hoja de plátano.",
    titleEn: "Traditional Peruvian Chicken Tamale",
    descriptionEn: "Savory steamed corn dough wrapped in banana leaves, stuffed with seasoned chicken, black olives, and hard-boiled egg."
  },
  "Trufa de Platano y Chocolate": {
    titleEs: "Trufas de Plátano y Cacao Puro",
    descriptionEs: "Trufas saludables de plátano con cacao al 70% y canela.",
    titleEn: "Banana & Dark Chocolate Protein Truffles",
    descriptionEn: "Wholesome 3-ingredient dessert truffles crafted with ripe bananas, 70% dark cacao, and warming cinnamon."
  },
  "Aguadito de Pollo": {
    titleEs: "Aguadito de Pollo Criollo",
    descriptionEs: "Sopa espesa peruana de pollo con arroz, cilantro y verduras. Reconfortante y nutritiva.",
    titleEn: "Peruvian Hearty Cilantro Chicken Soup (Aguadito)",
    descriptionEn: "Iconic Peruvian warming chicken soup enriched with fragrant cilantro purée, rice, sweet corn, and vegetables."
  },
  "Croqueta de Camote y Pollo": {
    titleEs: "Croquetas de Camote y Pollo al Horno",
    descriptionEs: "Croquetas horneadas de camote y pollo.",
    titleEn: "Baked Sweet Potato & Chicken Croquettes",
    descriptionEn: "Oven-baked crispy croquettes combining creamy sweet potato and lean shredded chicken breast."
  },
  "Albondigas de Pollo y Queso con Verduras": {
    titleEs: "Albóndigas de Pollo, Queso y Verduras",
    descriptionEs: "Albóndigas horneadas con pollo, queso y verduras ralladas.",
    titleEn: "Chicken, Cheese & Veggie Meatballs",
    descriptionEn: "Tender oven-baked chicken meatballs loaded with light cheese, grated zucchini, and sweet carrots."
  },
  "Salsa Criolla": {
    titleEs: "Salsa Criolla Peruana",
    descriptionEs: "Clásica guarnición peruana de cebolla roja, tomate y ají marinada en limón. Ideal para carnes y ceviches.",
    titleEn: "Peruvian Lime & Red Onion Relish (Salsa Criolla)",
    descriptionEn: "Crisp and zesty Peruvian relish with thinly sliced red onions, fresh lime juice, cilantro, and chili."
  },
  "Saltado de Verduras": {
    titleEs: "Saltado de Verduras al Wok",
    descriptionEs: "Salteado peruano de verduras al wok con sillao, ideal como acompañamiento o plato ligero.",
    titleEn: "Peruvian Wok-Seared Vegetable Stir-Fry",
    descriptionEn: "High-heat stir-fried bell peppers, onions, tomatoes, and greens seasoned with tamari and Peruvian spices."
  },
  "Helado de Platano": {
    titleEs: "Helado Saludable de Plátano",
    descriptionEs: "Helado saludable de solo 3 ingredientes.",
    titleEn: "Creamy 3-Ingredient Banana Nice Cream",
    descriptionEn: "Naturally sweet and creamy guilt-free soft serve made with blended frozen bananas, pure vanilla, and plant milk."
  },
  "Chifles": {
    titleEs: "Chifles de Plátano Verde",
    descriptionEs: "Chips crujientes de plátano verde fritos, snack clásico peruano.",
    titleEn: "Crispy Green Plantain Chips (Chifles)",
    descriptionEn: "Crunchy, thinly sliced green plantain chips lightly tossed with fine sea salt."
  },
  "Pollo Fragante": {
    titleEs: "Pollo Aromático al Horno con Vegetales",
    descriptionEs: "Muslos de pollo deshuesados marinados en condimento aromático con verduras al horno.",
    titleEn: "Herb-Roasted Fragrant Chicken & Vegetables",
    descriptionEn: "Juicy chicken thighs roasted with aromatic rosemary, garlic, and colorful seasoned seasonal vegetables."
  },
  "Tomates Asados para Salsa Rustica": {
    titleEs: "Tomates Asados para Salsa Rústica",
    descriptionEs: "Tomates asados lentamente al horno para hacer una salsa rústica.",
    titleEn: "Slow-Roasted Tomato Rustic Base",
    descriptionEn: "Sweet, caramelized slow-roasted tomatoes with garlic and olive oil, perfect for pasta or toast."
  },
  "Pan con Chicharron": {
    titleEs: "Pan con Chicharrón y Camote",
    descriptionEs: "Sándwich peruano de cerdo crujiente con camote dorado y salsa criolla en pan crujiente.",
    titleEn: "Peruvian Pork, Sweet Potato & Onion Sandwich",
    descriptionEn: "Iconic Peruvian sandwich with tender crisp pork, sweet roasted sweet potato slices, and tangy lime-marinated red onions."
  },
  "Lomo Saltado": {
    titleEs: "Lomo Saltado Tradicional",
    descriptionEs: "Clásico plato peruano de lomo fino salteado con cebolla, tomate y ají amarillo, acompañado de papas doradas y arroz.",
    titleEn: "Peruvian Beef Stir-Fry (Lomo Saltado)",
    descriptionEn: "Flash-seared tenderloin strips stir-fried with crisp red onions, juicy tomatoes, ají amarillo, served with golden potatoes and rice."
  },
  "Aji de Gallina": {
    titleEs: "Ají de Gallina",
    descriptionEs: "Cremosa preparación peruana de pollo desmenuzado en salsa de ají amarillo con pecanas y queso, servido con papa amarilla y arroz.",
    titleEn: "Creamy Peruvian Chicken in Yellow Pepper Sauce",
    descriptionEn: "Classic comfort dish featuring shredded chicken in a silky, mildly spiced ají amarillo and pecan cream sauce."
  },
  "Arroz con Pollo": {
    titleEs: "Arroz con Pollo Criollo",
    descriptionEs: "Arroz verde peruano cocinado con pollo, cilantro, ají amarillo y verduras. Plato emblemático de la cocina criolla.",
    titleEn: "Peruvian Cilantro & Chicken Rice",
    descriptionEn: "Fragrant rice simmered with tender chicken, dark beer, fragrant cilantro puree, sweet peas, and carrots."
  },
  "Papa a la Huancaina": {
    titleEs: "Papa a la Huancaína",
    descriptionEs: "Entrada clásica peruana de papas amarillas bañadas en cremosa salsa de ají amarillo con queso fresco y leche.",
    titleEn: "Peruvian Potatoes in Creamy Huancaína Sauce",
    descriptionEn: "Golden steamed potatoes smothered in a rich, velvety cheese sauce spiced with mild Peruvian ají amarillo."
  },
  "Causa Limena": {
    titleEs: "Causa Limeña Clásica",
    descriptionEs: "Plato frío peruano de papa amarilla prensada con limón y ají, rellena de pollo o atún con mayonesa ligera y palta.",
    titleEn: "Layered Potato Terrine with Chicken & Avocado (Causa)",
    descriptionEn: "Chilled whipped yellow potato infused with lime and yellow chili, layered with shredded chicken, light dressing, and fresh avocado."
  },
  "Seco de Pollo": {
    titleEs: "Seco de Pollo con Arvejas y Zanahoria",
    descriptionEs: "Guiso peruano de pollo en salsa verde de cilantro y espinaca, con papas y zanahoria. Plato reconfortante y nutritivo.",
    titleEn: "Peruvian Braised Cilantro Chicken Stew",
    descriptionEn: "Comforting slow-braised chicken stew simmered in rich cilantro and chicha de jora sauce with tender potatoes and peas."
  },
  "Mazamorra Morada": {
    titleEs: "Mazamorra Morada",
    descriptionEs: "Postre tradicional peruano a base de maíz morado con frutas, canela y clavo. Dulce, reconfortante y bajo en grasa.",
    titleEn: "Peruvian Purple Corn & Spiced Fruit Pudding",
    descriptionEn: "Antioxidant-rich traditional warm pudding made from purple corn reduction, dried fruits, pineapple, and cinnamon."
  },
  "Avena con Platano y Canela": {
    titleEs: "Avena con Plátano y Canela",
    descriptionEs: "Desayuno clásico fitness: avena cocida con plátano, canela y miel. Alto en fibra y energía para entrenar.",
    titleEn: "Warm Banana & Cinnamon Oatmeal",
    descriptionEn: "Classic wholesome breakfast bowl with warm rolled oats, sweet sliced banana, honey, and cinnamon."
  },
  "Huevos Revueltos con Tomate y Cebolla": {
    titleEs: "Huevos Revueltos con Tomate y Cebolla",
    descriptionEs: "Desayuno alto en proteína con huevos revueltos, tomate y cebolla. Rápido y nutritivo.",
    titleEn: "Scrambled Eggs with Tomato & Onion",
    descriptionEn: "Protein-packed quick breakfast featuring soft scrambled farm eggs sautéed with fresh tomatoes and sweet onions."
  },
  "Pan con Palta y Huevo": {
    titleEs: "Tostada con Palta y Huevo",
    descriptionEs: "Tostada con palta y huevo frito, desayuno peruano moderno rico en grasas saludables y proteína.",
    titleEn: "Avocado & Egg Toast",
    descriptionEn: "Crisp toasted bread topped with mashed creamy avocado, sea salt, and a perfectly cooked farm egg."
  },
  "Batido Proteico de Platano y Avena": {
    titleEs: "Batido Proteico de Plátano y Avena",
    descriptionEs: "Smoothie energético con plátano, avena, leche y mantequilla de maní. Perfecto antes de entrenar.",
    titleEn: "Banana, Oat & Peanut Butter Protein Shake",
    descriptionEn: "High-protein power shake blending ripe banana, rolled oats, whey or plant protein, and natural peanut butter."
  },
  "Tortilla de Espinaca y Queso": {
    titleEs: "Tortilla de Espinaca y Queso Fresco",
    descriptionEs: "Tortilla francesa rellena de espinaca y queso fresco. Alta en proteína y baja en carbohidratos.",
    titleEn: "Spinach & Fresh Cheese Omelette",
    descriptionEn: "Fluffy low-carb omelette packed with sautéed baby spinach and melted wholesome fresh cheese."
  },
  "Quinua con Leche y Frutas": {
    titleEs: "Quinua Andina con Leche y Frutas",
    descriptionEs: "Desayuno andino peruano de quinua cocida en leche con frutas frescas. Nutritivo y energizante.",
    titleEn: "Warm Quinoa Porridge with Milk & Fresh Berries",
    descriptionEn: "Nutrient-dense Andean breakfast bowl of warm simmered quinoa in milk, topped with seasonal fruits and nuts."
  },
  "Pollo a la Plancha con Ensalada Fresca": {
    titleEs: "Pollo a la Plancha con Ensalada Fresca",
    descriptionEs: "Cena ligera alta en proteína: pechuga de pollo a la plancha con ensalada de lechuga, tomate y palta.",
    titleEn: "Grilled Chicken Breast with Crisp Garden Salad",
    descriptionEn: "High-protein lean dinner: tender grilled chicken breast paired with a fresh lettuce, tomato, and avocado salad."
  },
  "Pescado al Horno con Brocoli": {
    titleEs: "Pescado al Horno con Brócoli al Vapor",
    descriptionEs: "Filete de pescado horneado con brócoli al vapor. Cena ligera rica en omega-3 y proteína.",
    titleEn: "Baked White Fish with Steamed Broccoli",
    descriptionEn: "Light and clean dinner: delicate baked white fish fillets seasoned with herbs and served with steamed tender broccoli."
  },
  "Ensalada de Atun con Palta": {
    titleEs: "Ensalada de Atún con Palta y Tomate",
    descriptionEs: "Ensalada fría rápida de atún con palta, tomate y cebolla. Cena práctica alta en proteína.",
    titleEn: "Quick Tuna & Avocado Salad",
    descriptionEn: "Fast, satiating high-protein salad combining chunk light tuna, ripe avocado cubes, tomatoes, and lime vinaigrette."
  },
  "Tortilla de Claras con Verduras": {
    titleEs: "Tortilla de Claras con Champiñones y Verduras",
    descriptionEs: "Cena ultra ligera de claras de huevo con pimiento, cebolla y champiñones. Mínima grasa, máxima proteína.",
    titleEn: "Egg White Veggie & Mushroom Frittata",
    descriptionEn: "Ultra-lean high-volume dinner: fluffy egg whites cooked with colorful peppers, onions, and sliced mushrooms."
  },
  "Crema de Zapallo con Pollo Deshilachado": {
    titleEs: "Crema de Zapallo con Pollo Deshilachado",
    descriptionEs: "Sopa cremosa de zapallo con pollo deshilachado. Cena reconfortante peruana baja en grasa.",
    titleEn: "Creamy Pumpkin Soup with Shredded Chicken",
    descriptionEn: "Warm, velvety pumpkin purée topped with tender lean shredded chicken breast and fresh herbs."
  },
  "Trucha a la Plancha con Ensalada": {
    titleEs: "Trucha a la Plancha con Ensalada",
    descriptionEs: "Filete de trucha a la plancha con ensalada fresca. Cena rica en omega-3 y proteína con pescado peruano.",
    titleEn: "Pan-Seared Andean Trout with Crisp Salad",
    descriptionEn: "Omega-3 rich pan-seared fresh trout fillet accompanied by a vibrant crisp mixed garden salad."
  },
  "Pan con Queso Fresco y Aceituna": {
    titleEs: "Tostada con Queso Fresco y Aceitunas",
    descriptionEs: "Desayuno clásico peruano: pan tostado con queso fresco andino, aceitunas botija y hierbas.",
    titleEn: "Toast with Fresh Cheese & Black Olives",
    descriptionEn: "Classic Andean light breakfast: toasted artisanal bread topped with mild fresh cheese and savory black olives."
  },
  "Panqueques de Avena con Platano": {
    titleEs: "Panqueques de Avena y Plátano",
    descriptionEs: "Panqueques fitness de avena y plátano sin harina refinada. Altos en fibra y energía.",
    titleEn: "Banana Oat Pancakes",
    descriptionEn: "Wholesome gluten-free pancakes made with oats, ripe banana, and eggs, naturally sweet and high in fiber."
  },
  "Yogurt con Granola y Frutas": {
    titleEs: "Yogur Griego con Granola y Frutas",
    descriptionEs: "Bowl de yogur natural con granola casera y frutas frescas de temporada.",
    titleEn: "Greek Yogurt Bowl with Granola & Fresh Fruit",
    descriptionEn: "Thick probiotic yogurt layered with crunchy artisanal granola, chia seeds, and sweet berries."
  },
  "Sandwich de Pollo con Palta": {
    titleEs: "Sándwich de Pollo Deshilachado y Palta",
    descriptionEs: "Sándwich proteico con pollo deshilachado, palta y tomate en pan integral.",
    titleEn: "Shredded Chicken & Avocado Whole Wheat Sandwich",
    descriptionEn: "Lean shredded chicken breast paired with creamy avocado and ripe tomato slices in toasted whole grain bread."
  },
  "Avena con Manzana y Pecanas": {
    titleEs: "Avena Caliente con Manzana y Pecanas",
    descriptionEs: "Avena cocida con trozos de manzana, pecanas y canela. Desayuno reconfortante y nutritivo.",
    titleEn: "Spiced Apple & Pecan Oatmeal",
    descriptionEn: "Warming rolled oats simmered with cinnamon-spiced diced apples, topped with toasted crunchy pecans."
  },
  "Huevos Duros con Pan Integral y Palta": {
    titleEs: "Huevos Duros con Tostada Integral y Palta",
    descriptionEs: "Desayuno rápido y completo: huevos duros con pan integral tostado y palta.",
    titleEn: "Hard-Boiled Eggs with Avocado Toast",
    descriptionEn: "Satisfying balanced morning plate of hard-boiled farm eggs served over toasted whole wheat bread and sliced avocado."
  },
  "Jugo Verde con Tostada de Huevo": {
    titleEs: "Jugo Verde Revitalizante con Tostada de Huevo",
    descriptionEs: "Combinación energizante: jugo verde de espinaca con fruta y tostada de huevo revuelto.",
    titleEn: "Green Glow Juice with Scrambled Egg Toast",
    descriptionEn: "Nutrient-packed combo featuring fresh spinach-citrus green juice alongside warm scrambled egg on toast."
  },
  "Tamal Verde de Pollo": {
    titleEs: "Tamal Verde Piurano de Pollo",
    descriptionEs: "Tamal peruano de masa de maíz con cilantro relleno de pollo. Desayuno contundente para días de entreno fuerte.",
    titleEn: "Peruvian Green Cilantro Chicken Tamale",
    descriptionEn: "Aromatic cilantro-infused corn tamale stuffed with savory chicken, steamed in banana leaves."
  },
  "Ceviche de Bonito": {
    titleEs: "Ceviche Clásico de Bonito",
    descriptionEs: "Ceviche fresco de bonito marinado en limón con cebolla roja y ají limo. Cena ligera clásica peruana.",
    titleEn: "Peruvian Fresh Bonito Ceviche",
    descriptionEn: "Fresh dark fish cured in zesty lime leche de tigre, served with crisp red onions, sweet potato, and Andean corn."
  },
  "Sopa de Pollo con Fideos": {
    titleEs: "Sopa Casera de Pollo con Fideos",
    descriptionEs: "Sopa casera de pollo con fideos y verduras. Cena reconfortante y fácil de digerir.",
    titleEn: "Homestyle Chicken Noodle & Vegetable Soup",
    descriptionEn: "Gentle and comforting chicken broth simmered with tender lean chicken, fine noodles, carrots, and celery."
  },
  "Pechuga al Horno con Camote": {
    titleEs: "Pechuga al Horno con Camote Asado",
    descriptionEs: "Pechuga de pollo horneada con camote asado y ensalada. Cena completa alta en proteína.",
    titleEn: "Herbed Baked Chicken with Roasted Sweet Potato",
    descriptionEn: "Juicy baked chicken breast served with caramelized sweet potato wedges and a leafy green salad."
  },
  "Tiradito de Pescado": {
    titleEs: "Tiradito de Pescado en Crema de Ají Amarillo",
    descriptionEs: "Láminas finas de pescado fresco en salsa de ají amarillo y limón. Entrada-cena peruana ligera.",
    titleEn: "Peruvian Fish Tiradito in Yellow Pepper Dressing",
    descriptionEn: "Sashimi-cut fresh white fish draped in a tangy, vibrant ají amarillo and lime emulsion with choclo corn."
  },
  "Ensalada de Quinua con Pollo": {
    titleEs: "Ensalada de Quinua con Pollo a la Plancha",
    descriptionEs: "Ensalada tibia de quinua con pollo a la plancha, palta y verduras frescas. Cena completa y nutritiva.",
    titleEn: "Warm Quinoa Salad with Grilled Chicken",
    descriptionEn: "Fluffy Andean quinoa tossed with grilled seasoned chicken strips, avocado, diced cucumber, and lemon dressing."
  },
  "Arroz de Coliflor con Pollo Salteado": {
    titleEs: "Arroz de Coliflor con Pollo Salteado",
    descriptionEs: "Pollo salteado sobre arroz de coliflor rallada. Cena baja en carbohidratos ideal para definición.",
    titleEn: "Cauliflower Rice with Sautéed Herb Chicken",
    descriptionEn: "Low-carb nutrient-dense bowl of riced cauliflower lightly stir-fried with juicy seasoned chicken and veggies."
  },
  "Wrap de Pollo con Verduras": {
    titleEs: "Wrap Integral de Pollo con Verduras",
    descriptionEs: "Wrap ligero de tortilla integral con pollo, lechuga, tomate y salsa de yogur.",
    titleEn: "Chicken & Crunchy Veggie Whole Wheat Wrap",
    descriptionEn: "Lean grilled chicken rolled in a soft whole wheat wrap with crisp greens, tomatoes, and garlic yogurt spread."
  },
  "Causa Rellena Light de Atun": {
    titleEs: "Causa Rellena Light de Atún",
    descriptionEs: "Versión ligera de la causa peruana con atún al natural y palta. Sin mayonesa comercial, baja en grasa.",
    titleEn: "Light Tuna & Avocado Layered Potato Terrine (Causa)",
    descriptionEn: "Lightened-up Peruvian classic using seasoned yellow potato mash layered with water-packed tuna and fresh avocado."
  },
  "Zumo de Pepino y Limon": {
    titleEs: "Zumo Hidratante de Pepino y Limón",
    descriptionEs: "Bebida ultra refrescante rica en electrolitos, hidratación profunda y vitamina C.",
    titleEn: "Hydrating Cucumber & Lime Juice",
    descriptionEn: "Ultra-refreshing, electrolyte-rich green juice for deep cellular hydration and digestion."
  },
  "Zumo de Remolacha y Zanahoria": {
    titleEs: "Zumo Revitalizante de Remolacha y Zanahoria",
    descriptionEs: "Bebida rica en antioxidantes, hierro hemo, vitamina A y apoyo a la circulación.",
    titleEn: "Beetroot & Carrot Energizing Juice",
    descriptionEn: "Vibrant ruby-red tonic loaded with dietary nitrates, beta-carotene, and natural stamina boosters."
  },
  "Zumo Tropical": {
    titleEs: "Zumo Tropical",
    descriptionEs: "Zumo rico en vitamina C y enzimas digestivas naturales para favorecer la digestión de proteínas.",
    titleEn: "Tropical Pineapple & Citrus Juice",
    descriptionEn: "Bright tropical blend packed with vitamin C, bromelain enzymes, and digestive support."
  },
  "Batido Verde": {
    titleEs: "Batido Verde Alcalinizante",
    descriptionEs: "Batido de espinacas tiernas, manzana verde y apio, rico en clorofila y vitaminas A y K.",
    titleEn: "Alkalizing Super Green Smoothie",
    descriptionEn: "Cleansing smoothie with baby spinach, crisp green apple, and celery for essential micronutrients."
  },
  "Batido de Aguaymanto y Fresa": {
    titleEs: "Batido de Aguaymanto y Fresa",
    descriptionEs: "Bebida antioxidante con golden berries andinas, fresas maduras y vitamina C concentrada.",
    titleEn: "Golden Berry & Strawberry Antioxidant Smoothie",
    descriptionEn: "Tangy Andean cape gooseberry (aguaymanto) and fresh strawberry smoothie rich in polyphenols."
  },
  "Zumo de Sandia": {
    titleEs: "Zumo Refrescante de Sandía y Menta",
    descriptionEs: "Bebida hidratante rica en citrulina natural para aliviar la fatiga muscular y potenciar la hidratación.",
    titleEn: "Chilled Watermelon & Mint Quencher",
    descriptionEn: "Thirst-quenching pure watermelon and fresh mint juice providing natural L-citrulline and lycopene."
  },
  "Zumo Citrico": {
    titleEs: "Zumo Cítrico Inmunoestimulante",
    descriptionEs: "Dosis concentrada de vitamina C con naranja, pomelo y limón fresco.",
    titleEn: "Immunity Boost Citrus Juice",
    descriptionEn: "Zesty cold-pressed juice of sweet oranges, grapefruits, and fresh lemon for a vibrant immune defense."
  },
  "Zumo de Zanahoria y Jengibre": {
    titleEs: "Zumo de Zanahoria y Jengibre",
    descriptionEs: "Tónico antiinflamatorio con zanahorias dulces, jengibre picante y un toque de limón.",
    titleEn: "Carrot & Spicy Ginger Tonic",
    descriptionEn: "Invigorating antioxidant drink blending sweet carrot juice with metabolism-stoking ginger root."
  },
  "Zumo de Maracuya y Remolacha": {
    titleEs: "Zumo de Maracuyá y Remolacha",
    descriptionEs: "Potente antioxidante que combina la acidez tropical del maracuyá con los nitratos de la remolacha.",
    titleEn: "Passion Fruit & Beetroot Fusion",
    descriptionEn: "Tangy tropical passion fruit combined with deep earthiness of fresh beetroot for vascular health."
  },
  "Zumo de Pepino y Menta": {
    titleEs: "Zumo de Pepino y Menta Fresca",
    descriptionEs: "Hidratación ligera con pepino crujiente, hojas de menta fresca y un toque cítrico.",
    titleEn: "Cucumber & Fresh Mint Cooler",
    descriptionEn: "Crisp and cooling herbal drink to soothe digestion and maintain optimal daily fluid balance."
  },
  "Agua de Avena con Canela y Vainilla": {
    titleEs: "Agua de Avena con Canela y Vainilla",
    descriptionEs: "Bebida vegetal refrescante, cremosa y saciante con avena, canela y vainilla. La alternativa ideal para sustituir los refrescos azucarados.",
    titleEn: "Cinnamon & Vanilla Oat Horchata",
    descriptionEn: "Refreshing, creamy, and satiating plant-based drink infused with whole oats, cinnamon, and pure vanilla."
  },
  "Agua Fresca de Jamaica y Hierbabuena": {
    titleEs: "Agua Fresca de Jamaica y Hierbabuena",
    descriptionEs: "Bebida refrescante y diurética elaborada con infusión fría de flor de jamaica, hierbabuena fresca y toque cítrico de naranja.",
    titleEn: "Hibiscus & Spearmint Agua Fresca",
    descriptionEn: "Tart and floral chilled hibiscus flower iced tea infused with fragrant fresh spearmint and orange."
  },
  "Papelón con Limón Saludable": {
    titleEs: "Papelón con Limón Saludable",
    descriptionEs: "Reinterpretación ligera de la bebida típica venezolana con limón fresco exprimido y un toque sutil de panela o endulzado natural con dátiles.",
    titleEn: "Peruvian & Venezuelan Healthy Limeade (Papelón con Limón)",
    descriptionEn: "Traditional refreshing raw cane limeade balanced lightly with fresh limes and natural unrefined sweetness."
  },
  "Porridge de Cacao Puro y Avena": {
    titleEs: "Porridge de Cacao Puro y Avena",
    descriptionEs: "Cremoso tazón de avena caliente con cacao amargo 100%, canela y semillas, rico en magnesio y fibra para saciedad prolongada.",
    titleEn: "Pure Dark Cacao & Oat Porridge",
    descriptionEn: "Warm and decadent whole oat bowl infused with unsweetened cacao, cinnamon, and chia seeds for sustained energy."
  },
  "Overnight Oats de Cacao y Yogur Griego": {
    titleEs: "Avena Reposada con Cacao y Yogur Griego",
    descriptionEs: "Avena reposada en frío con cacao puro, yogur griego natural y semillas de linaza. Desayuno práctico, saciante y alto en proteína.",
    titleEn: "Chocolate & Greek Yogurt Overnight Oats",
    descriptionEn: "Chilled rolled oats soaked in pure cacao, creamy Greek yogurt, and ground flaxseeds. A convenient high-protein morning meal."
  },
  "Mousse Saludable de Cacao y Aguacate": {
    titleEs: "Mousse Saludable de Cacao y Aguacate",
    descriptionEs: "Postre chocolatoso sedoso y nutritivo a base de aguacate maduro y cacao puro 100%, sin lácteos ni azúcar refinada añadida.",
    titleEn: "Velvety Avocado Chocolate Mousse",
    descriptionEn: "Silky, rich chocolate dessert made with ripe avocados, raw cacao powder, and pure maple syrup without dairy."
  },
  "Bocaditos Energéticos de Avena y Cacao": {
    titleEs: "Bocaditos Energéticos de Avena y Cacao",
    descriptionEs: "Bolitas saciantes sin cocción de avena, cacao puro y crema de frutos secos natural, ideales para la merienda o antes de entrenar.",
    titleEn: "No-Bake Cacao & Oat Energy Bites",
    descriptionEn: "Quick no-bake energy balls packed with rolled oats, raw cacao, almond butter, and chia for an ideal pre-workout snack."
  },
  "Galletas de Avena, Platano y Nibs de Cacao": {
    titleEs: "Galletas de Avena, Plátano y Nibs de Cacao",
    descriptionEs: "Galletas tiernas y crujientes preparadas con plátano maduro, copos de avena y nibs de cacao puro. Sin harinas refinadas ni azúcar.",
    titleEn: "Banana, Oat & Cacao Nib Cookies",
    descriptionEn: "Chewy and wholesome 3-ingredient cookies made with ripe bananas, rolled oats, and crunchy antioxidant-packed cacao nibs."
  },
  "Arepas Saludables de Avena y Linaza": {
    titleEs: "Arepas Saludables de Avena y Linaza",
    descriptionEs: "Arepas venezolanas tostadas al budare, preparadas con harina de maíz precocida, avena molida y linaza para un aporte extra de fibra y saciedad.",
    titleEn: "High-Fiber Oat & Flaxseed Arepas",
    descriptionEn: "Crisp griddled Venezuelan corn patties boosted with oat flour and ground flaxseeds for extra fiber and satiety."
  },
  "Reina Pepiada Saludable": {
    titleEs: "Reina Pepiada Saludable con Yogur Griego",
    descriptionEs: "Relleno criollo venezolano de pechuga de pollo desmechada con aguacate natural, cilantro fresco y un toque de yogur griego en lugar de mayonesa.",
    titleEn: "Healthy Chicken & Avocado Salad (Reina Pepiada)",
    descriptionEn: "Classic Venezuelan shredded chicken salad tossed with creamy mashed avocado, fresh cilantro, and tangy Greek yogurt."
  },
  "Pabellon Criollo Saludable": {
    titleEs: "Pabellón Criollo Saludable",
    descriptionEs: "Versión balanceada del plato tradicional venezolano con carne mechada magra, caraotas negras guisadas, arroz integral y tajadas de plátano horneadas sin freír.",
    titleEn: "Healthy Venezuelan Pabellón Criollo",
    descriptionEn: "Traditional platter balanced with lean shredded flank steak, slow-simmered black beans, brown rice, and baked plantains."
  },
  "Cachapas Saludables de Jojoto y Avena": {
    titleEs: "Cachapas Saludables de Choclo y Avena",
    descriptionEs: "Cachapas caseras de maíz tierno ligadas con copos de avena, doradas a la plancha y rellenas de queso blanco fresco bajo en grasa.",
    titleEn: "Sweet Corn & Oat Cachapas with Fresh Cheese",
    descriptionEn: "Sweet fresh corn griddle cakes bound with wholesome oats, folded over warm low-fat fresh white cheese."
  },
  "Hervido Criollo Ligero de Pollo y Auyama": {
    titleEs: "Hervido Criollo Ligero de Pollo y Zapallo",
    descriptionEs: "Sopa reconfortante criolla con pechuga de pollo, auyama, ají dulce y hierbas frescas, baja en grasa y rica en vitaminas.",
    titleEn: "Light Venezuelan Chicken & Pumpkin Broth",
    descriptionEn: "Comforting slow-simmered soup made with chicken breast, sweet pumpkin, sweet peppers, and fresh cilantro."
  },
  "Pepito Venezolano Saludable": {
    titleEs: "Pepito Saludable de Pollo y Vegetales",
    descriptionEs: "Versión ligera del icónico pepito callejero venezolano: pechuga de pollo o carne magra a la plancha en baguette integral, vegetales frescos, salsa de yogur al ajo y queso blanco magro.",
    titleEn: "Healthy Grilled Chicken Street Pepito Sandwich",
    descriptionEn: "Grilled seasoned chicken breast served in toasted whole wheat baguette with fresh salad and garlic-yogurt sauce."
  },
  "Lasagna Saludable de Calabacin y Pavo": {
    titleEs: "Lasaña Saludable de Calabacín y Pavo",
    descriptionEs: "Lasaña reconfortante sin pasta refinada, elaborada con láminas de calabacín tierno, boloñesa casera de pavo magro y queso ricotta bajo en grasa.",
    titleEn: "Low-Carb Zucchini & Turkey Lasagna",
    descriptionEn: "Grain-free lasagna featuring layered tender zucchini ribbons, savory lean ground turkey marinara, and light ricotta."
  },
  "Arroz Chino Saludable Especial": {
    titleEs: "Arroz Chaufa / Chino Saludable con Pollo y Camarones",
    descriptionEs: "Arroz frito oriental preparado con arroz integral, pechuga de pollo, camarones, vegetales crujientes y salsa de soja reducida en sodio con toque de sésamo.",
    titleEn: "Special Brown Rice Stir-Fry with Chicken & Shrimp",
    descriptionEn: "Wok-fried brown rice tossed with diced chicken breast, plump shrimp, egg ribbons, scallions, and low-sodium tamari."
  },
  "Sandwich Clubhouse Saludable": {
    titleEs: "Sándwich Club House Saludable",
    descriptionEs: "Clubhouse de tres pisos con pan integral tostado, pechuga de pollo a la plancha, huevo cocido o a la plancha, lonchas de pavo, aguacate y aderezo de yogur a la mostaza.",
    titleEn: "Healthy Triple-Decker Club Sandwich",
    descriptionEn: "Triple-layer whole grain sandwich stacked with grilled chicken breast, hard-boiled egg, sliced turkey, avocado, and Dijon-yogurt spread."
  },
  "Hamburguesa Casera Saludable": {
    titleEs: "Hamburguesa Casera Saludable de Res Magra",
    descriptionEs: "Hamburguesa de ternera magra casera en pan integral con tomate fresco, cebolla pochada, lechuga y salsa tártara ligera a base de yogur griego.",
    titleEn: "Gourmet Lean Beef Burger with Greek Yogurt Tartar",
    descriptionEn: "Juicy handmade lean beef patty served on whole grain brioche with crisp lettuce, tomato, caramelized onions, and yogurt tartar."
  },
  "Shawarma Saludable de Pollo con Salsa de Ajo": {
    titleEs: "Shawarma Saludable de Pollo con Crema de Ajo y Yogur",
    descriptionEs: "Enrollado estilo shawarma de pollo marinado en especias árabes en pan pita integral, con pepino, tomate y cremosa salsa de yogur al ajo.",
    titleEn: "Spiced Chicken Shawarma Wrap with Garlic Yogurt",
    descriptionEn: "Middle Eastern spiced chicken rolled in warm whole wheat pita with fresh crunchy vegetables and light garlic-yogurt toum."
  },
  "Guasacaca Venezolana Saludable": {
    titleEs: "Guasacaca Venezolana Saludable",
    descriptionEs: "Clásica salsa verde venezolana para carnes y arepas a base de aguacate maduro, pimentón verde, cilantro, perejil y vinagre, sin excesos de aceite.",
    titleEn: "Venezuelan Avocado Herb Sauce (Guasacaca)",
    descriptionEn: "Vibrant and tangy herb-rich avocado salsa blended with green peppers, fresh cilantro, parsley, garlic, and vinegar."
  },
  "Salsa de Aji Amarillo Peruano Saludable": {
    titleEs: "Salsa Ligera de Ají Amarillo Peruano",
    descriptionEs: "Emulsión cremosa peruana con pasta de ají amarillo, queso fresco magro o yogur griego y ajo, ideal para papas, vegetales o carnes.",
    titleEn: "Peruvian Creamy Yellow Chili Dip",
    descriptionEn: "Silky, mildly spicy dip made with ají amarillo, low-fat fresh cheese, garlic, and lime juice."
  },
  "Aderezo Cesar Ligero de Yogur Griego": {
    titleEs: "Aderezo César Ligero con Yogur Griego",
    descriptionEs: "Aderezo cremoso estilo César para ensaladas sin mayonesa comercial: base de yogur griego, queso parmesano, mostaza dijon, ajo y zumo de limón.",
    titleEn: "Greek Yogurt Skinny Caesar Dressing",
    descriptionEn: "Creamy, tangy Caesar-style dressing made with protein-rich Greek yogurt, shaved Parmesan, Dijon mustard, and fresh lemon."
  },
  "Aderezo Cremoso de Tahini y Limon": {
    titleEs: "Aderezo Cremoso de Tahini y Limón",
    descriptionEs: "Vinagreta cremosa de pasta de sésamo (tahini), zumo de limón fresco, ajo triturado y comino. Perfecta para ensaladas verdes y verduras asadas.",
    titleEn: "Creamy Lemon Tahini Dressing",
    descriptionEn: "Silky Mediterranean dressing made with pure sesame paste, fresh squeezed lemon, minced garlic, and ground cumin."
  },
  "Cotufas Caseras Saludables Especiadas": {
    titleEs: "Palomitas / Cotufas Caseras Especiadas",
    descriptionEs: "Palomitas de maíz preparadas con una gota de aceite de oliva virgen extra y sazonadas con pimentón ahumado, orégano y levadura nutricional sabor queso.",
    titleEn: "Spiced Air-Popped Popcorn with Nutritional Yeast",
    descriptionEn: "Crunchy whole grain popcorn tossed with extra virgin olive oil, smoked paprika, oregano, and savory nutritional yeast."
  },
  "Platanitos Saludables Horneados": {
    titleEs: "Platanitos Saludables Horneados",
    descriptionEs: "Chips de plátano verde cortados en láminas ultrafinas y horneados con una pizca de aceite de oliva virgen extra y sal marina.",
    titleEn: "Crispy Oven-Baked Green Plantain Chips",
    descriptionEn: "Thinly sliced plantain rounds baked until delightfully crunchy, sprinkled with sea salt."
  },
  "Garbanzos Crocantes Especiados al Horno": {
    titleEs: "Garbanzos Crocantes Especiados al Horno",
    descriptionEs: "Snack proteico crujiente de garbanzos cocidos horneados con comino, pimentón ahumado y ajo en polvo. Sustituto perfecto de patatas de bolsa.",
    titleEn: "Spiced Roasted Crunchy Chickpeas",
    descriptionEn: "Crunchy, high-fiber snack roasted with smoky paprika, cumin, garlic, and olive oil."
  },
  "Pudin de Chia con Mango y Maracuya": {
    titleEs: "Pudín de Chía con Mango y Maracuyá",
    descriptionEs: "Cremoso pudín de chía hidratado en leche de coco con dados de mango fresco y pulpa de maracuyá, rico en omega-3 y fibra.",
    titleEn: "Tropical Mango & Passion Fruit Chia Pudding",
    descriptionEn: "Creamy coconut chia seed pudding topped with juicy mango cubes and tangy passion fruit pulp."
  },
  "Salmon al Horno con Esparragos": {
    titleEs: "Salmón al Horno con Espárragos Verdes",
    descriptionEs: "Filete de salmón sellado al horno con limón y eneldo, acompañado de espárragos verdes crujientes a la plancha.",
    titleEn: "Lemon-Dill Baked Salmon with Tender Asparagus",
    descriptionEn: "Flaky wild-caught salmon fillet seasoned with fresh dill and lemon, paired with roasted asparagus spears."
  },
  "Curry Suave de Pollo y Coco": {
    titleEs: "Curry Suave de Pollo y Coco",
    descriptionEs: "Guiso aromático de pechuga de pollo, garbanzos y espinacas en una salsa ligera de cúrcuma y leche de coco, servido con arroz.",
    titleEn: "Mild Coconut Chicken & Chickpea Curry",
    descriptionEn: "Fragrant, anti-inflammatory curry with tender chicken chunks, spinach, and chickpeas in creamy light coconut sauce."
  },
  "Bowl de Lentejas y Aguacate": {
    titleEs: "Tazón Nutritivo de Lentejas y Aguacate",
    descriptionEs: "Nutritivo tazón de lentejas tiernas con aguacate en cubos, tomates cherry, rúcula y semillas de calabaza tostadas.",
    titleEn: "Warm Lentil, Avocado & Arugula Power Bowl",
    descriptionEn: "Hearty plant-powered bowl of seasoned brown lentils, fresh diced avocado, cherry tomatoes, and toasted pumpkin seeds."
  },
  "Crema de Brocoli y Espinaca": {
    titleEs: "Crema de Brócoli y Espinaca",
    descriptionEs: "Sopa reconfortante de brócoli y espinacas tiernas con un toque de crema de coco y semillas de cáñamo.",
    titleEn: "Velvety Broccoli & Spinach Soup with Hemp Seeds",
    descriptionEn: "Silky, antioxidant-rich green soup made from steamed broccoli florets, baby spinach, and light coconut milk."
  },
  "Tostada de Camote con Mantequilla de Almendras": {
    titleEs: "Tostada de Camote con Crema de Almendras",
    descriptionEs: "Láminas de boniato/camote asadas como base de tostada, untadas con crema pura de almendras, plátano y semillas de cáñamo.",
    titleEn: "Roasted Sweet Potato Toast with Almond Butter",
    descriptionEn: "Caramelized thick-cut roasted sweet potato slabs topped with all-natural almond butter, banana coins, and hemp seeds."
  },
  "Shakshuka Verde con Huevos Pochados": {
    titleEs: "Shakshuka Verde con Huevos Escalfados",
    descriptionEs: "Huevos camperos escalfados en una cama de puerros salteados, calabacín y espinacas con queso feta y eneldo fresco.",
    titleEn: "Green Shakshuka with Poached Farm Eggs",
    descriptionEn: "Eggs poached gently in a bubbling skillet of sautéed leeks, zucchini ribbons, spinach, and crumbled feta cheese."
  },
  "Bowl de Acai y Granola Casera": {
    titleEs: "Tazón de Açaí Puro con Granola Casera",
    descriptionEs: "Tazón espeso de pulpa de açaí puro y frutos del bosque, decorado con plátano en rodajas, granola crujiente y chía.",
    titleEn: "Açaí Superfood Smoothie Bowl with Crunchy Granola",
    descriptionEn: "Thick, frozen unsweetened açaí smoothie bowl garnished with sliced bananas, berries, and toasted gluten-free granola."
  },
  "Galletas de Semillas de Calabaza y Girasol": {
    titleEs: "Crackers de Semillas de Calabaza y Girasol",
    descriptionEs: "Crujientes crackers caseros elaborados exclusivamente con semillas de calabaza, girasol, lino y sal marina (Seed Cycling).",
    titleEn: "Seed Cycling Pumpkin & Sunflower Crackers",
    descriptionEn: "Crisp, grain-free savory crackers baked from whole pumpkin, sunflower, and flax seeds to support hormonal balance."
  },
  "Wrap Crocante de Pollo Especiado con Cebolla": {
    titleEs: "Wrap Crocante de Pollo Especiado con Cebolla",
    descriptionEs: "Wrap integral crujiente relleno de pechuga de pollo marinada, cebolla salteada caramelizada, aguacate y aderezo ligero de yogur griego.",
    titleEn: "Crisp Spiced Chicken & Caramelized Onion Wrap",
    descriptionEn: "Toasted whole grain wrap stuffed with warm spiced chicken breast strips, golden sweet onions, avocado, and yogurt dressing."
  },
  "Churrasco Jugoso con Pure de Papa Rustico": {
    titleEs: "Churrasco Jugoso con Puré de Papa Rústico",
    descriptionEs: "Filete de carne vacuna magra a la plancha acompañado de puré de papa cremoso casero al ajo y perejil, con brócoli al vapor.",
    titleEn: "Grilled Flank Steak with Garlic Smashed Potatoes",
    descriptionEn: "Juicy lean beef steak grilled to perfection, served alongside rustic olive oil mashed potatoes and steamed broccoli."
  },
  "Milanesa de Pollo Crujiente con Papas al Romero": {
    titleEs: "Milanesa de Pollo Crujiente con Papas al Romero",
    descriptionEs: "Milanesa de pechuga de pollo horneada o en airfryer con rebozado crujiente ligero, servida con gajos de papa dorados al romero.",
    titleEn: "Crispy Air-Fried Chicken Cutlet with Rosemary Potatoes",
    descriptionEn: "Golden, lean chicken cutlet crusted lightly in panko and baked or air-fried, served with rosemary-roasted potato wedges."
  },
  "Pizza Saludable Express de Pollo y Cebolla Morada": {
    titleEs: "Pizza Express de Pollo y Cebolla Morada",
    descriptionEs: "Pizza individual saludable con masa ligera, salsa de tomate natural, pollo desmenuzado, queso fundido y cebolla morada.",
    titleEn: "Healthy Thin-Crust Chicken & Red Onion Pizza",
    descriptionEn: "Personal crisp thin crust topped with crushed organic tomatoes, lean shredded chicken, melted mozzarella, and red onion rings."
  },
  "Pastel Saludable de Papa y Carne Picada Gratinado": {
    titleEs: "Pastel de Papa y Carne Picada Gratinado",
    descriptionEs: "Cazuela de carne vacuna magra guisada con cebolla y especias, cubierta con puré de papa cremoso y una capa dorada de queso.",
    titleEn: "Cottage Pie: Spiced Beef & Golden Mashed Potato Gratin",
    descriptionEn: "Wholesome casserole of seasoned lean minced beef and sweet veggies topped with fluffy mashed potatoes and golden cheese crust."
  },
  "Wrap Tostado de Atun con Aguacate y Huevo Duro": {
    titleEs: "Wrap Tostado de Atún con Aguacate y Huevo Duro",
    descriptionEs: "Wrap crujiente relleno de ensalada cremosa de atún al natural, cebolla morada, aguacate, huevo duro y espinacas frescas.",
    titleEn: "Toasted Tuna, Avocado & Hard-Boiled Egg Wrap",
    descriptionEn: "Warm toasted wrap loaded with flaky light tuna, mashed avocado, sliced hard-boiled egg, and tender spinach leaves."
  },
  "Burger Fitness de Carne con Cebolla Caramelizada": {
    titleEs: "Hamburguesa Fitness con Cebolla Caramelizada",
    descriptionEs: "Hamburguesa casera de carne magra a la plancha con cebolla caramelizada saludable sin azúcar añadida, lechuga, tomate y papas rústicas.",
    titleEn: "Lean Fitness Beef Burger with Naturally Caramelized Onions",
    descriptionEn: "Seared lean grass-fed beef burger topped with slow-cooked sweet onions, lettuce, and tomatoes on a seeded bun."
  },
  "Cheesecake Proteico en Vaso con Cacao y Frutos Rojos": {
    titleEs: "Postre Cremoso de Queso, Cacao y Frutos Rojos",
    descriptionEs: "Postre en vasito por capas: base crujiente de avena tostada, mousse cremoso de yogur griego con cacao puro y frutos rojos frescos.",
    titleEn: "Layered Greek Yogurt & Dark Cacao Parfait with Berries",
    descriptionEn: "Single-serve layered dessert: toasted cinnamon oat crumble, rich Greek yogurt-cacao mousse, and fresh mixed berries."
  },
  "Red Velvet Proteica": {
    titleEs: "Pastel Red Velvet Proteico",
    descriptionEs: "Esponjoso pastel terciopelo rojo a base de harina de almendras, cacao puro y proteína aislada, cubierto con sedoso frosting sin lactosa y frutos rojos.",
    titleEn: "Protein Red Velvet Cake with Vanilla Frosting",
    descriptionEn: "Fluffy, vibrant ruby-red cake made with almond flour, cocoa, and isolate protein, topped with light cream frosting."
  },
  "Selva Negra Fit": {
    titleEs: "Torta Selva Negra Saludable",
    descriptionEs: "Clásica torta Selva Negra en versión ligera: bizcochuelo esponjoso de cacao sin gluten, relleno de cerezas naturales sin azúcar y crema batida vegetal alta en proteína.",
    titleEn: "Black Forest Light Sponge Cake with Cherries",
    descriptionEn: "Lighter take on the German classic: gluten-free chocolate sponge layered with sweet pitted cherries and whipped vanilla cream."
  },
  "Torta de Chocolate Glaseado": {
    titleEs: "Torta Húmeda de Chocolate Glaseado",
    descriptionEs: "Torta húmeda e intensa de chocolate con harina de almendras y proteína aislada, cubierta con un espejo de glaseado brillante de cacao sin lácteos ni azúcar.",
    titleEn: "Fudgy Chocolate Glazed Protein Cake",
    descriptionEn: "Dense, intense dark chocolate cake enriched with almond flour and protein, covered in a glossy dairy-free cacao mirror glaze."
  },
  "Crocante de Pera": {
    titleEs: "Crocante / Crumble de Pera y Canela",
    descriptionEs: "Peras tibias horneadas con canela y jengibre, cubiertas con un crujiente crumble proteico de almendras y avena sin gluten. Postre saciante y antiinflamatorio.",
    titleEn: "Warm Spiced Pear Crumble with Almonds",
    descriptionEn: "Tender baked pears infused with ginger and cinnamon, crowned with an oat, almond, and vanilla protein crunch."
  },
  "Blondie Fit": {
    titleEs: "Bizcocho Rubio Saludable de Almendras (Blondie)",
    descriptionEs: "Bizcocho denso y jugoso elaborado con mantequilla de almendras, proteína de vainilla y chispas de chocolate amargo sin azúcar. Saciedad prolongada sin picos glucémicos.",
    titleEn: "Almond Butter & Dark Chocolate Blondie",
    descriptionEn: "Dense, chewy golden blondie baked with creamy almond butter, clean vanilla protein, and sugar-free dark chocolate chips."
  },
  "Carrot Cake Saludable": {
    titleEs: "Pastel de Zanahoria Saludable con Nueces",
    descriptionEs: "Pastel especiado de zanahoria fresca y nueces crujientes con harina de almendras y proteína vegetal, coronado con frosting cremoso sin lácteos.",
    titleEn: "Spiced Carrot & Walnut Protein Cake",
    descriptionEn: "Moist spiced carrot cake baked with shredded sweet carrots, crunchy walnuts, and light coconut-cream frosting."
  },
  "Torta de Canela Keto": {
    titleEs: "Torta Cetogénica de Canela y Nueces",
    descriptionEs: "Pastel esponjoso y aromático con veta central de canela y crumble especiado. Cero azúcar, bajo índice glucémico y alto contenido proteico ideal para la fase lútea.",
    titleEn: "Keto Cinnamon Swirl Coffee Cake",
    descriptionEn: "Tender almond flour crumb cake ribboned with fragrant cinnamon, sugar-free brown sweetener, and crushed walnuts."
  },
  "Torta de Manzana Especiada": {
    titleEs: "Torta Húmeda de Manzana y Especias",
    descriptionEs: "Torta húmeda y fragante con láminas de manzana fresca, canela y masa tierna sin gluten enriquecida con proteína y claras de huevo.",
    titleEn: "Spiced French Apple Cake",
    descriptionEn: "Delicate gluten-free sponge cake studded with thin cinnamon apple slices and pure Madagascar vanilla."
  },
  "Paraíso Frutal de Vainilla": {
    titleEs: "Bizcocho Paraíso Frutal de Vainilla",
    descriptionEs: "Bizcocho esponjoso aromatizado con vainilla pura y proteína aislada, cubierto con fresas, arándanos y frambuesas frescas con crema sedosa sin lactosa.",
    titleEn: "Vanilla Berry Bliss Sponge Cake",
    descriptionEn: "Golden vanilla sponge topped with a bounty of fresh strawberries, blueberries, raspberries, and light cream."
  },
  "Tiramisú Keto": {
    titleEs: "Tiramisú Saludable sin Lácteos",
    descriptionEs: "Reinvención cetogénica y sin lácteos del clásico italiano: bizcochos de almendra embebidos en espresso, suave crema de mascarpone vegetal proteica y lluvia de cacao amargo.",
    titleEn: "Keto & Dairy-Free Espresso Tiramisu",
    descriptionEn: "Espresso-drenched almond ladyfingers layered with airy plant-based mascarpone cream and dusted with raw cocoa powder."
  },
  "Tres Leches Fit": {
    titleEs: "Pastel Tres Leches Saludable",
    descriptionEs: "Bizcochuelo súper esponjoso sin gluten bañado en una mezcla de leches vegetales proteicas (almendras, coco y proteína de vainilla), coronado con merengue liviano sin azúcar.",
    titleEn: "Light Three-Milk Sponge Cake (Tres Leches)",
    descriptionEn: "Ultra-airy sponge cake soaked thoroughly in an aromatic infusion of almond milk, coconut milk, and vanilla whey."
  },
  "Mocha Protein Cake": {
    titleEs: "Pastel Proteico de Café Moca y Cacao",
    descriptionEs: "Pastel intenso que combina el aroma del café tostado con cacao puro y alta concentración proteica, rematado con ganache brillante de café sin lácteos.",
    titleEn: "Mocha Espresso & Dark Chocolate Protein Cake",
    descriptionEn: "Rich, velvety chocolate cake infused with freshly brewed espresso and layered with silky dairy-free mocha ganache."
  },
  "Torta Trufada Proteica": {
    titleEs: "Torta Trufada de Cacao Puro y Nibs",
    descriptionEs: "Torta densa y sedosa estilo trufa fundente de chocolate amargo, preparada con pasta de frutos secos, proteína aislada y nibs crujientes de cacao puro.",
    titleEn: "Dark Chocolate Truffle Torte with Cacao Nibs",
    descriptionEn: "Decadent melt-in-your-mouth dark chocolate torte made with roasted hazelnut butter, cocoa solids, and crunchy nibs."
  },
  "Pasión de Lúcuma": {
    titleEs: "Pastel Suave de Lúcuma y Vainilla",
    descriptionEs: "Suave bizcocho proteico sin gluten cubierto de un cremoso mousse de pulpa de lúcuma natural y proteína de vainilla, sin lácteos ni azúcar refinada.",
    titleEn: "Peruvian Lúcuma & Vanilla Cloud Cake",
    descriptionEn: "Tender gluten-free cake topped with a silky, butterscotch-noted mousse of pure Andean lúcuma fruit and vanilla."
  }
,
  "Tacos al Pastor Saludables en Tortilla de Nopal": {
      "titleEs": "Tacos al Pastor Saludables en Tortilla de Nopal",
      "descriptionEs": "Tacos mexicanos de lomo de cerdo marinado con achiote y especias, servidos sobre tortillas de nopal con piña fresca y cilantro.",
      "titleEn": "Healthy Tacos al Pastor on Nopal Tortillas",
      "descriptionEn": "Mexican pork tenderloin tacos marinated in achiote and spices, served on nopal cactus tortillas with fresh pineapple and cilantro."
  },
  "Enchiladas Verdes Ligeras de Pollo": {
      "titleEs": "Enchiladas Verdes Ligeras de Pollo",
      "descriptionEs": "Enchiladas mexicanas horneadas con tortillas de maíz nixtamalizado, pechuga deshebrada y salsa verde de tomatillo con yogur griego.",
      "titleEn": "Light Chicken Green Enchiladas",
      "descriptionEn": "Baked Mexican enchiladas made with nixtamalized corn tortillas, shredded chicken breast, and a light tomatillo salsa blended with Greek yogurt."
  },
  "Bandeja Paisa Saludable": {
      "titleEs": "Bandeja Paisa Saludable",
      "descriptionEs": "Versión equilibrada del clásico colombiano con frijoles rojos caseros, carne magra molida, huevo a la plancha, arroz de coliflor y aguacate.",
      "titleEn": "Healthy Colombian Paisa Platter",
      "descriptionEn": "A balanced take on the Colombian classic featuring stewed red beans, lean ground beef, a pan-seared egg, cauliflower rice, and avocado."
  },
  "Ajiaco Bogotano Ligero": {
      "titleEs": "Ajiaco Bogotano Ligero",
      "descriptionEs": "Sopa tradicional colombiana de pechuga de pollo, mazorca tierna y guascas, con consistencia espesada con calabacín en lugar de exceso de almidón.",
      "titleEn": "Light Bogota Chicken & Potato Soup",
      "descriptionEn": "Traditional Colombian soup made with chicken breast, sweet corn, and guascas herb, naturally thickened with zucchini instead of excess starch."
  },
  "Empanadas Criollas al Horno con Masa Integral": {
      "titleEs": "Empanadas Criollas al Horno con Masa Integral",
      "descriptionEs": "Empanadas tradicionales argentinas horneadas, con masa fina de harina integral y relleno jugoso de carne cortada a cuchillo, cebolla y comino.",
      "titleEn": "Baked Argentine Empanadas with Whole Wheat Crust",
      "descriptionEn": "Traditional baked Argentine empanadas featuring a thin whole wheat crust and a juicy filling of knife-cut lean beef, onions, and cumin."
  },
  "Feijoada Fit con Frijol Negro y Lomo Magro": {
      "titleEs": "Feijoada Fit con Frijol Negro y Lomo Magro",
      "descriptionEs": "Guiso brasileño adaptado con frijoles negros, lomo de cerdo magro y pechuga de pavo ahumada, acompañado de col verde salteada al ajo.",
      "titleEn": "Fit Brazilian Black Bean Stew",
      "descriptionEn": "Brazilian black bean stew adapted with lean pork tenderloin and smoked turkey breast, served with garlic-sautéed collard greens."
  },
  "Pastel de Choclo Saludable con Carne Magra": {
      "titleEs": "Pastel de Choclo Saludable con Carne Magra",
      "descriptionEs": "Cazuela chilena horneada con pino de carne magra de res y cebolla, cubierta por una crema suave de choclo con leche de almendras y albahaca.",
      "titleEn": "Healthy Chilean Corn Pie",
      "descriptionEn": "Chilean baked casserole with a savory filling of lean ground beef and onions, topped with a tender sweet corn and fresh basil puree."
  },
  "Ropa Vieja Saludable con Arroz de Coliflor": {
      "titleEs": "Ropa Vieja Saludable con Arroz de Coliflor",
      "descriptionEs": "Plato cubano clásico de falda de res magra deshebrada, cocinada a fuego lento en sofrito de pimientos, tomate y vino blanco sobre arroz de coliflor.",
      "titleEn": "Healthy Cuban Shredded Beef with Cauliflower Rice",
      "descriptionEn": "Classic Cuban shredded lean flank steak slow-cooked in a rich bell pepper, tomato, and white wine sofrito, served over cauliflower rice."
  },
  "Encebollado Ecuatoriano de Pescado": {
      "titleEs": "Encebollado Ecuatoriano de Pescado",
      "descriptionEs": "Sopa reparadora ecuatoriana de atún fresco o albacora con yuca tierna, cilantro y abundante curtido de cebolla roja marinada en limón.",
      "titleEn": "Ecuadorian Fish & Red Onion Soup",
      "descriptionEn": "Invigorating Ecuadorian soup with fresh tuna, tender cassava, cilantro, and crisp lime-marinated pickled red onions."
  },
  "Gallo Pinto Tradicional Saludable con Huevo": {
      "titleEs": "Gallo Pinto Tradicional Saludable con Huevo",
      "descriptionEs": "Desayuno tradicional costarricense de arroz integral y frijoles negros sazonados con culantro y cebolla, servido con huevo a la plancha y aguacate.",
      "titleEn": "Healthy Costa Rican Gallo Pinto with Egg",
      "descriptionEn": "Traditional Costa Rican breakfast of brown rice and black beans seasoned with cilantro and onions, served with a seared egg and fresh avocado."
  },
  "Tortilla Española Ligera de Calabacín y Cebolla": {
      "titleEs": "Tortilla Española Ligera de Calabacín y Cebolla",
      "descriptionEs": "Versión ligera de la tortilla española donde parte de la patata se sustituye por calabacín pochado al vapor, logrando jugosidad sin exceso calórico.",
      "titleEn": "Light Spanish Zucchini & Onion Omelet",
      "descriptionEn": "A lighter Spanish omelet where part of the potato is substituted with steamed zucchini, keeping it tender and juicy with less starch."
  },
  "Gazpacho Andaluz Refrescante": {
      "titleEs": "Gazpacho Andaluz Refrescante",
      "descriptionEs": "Sopa fría andaluza a base de tomates maduros, pepino, pimiento y aceite de oliva virgen extra, elaborada sin pan para un perfil bajo en carbohidratos.",
      "titleEn": "Refreshing Andalusian Gazpacho",
      "descriptionEn": "Chilled Andalusian soup made with ripe tomatoes, cucumber, bell pepper, and extra virgin olive oil, crafted without bread for a low-carb profile."
  },
  "Paella Saludable de Mariscos y Arroz Integral": {
      "titleEs": "Paella Saludable de Mariscos y Arroz Integral",
      "descriptionEs": "Paella marinera tradicional preparada con arroz integral, gambas, calamar y mejillones en sofrito de azafrán, tomate y pimentón dulce.",
      "titleEn": "Healthy Seafood Paella with Brown Rice",
      "descriptionEn": "Traditional Spanish seafood paella prepared with brown rice, shrimp, calamari, and mussels in a fragrant saffron, tomato, and paprika sofrito."
  },
  "Mac and Cheese Proteico con Salsa de Calabaza y Coliflor": {
      "titleEs": "Mac and Cheese Proteico con Salsa de Calabaza y Coliflor",
      "descriptionEs": "Comida reconfortante clásica americana en versión saludable: pasta de lentejas con salsa cremosa de calabaza, coliflor y levadura nutricional.",
      "titleEn": "Protein Mac and Cheese with Pumpkin & Cauliflower Sauce",
      "descriptionEn": "Healthy comfort food classic: red lentil pasta tossed in a velvety, dairy-free sauce made from pumpkin puree, steamed cauliflower, and nutritional yeast."
  },
  "Buffalo Wings Horneadas con Dip de Yogur": {
      "titleEs": "Buffalo Wings Horneadas con Dip de Yogur",
      "descriptionEs": "Alitas de pollo horneadas crujientes sin freír, bañadas en salsa picante ligera con vinagre de manzana y servidas con dip fresco de yogur y eneldo.",
      "titleEn": "Crispy Baked Buffalo Wings with Greek Yogurt Dip",
      "descriptionEn": "Crispy oven-baked chicken wings without frying, glazed in a mild buffalo sauce with apple cider vinegar, served with a fresh Greek yogurt dill dip."
  },
  "Poutine Saludable con Papas al Horno y Gravy de Champiñones": {
      "titleEs": "Poutine Saludable con Papas al Horno y Gravy de Champiñones",
      "descriptionEs": "Versión ligera del clásico canadiense con bastones de patata horneados con piel, salsa gravy cremosa de champiñones y queso mozzarella fresco.",
      "titleEn": "Healthy Canadian Poutine with Mushroom Gravy",
      "descriptionEn": "A lightened-up Canadian classic featuring skin-on oven-baked potato fries, rich umami mushroom gravy, and fresh part-skim mozzarella curds."
  },
  "Ramen Saludable con Caldo Miso y Huevo Marinado": {
      "titleEs": "Ramen Saludable con Caldo Miso y Huevo Marinado",
      "descriptionEs": "Ramen japonés casero preparado con fideos de trigo sarraceno (soba), caldo digestivo de pasta de miso, pechuga de pollo, pak choi y huevo tierno.",
      "titleEn": "Healthy Miso Ramen with Marinated Egg",
      "descriptionEn": "Homemade Japanese ramen made with pure buckwheat soba noodles, digestive miso broth, sliced chicken breast, pak choi, and a soft-boiled egg."
  },
  "Teriyaki de Salmón con Brócoli y Semillas de Sésamo": {
      "titleEs": "Teriyaki de Salmón con Brócoli y Semillas de Sésamo",
      "descriptionEs": "Lomo de salmón a la plancha glaseado con salsa teriyaki casera sin azúcar a base de tamari y jengibre, acompañado de brócoli al vapor.",
      "titleEn": "Salmon Teriyaki with Broccoli & Sesame Seeds",
      "descriptionEn": "Pan-seared salmon fillet glazed with homemade sugar-free teriyaki sauce made from tamari and fresh ginger, served with steamed broccoli florets."
  },
  "Pollo Kung Pao Saludable con Cacahuates y Verduras": {
      "titleEs": "Pollo Kung Pao Saludable con Cacahuates y Verduras",
      "descriptionEs": "Plato tradicional de Sichuan con dados de pollo salteados al wok, pimientos, calabacín, cacahuates tostados y salsa ligera de tamari y vinagre de arroz.",
      "titleEn": "Healthy Kung Pao Chicken with Peanuts & Veggies",
      "descriptionEn": "Traditional Sichuan stir-fry featuring tender chicken breast cubes, crisp bell peppers, zucchini, toasted peanuts, and a light tamari ginger sauce."
  },
  "Bibimbap Saludable con Carne Magra y Verduras Salteadas": {
      "titleEs": "Bibimbap Saludable con Carne Magra y Verduras Salteadas",
      "descriptionEs": "Tazón coreano tradicional servido sobre base de arroz de coliflor y arroz integral, con tiras de carne magra marinada, verduras salteadas y huevo.",
      "titleEn": "Healthy Korean Bibimbap with Lean Beef & Vegetables",
      "descriptionEn": "Traditional Korean grain and vegetable bowl over cauliflower and brown rice, topped with marinated lean beef, sautéed veggies, and an egg."
  },
  "Panqueques de Avena y Plátano con Frutos Rojos y Yogur Griego": {
      "titleEs": "Panqueques de Avena y Plátano con Frutos Rojos y Yogur Griego",
      "descriptionEs": "Un desayuno nutritivo y saciante, ideal para la fase folicular, cargado de fibra, proteína y probióticos para un comienzo de día lleno de energía.",
      "titleEn": "Oatmeal & Banana Pancakes with Berries and Greek Yogurt",
      "descriptionEn": "A nutrient-dense, satisfying breakfast ideal for the follicular phase, packed with fiber, protein, and probiotics for an energetic start to your day."
  },
  "Arepa Rellena de Pollo Mechado con Frijoles Negros y Aguacate": {
      "titleEs": "Arepa Rellena de Pollo Mechado con Frijoles Negros y Aguacate",
      "descriptionEs": "Una versión nutritiva y alta en proteína de la arepa clásica, con pollo desmenuzado y frijoles para potenciar la fibra y la saciedad, ideal para el almuerzo.",
      "titleEn": "Shredded Chicken Stuffed Arepa with Black Beans & Avocado",
      "descriptionEn": "A nutritious, high-protein take on the classic Venezuelan arepa, featuring shredded chicken breast and black beans for sustained fiber and satiety."
  },
  "Hamburguesa de Lentejas y Res con Camote Asado y Ensalada Cítrica": {
      "titleEs": "Hamburguesa de Lentejas y Res con Camote Asado y Ensalada Cítrica",
      "descriptionEs": "Una hamburguesa nutritiva y saciante, combinando carne magra y lentejas, servida con camote asado y una refrescante ensalada antiinflamatoria, perfecta para la cena.",
      "titleEn": "Lentil & Beef Burger with Roasted Sweet Potato & Citrus Salad",
      "descriptionEn": "A satisfying high-protein dinner pairing lean beef and fiber-rich lentils, accompanied by roasted sweet potato fries and a refreshing anti-inflammatory citrus salad."
  }
};

// Check if all recipes in catalog have a translation
let missingCount = 0;
catalog.forEach((r: any) => {
  if (!RECIPE_TRANSLATIONS[r.title]) {
    missingCount++;
    console.warn('Missing recipe translation for:', r.title);
  }
});
if (missingCount === 0) {
  console.log(`All ${catalog.length} catalog recipes have translations mapped successfully!`);
} else {
  console.error(`Total missing: ${missingCount}`);
}
