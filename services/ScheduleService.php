<?php

require_once __DIR__ . '/../repositories/ScheduleRepository.php';

class ScheduleService
{
    private $scheduleRepository;

    public function __construct($pdo)
    {
        $this->scheduleRepository = new ScheduleRepository($pdo);
    }

    public function validateRequiredFields($data)
    {
        $requiredFields = [
            'citizen_name',
            'citizen_email',
            'ecopoint_id',
            'category_id',
            'weight_kg',
            'scheduled_date'
        ];

        foreach ($requiredFields as $field) {
            if (!isset($data[$field]) || trim((string) $data[$field]) === '') {
                return false;
            }
        }

        return true;
    }

    public function validateEmail($email)
    {
        return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
    }

    public function validateWeight($weight)
    {
        return is_numeric($weight) && (float) $weight > 0;
    }

    public function validateDate($date)
    {
        if (!is_string($date)) {
            return false;
        }

        $dateObject = DateTime::createFromFormat('!Y-m-d', $date);

        if (!$dateObject || $dateObject->format('Y-m-d') !== $date) {
            return false;
        }

        $today = new DateTime('today');
        return $dateObject >= $today;
    }

    // Retorna um array campo => mensagem (vazio se tudo estiver válido)
    public function validateSchedule($data)
    {
        $errors = [];
        $labels = [
            'citizen_name' => 'Informe o nome do cidadão.',
            'citizen_email' => 'Informe o e-mail.',
            'ecopoint_id' => 'Selecione um ecoponto.',
            'category_id' => 'Selecione o tipo de resíduo.',
            'weight_kg' => 'Informe o peso.',
            'scheduled_date' => 'Informe a data de entrega.'
        ];

        foreach ($labels as $field => $message) {
            if (!isset($data[$field]) || trim((string) $data[$field]) === '') {
                $errors[$field] = $message;
            }
        }

        if (!isset($errors['citizen_email']) && !$this->validateEmail($data['citizen_email'])) {
            $errors['citizen_email'] = 'E-mail inválido.';
        }

        foreach (['ecopoint_id', 'category_id'] as $field) {
            if (!isset($errors[$field]) && (!is_numeric($data[$field]) || (int) $data[$field] <= 0)) {
                $errors[$field] = 'Valor inválido.';
            }
        }

        if (!isset($errors['weight_kg']) && !$this->validateWeight($data['weight_kg'])) {
            $errors['weight_kg'] = 'O peso deve ser maior que zero.';
        }

        if (!isset($errors['scheduled_date']) && !$this->validateDate($data['scheduled_date'])) {
            $errors['scheduled_date'] = 'A data deve estar no formato YYYY-MM-DD e não pode ser anterior à data atual.';
        }

        return $errors;
    }

    private function fail($status, $message, $errors = null)
    {
        $result = ['success' => false, 'http' => $status, 'message' => $message];
        if ($errors) {
            $result['errors'] = $errors;
        }
        return $result;
    }

    public function registerSchedule($data)
    {
        $errors = $this->validateSchedule($data);

        if (!empty($errors)) {
            return $this->fail(422, reset($errors), $errors);
        }

        try {
            if (!$this->scheduleRepository->ecopointExists((int) $data['ecopoint_id'])) {
                return $this->fail(422, 'Ecoponto não encontrado.', ['ecopoint_id' => 'Ecoponto não encontrado.']);
            }

            if (!$this->scheduleRepository->findCategoryById((int) $data['category_id'])) {
                return $this->fail(422, 'Categoria não encontrada.', ['category_id' => 'Categoria não encontrada.']);
            }

            if (!$this->scheduleRepository->EcoAcceptsCategory((int) $data['ecopoint_id'], (int) $data['category_id'])) {
                $msg = 'Este ecoponto não recolhe o tipo de resíduo selecionado.';
                return $this->fail(422, $msg, ['category_id' => $msg]);
            }

            $registered = $this->scheduleRepository->registerSchedule($data);

            if (!$registered) {
                return $this->fail(500, 'Não foi possível salvar o agendamento.');
            }

            return [
                'success' => true,
                'http' => 201,
                'message' => 'Agendamento realizado com sucesso!',
                'citizen_name' => trim($data['citizen_name']),
                'citizen_email' => trim($data['citizen_email']),
                'ecopoint_id' => (int) $data['ecopoint_id'],
                'category_id' => (int) $data['category_id'],
                'weight_kg' => (float) $data['weight_kg'],
                'scheduled_date' => $data['scheduled_date'],
                'protocol' => $registered['protocol'],
                'ecopoints_earned' => $registered['ecopoints_earned'],
                'status' => $registered['status']
            ];
        } catch (PDOException $e) {
            return $this->fail(500, 'Não foi possível salvar o agendamento.');
        }
    }

