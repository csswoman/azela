#!/usr/bin/env python3
import os
import shutil
import json
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTPUT_RECIPES_DIR = os.path.join(BASE_DIR, 'public', 'recipes')
OUTPUT_COLLAGES_DIR = os.path.join(BASE_DIR, 'public', 'recipes', 'collages')
CATALOG_PATH = os.path.join(BASE_DIR, 'src', 'data', 'catalogRecipes.json')

os.makedirs(OUTPUT_RECIPES_DIR, exist_ok=True)
os.makedirs(OUTPUT_COLLAGES_DIR, exist_ok=True)

COLLAGES = [
    {
        "id": "collage_latin_01",
        "path": r"C:\Users\karla\.gemini\antigravity\brain\bdd6ca68-05d4-4642-a56d-4134fd7914fa\gourmet_healthy_dishes_collage_1795465673466.jpg",
        "grid": (2, 2),
        "crops": [
            {"row": 0, "col": 0, "title": "Tacos al Pastor Saludables en Tortilla de Nopal", "filename": "tacos-al-pastor-saludables-en-tortilla-de-nopal.webp"},
            {"row": 0, "col": 1, "title": "Enchiladas Verdes Ligeras de Pollo", "filename": "enchiladas-verdes-ligeras-de-pollo.webp"},
            {"row": 1, "col": 0, "title": "Bandeja Paisa Saludable", "filename": "bandeja-paisa-saludable.webp"},
            {"row": 1, "col": 1, "title": "Ajiaco Bogotano Ligero", "filename": "ajiaco-bogotano-ligero.webp"},
        ]
    },
    {
        "id": "collage_latin_02",
        "path": r"C:\Users\karla\.gemini\antigravity\brain\bdd6ca68-05d4-4642-a56d-4134fd7914fa\latin_american_healthy_dishes_2x2_1795465630393.jpg",
        "grid": (2, 2),
        "crops": [
            {"row": 0, "col": 0, "title": "Empanadas Criollas al Horno con Masa Integral", "filename": "empanadas-criollas-al-horno-con-masa-integral.webp"},
            {"row": 0, "col": 1, "title": "Feijoada Fit con Frijol Negro y Lomo Magro", "filename": "feijoada-fit-con-frijol-negro-y-lomo-magro.webp"},
            {"row": 1, "col": 0, "title": "Pastel de Choclo Saludable con Carne Magra", "filename": "pastel-de-choclo-saludable-con-carne-magra.webp"},
            {"row": 1, "col": 1, "title": "Ropa Vieja Saludable con Arroz de Coliflor", "filename": "ropa-vieja-saludable-con-arroz-de-coliflor.webp"},
        ]
    },
    {
        "id": "collage_hispanic_03",
        "path": r"C:\Users\karla\.gemini\antigravity\brain\bdd6ca68-05d4-4642-a56d-4134fd7914fa\hispanic_dishes_2x2_collage_notext_1795465667929.jpg",
        "grid": (2, 2),
        "crops": [
            {"row": 0, "col": 0, "title": "Encebollado Ecuatoriano de Pescado", "filename": "encebollado-ecuatoriano-de-pescado.webp"},
            {"row": 0, "col": 1, "title": "Gallo Pinto Tradicional Saludable con Huevo", "filename": "gallo-pinto-tradicional-saludable-con-huevo.webp"},
            {"row": 1, "col": 0, "title": "Tortilla Española Ligera de Calabacín y Cebolla", "filename": "tortilla-espanola-ligera-de-calabacin-y-cebolla.webp"},
            {"row": 1, "col": 1, "title": "Gazpacho Andaluz Refrescante", "filename": "gazpacho-andaluz-refrescante.webp"},
        ]
    },
    {
        "id": "collage_comfort_04",
        "path": r"C:\Users\karla\.gemini\antigravity\brain\bdd6ca68-05d4-4642-a56d-4134fd7914fa\healthy_comfort_food_2x2_collage_1795465651259.jpg",
        "grid": (2, 2),
        "crops": [
            {"row": 0, "col": 0, "title": "Paella Saludable de Mariscos y Arroz Integral", "filename": "paella-saludable-de-mariscos-y-arroz-integral.webp"},
            {"row": 0, "col": 1, "title": "Mac and Cheese Proteico con Salsa de Calabaza y Coliflor", "filename": "mac-and-cheese-proteico-con-salsa-de-calabaza-y-coliflor.webp"},
            {"row": 1, "col": 0, "title": "Buffalo Wings Horneadas con Dip de Yogur", "filename": "buffalo-wings-horneadas-con-dip-de-yogur.webp"},
            {"row": 1, "col": 1, "title": "Poutine Saludable con Papas al Horno y Gravy de Champiñones", "filename": "poutine-saludable-con-papas-al-horno-y-gravy-de-champinones.webp"},
        ]
    },
    {
        "id": "collage_asian_05",
        "path": r"C:\Users\karla\.gemini\antigravity\brain\bdd6ca68-05d4-4642-a56d-4134fd7914fa\asian_healthy_dishes_grid_1795465674434.jpg",
        "grid": (2, 2),
        "crops": [
            {"row": 0, "col": 0, "title": "Ramen Saludable con Caldo Miso y Huevo Marinado", "filename": "ramen-saludable-con-caldo-miso-y-huevo-marinado.webp"},
            {"row": 0, "col": 1, "title": "Teriyaki de Salmón con Brócoli y Semillas de Sésamo", "filename": "teriyaki-de-salmon-con-brocoli-y-semillas-de-sesamo.webp"},
            {"row": 1, "col": 0, "title": "Pollo Kung Pao Saludable con Cacahuates y Verduras", "filename": "pollo-kung-pao-saludable-con-cacahuates-y-verduras.webp"},
            {"row": 1, "col": 1, "title": "Bibimbap Saludable con Carne Magra y Verduras Salteadas", "filename": "bibimbap-saludable-con-carne-magra-y-verduras-salteadas.webp"},
        ]
    },
    {
        "id": "collage_diner_06",
        "path": r"C:\Users\karla\.gemini\antigravity\brain\bdd6ca68-05d4-4642-a56d-4134fd7914fa\healthy_dishes_2x2_collage_1795465679395.jpg",
        "grid": (2, 2),
        "crops": [
            {"row": 0, "col": 0, "title": "Panqueques de Avena y Plátano con Frutos Rojos y Yogur Griego", "filename": "panqueques-de-avena-y-platano-con-frutos-rojos-y-yogur-griego.webp"},
            {"row": 0, "col": 1, "title": "Arepa Rellena de Pollo Mechado con Frijoles Negros y Aguacate", "filename": "arepa-rellena-de-pollo-mechado-con-frijoles-negros-y-aguacate.webp"},
            {"row": 1, "col": 0, "title": "Hamburguesa de Lentejas y Res con Camote Asado y Ensalada Cítrica", "filename": "hamburguesa-de-lentejas-y-res-con-camote-asado-y-ensalada-citrica.webp"},
        ]
    }
]

