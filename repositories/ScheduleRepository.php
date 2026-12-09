<?php

class ScheduleRepository
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function findCategoryById($categoryId)
    {
        $sql = "SELECT * FROM categories WHERE id = :id";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':id' => $categoryId]);

        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function EcoAcceptsCategory($ecopointid, $categoryId)
    {
        $sql = "SELECT COUNT(*)
                FROM ecopoint_categories
                WHERE ecopoint_id = :ecopoint_id
                AND category_id = :category_id";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([
            ':ecopoint_id' => $ecopointid,
            ':category_id' => $categoryId
        ]);

        return $stmt->fetchColumn() > 0;
    }

    public function createSchedule($data)
    {
        $sql = "INSERT INTO schedules (
                    protocol,
                    citizen_name,
                    citizen_email,
                    ecopoint_id,
                    category_id,
                    weight_kg,
                    ecopoints_earned,
                    scheduled_date,
                    status
                ) VALUES (
                    :protocol,
                    :citizen_name,
                    :citizen_email,
                    :ecopoint_id,
                    :category_id,
                    :weight_kg,
                    :ecopoints_earned,
                    :scheduled_date,
                    :status
                )";

        $stmt = $this->pdo->prepare($sql);

        return $stmt->execute([
            ':protocol' => $data['protocol'],
            ':citizen_name' => $data['citizen_name'],
            ':citizen_email' => $data['citizen_email'],
            ':ecopoint_id' => $data['ecopoint_id'],
            ':category_id' => $data['category_id'],
            ':weight_kg' => $data['weight_kg'],
            ':ecopoints_earned' => $data['ecopoints_earned'],
            ':scheduled_date' => $data['scheduled_date'],
            ':status' => 'Pendente'
        ]);
    }

    public function protocolExists($protocol)
    {
        $stmt = $this->pdo->prepare("SELECT COUNT(*) FROM schedules WHERE protocol = :protocol");
        $stmt->execute([':protocol' => $protocol]);

        return $stmt->fetchColumn() > 0;
    }

    public function ecopointExists($ecopointId)
    {
        $stmt = $this->pdo->prepare("SELECT COUNT(*) FROM ecopoints WHERE id = :id");
        $stmt->execute([':id' => $ecopointId]);

        return $stmt->fetchColumn() > 0;
    }

    // Formato ECO-2026-XXXXX (5 caracteres alfanuméricos aleatórios), único no banco
    public function generateProtocol()
    {
        $characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

        do {
            $code = '';
            for ($i = 0; $i < 5; $i++) {
                $code .= $characters[random_int(0, strlen($characters) - 1)];
            }
            $protocol = 'ECO-2026-' . $code;
        } while ($this->protocolExists($protocol));

        return $protocol;
    }

    public function calculatePoints($weight, $pointsPerKg)
    {
        return (int) round($weight * $pointsPerKg);
    }

    public function registerSchedule($data)
    {
        $category = $this->findCategoryById($data['category_id']);

        if (!$category) {
            return false;
        }

        $acceptsCategory = $this->EcoAcceptsCategory(
            $data['ecopoint_id'],
            $data['category_id']
        );

        if (!$acceptsCategory) {
            return false;
        }

        $data['protocol'] = $this->generateProtocol();
        $data['ecopoints_earned'] = $this->calculatePoints(
            $data['weight_kg'],
            $category['points_per_kg']
        );

        $created = $this->createSchedule($data);

        if (!$created) {
            return false;
        }

        return [
            'protocol' => $data['protocol'],
            'ecopoints_earned' => $data['ecopoints_earned'],
            'status' => 'Pendente'
        ];
    }

    public function findScheduleByProtocolOrId($protocol, $scheduleId)
    {
        if (!empty($protocol)) {
            $sql = "SELECT * FROM schedules WHERE protocol = :protocol LIMIT 1";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute([':protocol' => trim($protocol)]);
        } else {
            $sql = "SELECT * FROM schedules WHERE id = :id LIMIT 1";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute([':id' => (int) $scheduleId]);
        }

        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function updatePhoto($scheduleId, $photoPath)
    {
        $sql = "UPDATE schedules SET photo_path = :photo_path WHERE id = :id";
        $stmt = $this->pdo->prepare($sql);

        return $stmt->execute([
            ':photo_path' => $photoPath,
            ':id' => (int) $scheduleId
        ]);
    }

    // Tarefa 5: Buscar histórico de agendamentos pelo e-mail do cidadão
    public function findByCitizenEmail($email)
    {
        $sql = "SELECT 
                    s.id,
                    s.protocol,
                    s.citizen_name,
                    s.citizen_email,
                    s.ecopoint_id,
                    e.name AS ecopoint_name,
                    e.neighborhood AS ecopoint_neighborhood,
                    s.category_id,
                    c.name AS category_name,
                    s.weight_kg,
                    s.ecopoints_earned,
                    s.scheduled_date,
                    s.status,
                    s.photo_path,
                    s.created_at
                FROM schedules s
                INNER JOIN ecopoints e ON s.ecopoint_id = e.id
                INNER JOIN categories c ON s.category_id = c.id
                WHERE s.citizen_email = :email
                ORDER BY s.created_at DESC, s.id DESC";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':email' => trim($email)]);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