    public function uploadSchedulePhoto($protocol, $scheduleId, $file)
    {
        if (empty($protocol) && empty($scheduleId)) {
            return $this->fail(422, 'Informe o protocolo (protocol) do agendamento.', ['protocol' => 'Informe o protocolo.']);
        }

        if (!$file || !isset($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
            return $this->fail(422, 'Nenhum arquivo de foto válido foi enviado no campo "photo".', ['photo' => 'Selecione uma foto.']);
        }

        $allowedTypes = [
            'image/jpeg' => 'jpg',
            'image/png'  => 'png',
            'image/gif'  => 'gif',
            'image/webp' => 'webp'
        ];

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mimeType = finfo_file($finfo, $file['tmp_name']);
        finfo_close($finfo);

        if (!isset($allowedTypes[$mimeType])) {
            return $this->fail(422, 'Formato de imagem inválido. Envie JPG, PNG, GIF ou WEBP.', ['photo' => 'Formato de imagem inválido.']);
        }

        try {
            $schedule = $this->scheduleRepository->findScheduleByProtocolOrId($protocol, $scheduleId);
        } catch (PDOException $e) {
            return $this->fail(500, 'Erro ao consultar o agendamento.');
        }

        if (!$schedule) {
            return $this->fail(404, 'Agendamento não encontrado para o protocolo informado.');
        }

        // Mantém o nome original; só remove caracteres perigosos e garante extensão de imagem
        $fileName = $this->sanitizeFileName($file['name'], $allowedTypes[$mimeType]);

        $uploadDir = __DIR__ . '/../api/uploads/';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        $destination = $uploadDir . $fileName;

        if (!move_uploaded_file($file['tmp_name'], $destination)) {
            return $this->fail(500, 'Falha ao salvar a imagem no servidor.');
        }

        $relativePath = 'uploads/' . $fileName;

        try {
            $this->scheduleRepository->updatePhoto($schedule['id'], $relativePath);

            return [
                'success' => true,
                'http' => 201,
                'message' => 'Foto do resíduo vinculada com sucesso ao agendamento!',
                'protocol' => $schedule['protocol'],
                'photo_path' => $relativePath
            ];
        } catch (PDOException $e) {
            return $this->fail(500, 'Erro ao atualizar o registro no banco de dados.');
        }
    }

    private function sanitizeFileName($original, $mimeExtension)
    {
        $name = basename(str_replace('\\', '/', (string) $original));
        $name = preg_replace('/[^\p{L}\p{N}._ -]/u', '_', $name);
        $name = ltrim($name, '.');

        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        if ($name === '' || !in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp'], true)) {
            $base = pathinfo($name, PATHINFO_FILENAME);
            // evita nomes como "shell.php.jpg" com extensões intermediárias executáveis
            $name = ($base !== '' ? $base : 'foto') . '.' . $mimeExtension;
        }

        return str_replace('.', '_', pathinfo($name, PATHINFO_FILENAME)) . '.' . strtolower(pathinfo($name, PATHINFO_EXTENSION));
    }

    public function getCitizenHistoryAndBalance($email)
    {
        $email = trim($email);

        if (!$this->validateEmail($email)) {
            return $this->fail(422, 'E-mail inválido.');
        }

        try {
            $schedules = $this->scheduleRepository->findByCitizenEmail($email);
        } catch (PDOException $e) {
            return $this->fail(500, 'Erro ao consultar o histórico do cidadão.');
        }

        if (empty($schedules)) {
            return $this->fail(404, 'Nenhum agendamento encontrado para este e-mail.');
        }

        $totalPoints = 0;
        $totalWeight = 0.0;
        $history = [];

        foreach ($schedules as $item) {
            $points = (int) $item['ecopoints_earned'];
            $weight = (float) $item['weight_kg'];

            // Agendamentos cancelados não contam para saldo nem para quilos reciclados
            if ($item['status'] !== 'Cancelado') {
                $totalPoints += $points;
                $totalWeight += $weight;
            }

            $history[] = [
                'protocol' => $item['protocol'],
                'ecopoint_name' => $item['ecopoint_name'],
                'category_name' => $item['category_name'],
                'weight_kg' => $weight,
                'ecopoints_earned' => $points,
                'scheduled_date' => $item['scheduled_date'],
                'status' => $item['status'],
                'photo_path' => $item['photo_path']
            ];
        }

        return [
            'success' => true,
            'http' => 200,
            'citizen_email' => $email,
            'citizen_name' => $schedules[0]['citizen_name'],
            'total_ecopoints' => $totalPoints,
            'total_weight_recycled_kg' => round($totalWeight, 2),
            'schedules_count' => count($schedules),
            'history' => $history
        ];
    }
}