def main():
    with open(CATALOG_PATH, 'r', encoding='utf-8') as f:
        catalog = json.load(f)

    catalog_by_title = {r['title'].strip().lower(): r for r in catalog}

    processed_count = 0
    margin_pct = 0.02
    target_size = (600, 600)

    for item in COLLAGES:
        c_id = item['id']
        c_path = item['path']
        if not os.path.exists(c_path):
            print(f"[!] Archivo de collage no encontrado: {c_path}")
            continue

        # Copiar collage a la carpeta de collages
        dest_collage = os.path.join(OUTPUT_COLLAGES_DIR, f"{c_id}.jpg")
        shutil.copy2(c_path, dest_collage)
        print(f"Copiado collage de referencia a: {dest_collage}")

        with Image.open(c_path) as im:
            im = im.convert('RGB')
            w, h = im.size
            cols, rows = item['grid']
            cell_w = w / cols
            cell_h = h / rows

            for crop_spec in item['crops']:
                row = crop_spec['row']
                col = crop_spec['col']
                title = crop_spec['title']
                filename = crop_spec['filename']

                left = col * cell_w + (cell_w * margin_pct)
                top = row * cell_h + (cell_h * margin_pct)
                right = (col + 1) * cell_w - (cell_w * margin_pct)
                bottom = (row + 1) * cell_h - (cell_h * margin_pct)

                cropped = im.crop((int(left), int(top), int(right), int(bottom)))
                cropped = cropped.resize(target_size, Image.Resampling.LANCZOS)

                out_path = os.path.join(OUTPUT_RECIPES_DIR, filename)
                cropped.save(out_path, 'WEBP', quality=88, method=6)
                print(f"[+] Guardada imagen: {filename}")

                # Asociar a catálogo
                cat_entry = catalog_by_title.get(title.strip().lower())
                if cat_entry:
                    cat_entry['imageUrl'] = f"/recipes/{filename}"
                    processed_count += 1
                    print(f"    -> Vinculada a '{cat_entry['title']}'")
                else:
                    print(f"    [!] No encontrada en catálogo por título: '{title}'")

    with open(CATALOG_PATH, 'w', encoding='utf-8') as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)

    print(f"\nListo: {processed_count} recetas actualizadas con imagen WebP en el catálogo.")

if __name__ == '__main__':
    main()
