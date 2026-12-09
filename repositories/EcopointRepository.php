<?php

class EcopointRepository {
    private $pdo;

    // O schema não tem coluna de zona; derivamos do bairro.
    private $zones = [
        'Pinheiros' => 'Zona Oeste',
        'Mooca' => 'Zona Leste',
        'Tatuapé' => 'Zona Leste',
        'Santana' => 'Zona Norte',
        'Santo Amaro' => 'Zona Sul',
        'Itaquera' => 'Zona Leste'
    ];

    public function __construct($pdo) {
        $this->pdo = $pdo;
    }

    public function getAll($category_id = null, $neighborhood = null) {
        $sql = "SELECT id, name, address, neighborhood, latitude, longitude,
                       operating_hours, contact_phone
                FROM ecopoints e
                WHERE 1=1";
        $params = [];

        if ($category_id !== null && $category_id !== '') {
            $sql .= " AND EXISTS (SELECT 1 FROM ecopoint_categories ec
                                  WHERE ec.ecopoint_id = e.id AND ec.category_id = :category_id)";
            $params[':category_id'] = (int) $category_id;
        }

        if ($neighborhood !== null && $neighborhood !== '') {
            $sql .= " AND e.neighborhood LIKE :neighborhood";
            $params[':neighborhood'] = '%' . $neighborhood . '%';
        }

        $sql .= " ORDER BY e.id";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $ecopoints = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Categorias aceitas por cada ecoponto
        $accepted = [];
        $rows = $this->pdo->query(
            "SELECT ec.ecopoint_id, c.id, c.name, c.slug, c.points_per_kg, c.icon_name
             FROM ecopoint_categories ec
             INNER JOIN categories c ON c.id = ec.category_id
             ORDER BY c.id"
        )->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as $r) {
            $accepted[(int) $r['ecopoint_id']][] = [
                'id' => (int) $r['id'],
                'name' => $r['name'],
                'slug' => $r['slug'],
                'points_per_kg' => (int) $r['points_per_kg'],
                'icon_name' => $r['icon_name']
            ];
        }

        $result = [];
        foreach ($ecopoints as $e) {
            $id = (int) $e['id'];
            list($open, $close) = $this->parseHours($e['operating_hours']);

            $result[] = [
                'id' => $id,
                'name' => $e['name'],
                'address' => $e['address'],
                'neighborhood' => $e['neighborhood'],
                'zone' => $this->zones[$e['neighborhood']] ?? 'São Paulo',
                'latitude' => (float) $e['latitude'],
                'longitude' => (float) $e['longitude'],
                'operating_hours' => $e['operating_hours'],
                'contact_phone' => $e['contact_phone'],
                'open_days' => [1, 6], // segunda (1) a sábado (6)
                'open_hour' => $open,
                'close_hour' => $close,
                'accepted_categories' => $accepted[$id] ?? []
            ];
        }

        return $result;
    }

    // Extrai horas de abertura/fechamento de textos como "08:00 - 18:00"
    // ou "Segunda a Sábado, das 08h às 17h". Padrão: 8 às 17.
    private function parseHours($text) {
        if (preg_match_all('/(\d{1,2})(?::\d{2})?\s*h?/u', (string) $text, $m) && count($m[1]) >= 2) {
            $open = (int) $m[1][0];
            $close = (int) $m[1][1];
            if ($open >= 0 && $close <= 24 && $open < $close) {
                return [$open, $close];
            }
        }
        return [8, 17];
    }
}
