<?php

namespace Database\Seeders;

use App\Models\Resource;
use App\Models\ResourceCategory;
use Illuminate\Database\Seeder;

class CampusCatalogueSeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            ['id' => 1, 'code' => 'ROOMS', 'name' => 'Amphithéâtres & Salles de cours', 'type' => 'ROOM'],
            ['id' => 2, 'code' => 'BIBLIO', 'name' => 'Boxes d’étude Bibliothèque', 'type' => 'BOX'],
            ['id' => 3, 'code' => 'LAUNDRY', 'name' => 'Laverie Résidentielle', 'type' => 'LAUNDRY'],
            ['id' => 4, 'code' => 'SPORTS', 'name' => 'Installations Sportives', 'type' => 'SPORT'],
            ['id' => 5, 'code' => 'MUSIC', 'name' => 'Salle de Musique', 'type' => 'MUSIC'],
        ];

        foreach ($categories as $cat) {
            ResourceCategory::updateOrCreate(['id' => $cat['id']], $cat);
        }

        $resources = [
            [1, 'Amphithéâtre 1', 'AMPHI-1', 'ROOM', 150, 'Bâtiment Enseignement', 'Vidéoprojecteur, micros sans fil, sonorisation', 'AVAILABLE', 1],
            [2, 'Amphithéâtre 2', 'AMPHI-2', 'ROOM', 150, 'Bâtiment Enseignement', 'Vidéoprojecteur, micros sans fil, sonorisation', 'AVAILABLE', 1],
            [3, 'Salle B002', 'B002', 'ROOM', 35, 'Bâtiment B - RDC', 'Tableau blanc', 'AVAILABLE', 1],
            [4, 'Salle B003', 'B003', 'ROOM', 35, 'Bâtiment B - RDC', 'Tableau blanc', 'AVAILABLE', 1],
            [5, 'Salle B102', 'B102', 'ROOM', 35, 'Bâtiment B - 1er étage', 'Tableau blanc', 'AVAILABLE', 1],
            [6, 'Salle F101', 'F101', 'ROOM', 30, 'Bâtiment F - 1er étage', 'Tableau blanc, prises', 'AVAILABLE', 1],
            [7, 'Salle F102', 'F102', 'ROOM', 30, 'Bâtiment F - 1er étage', 'Tableau blanc, prises', 'AVAILABLE', 1],
            [8, 'Salle F103', 'F103', 'ROOM', 30, 'Bâtiment F - 1er étage', 'Tableau blanc, prises', 'AVAILABLE', 1],
            [9, 'Salle F201', 'F201', 'ROOM', 30, 'Bâtiment F - 2ème étage', 'Tableau blanc, prises', 'AVAILABLE', 1],
            [10, 'Salle F202', 'F202', 'ROOM', 30, 'Bâtiment F - 2ème étage', 'Tableau blanc, prises', 'AVAILABLE', 1],
            [11, 'Salle F203', 'F203', 'ROOM', 30, 'Bâtiment F - 2ème étage', 'Tableau blanc, prises', 'AVAILABLE', 1],
            [12, 'Salle E201', 'E201', 'ROOM', 30, 'Bâtiment E - 2ème étage', 'Tableau blanc', 'AVAILABLE', 1],
            [13, 'Salle E202', 'E202', 'ROOM', 30, 'Bâtiment E - 2ème étage', 'Tableau blanc', 'AVAILABLE', 1],
            [14, 'Salle E203', 'E203', 'ROOM', 30, 'Bâtiment E - 2ème étage', 'Tableau blanc', 'AVAILABLE', 1],
            [15, 'Salle E204', 'E204', 'ROOM', 30, 'Bâtiment E - 2ème étage', 'Tableau blanc', 'AVAILABLE', 1],
            [16, 'Salle G111', 'G111', 'ROOM', 25, 'Bâtiment G', 'Tableau blanc', 'AVAILABLE', 1],
            [17, 'Salle G112', 'G112', 'ROOM', 25, 'Bâtiment G', 'Tableau blanc', 'AVAILABLE', 1],
            [18, 'Salle G113', 'G113', 'ROOM', 25, 'Bâtiment G', 'Tableau blanc', 'AVAILABLE', 1],
            [19, 'Salle G114', 'G114', 'ROOM', 25, 'Bâtiment G', 'Tableau blanc', 'AVAILABLE', 1],
            [20, 'Salle G115', 'G115', 'ROOM', 25, 'Bâtiment G', 'Tableau blanc', 'AVAILABLE', 1],
            [21, 'Salle G116', 'G116', 'ROOM', 25, 'Bâtiment G', 'Tableau blanc', 'AVAILABLE', 1],
            [22, 'Salle G117', 'G117', 'ROOM', 25, 'Bâtiment G', 'Tableau blanc', 'AVAILABLE', 1],
            [23, 'A101', 'A101', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [24, 'A102', 'A102', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [25, 'A103', 'A103', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [26, 'A104', 'A104', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [27, 'A105', 'A105', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [28, 'A106', 'A106', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [29, 'A107', 'A107', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [30, 'A108', 'A108', 'BOX', 6, 'Bibliothèque Universitaire', 'Écran mural HDMI, tableau blanc', 'AVAILABLE', 2],
            [31, 'Lave-linge ML1-OM', 'ML1-OM', 'LAUNDRY', 1, 'Omnisports', 'Lave-linge', 'AVAILABLE', 3],
            [32, 'Lave-linge ML2-OM', 'ML2-OM', 'LAUNDRY', 1, 'Omnisports', 'Lave-linge', 'AVAILABLE', 3],
            [33, 'Lave-linge ML3-OM', 'ML3-OM', 'LAUNDRY', 1, 'Omnisports', 'Lave-linge', 'AVAILABLE', 3],
            [34, 'Sèche-linge SL1-OM', 'SL1-OM', 'LAUNDRY', 1, 'Omnisports', 'Sèche-linge', 'AVAILABLE', 3],
            [35, 'Sèche-linge SL2-OM', 'SL2-OM', 'LAUNDRY', 1, 'Omnisports', 'Sèche-linge', 'AVAILABLE', 3],
            [36, 'Sèche-linge SL3-OM', 'SL3-OM', 'LAUNDRY', 1, 'Omnisports', 'Sèche-linge', 'AVAILABLE', 3],
            [37, 'Lave-linge ML1-PE', 'ML1-PE', 'LAUNDRY', 1, 'Résidence Penthouse', 'Lave-linge', 'AVAILABLE', 3],
            [38, 'Lave-linge ML2-PE', 'ML2-PE', 'LAUNDRY', 1, 'Résidence Penthouse', 'Lave-linge', 'AVAILABLE', 3],
            [39, 'Lave-linge ML3-PE', 'ML3-PE', 'LAUNDRY', 1, 'Résidence Penthouse', 'Lave-linge', 'AVAILABLE', 3],
            [40, 'Lave-linge ML4-PE', 'ML4-PE', 'LAUNDRY', 1, 'Résidence Penthouse', 'Lave-linge', 'AVAILABLE', 3],
            [41, 'Sèche-linge SL1-PE', 'SL1-PE', 'LAUNDRY', 1, 'Résidence Penthouse', 'Sèche-linge', 'AVAILABLE', 3],
            [42, 'Sèche-linge SL2-PE', 'SL2-PE', 'LAUNDRY', 1, 'Résidence Penthouse', 'Sèche-linge', 'AVAILABLE', 3],
            [43, 'Sèche-linge SL3-PE', 'SL3-PE', 'LAUNDRY', 1, 'Résidence Penthouse', 'Sèche-linge', 'AVAILABLE', 3],
            [44, 'Terrain de foot', 'FOOT-01', 'SPORT', 14, 'Extérieur', 'Gazon synthétique, projecteurs', 'AVAILABLE', 4],
            [45, 'Omnisport', 'OMNI-01', 'SPORT', 20, 'Halle des Sports', 'Paniers de basket, cages de futsal, filets de volley', 'AVAILABLE', 4],
            [46, 'Salle de musique', 'MUSIC-01', 'MUSIC', 10, 'Foyer des Élèves', 'Piano quart de queue, batterie acoustique, amplis guitare/basse', 'AVAILABLE', 5],
        ];

        foreach ($resources as [$id, $name, $code, $type, $capacity, $location, $equipment, $status, $categoryId]) {
            Resource::updateOrCreate(
                ['id' => $id],
                [
                    'name' => $name,
                    'code' => $code,
                    'type' => $type,
                    'capacity' => $capacity,
                    'location' => $location,
                    'equipment' => $equipment,
                    'status' => $status,
                    'category_id' => $categoryId,
                ]
            );
        }
    }
}
