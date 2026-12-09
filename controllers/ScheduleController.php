<?php

require_once __DIR__ . '/../services/ScheduleService.php';

class ScheduleController
{
    private $service;

    public function __construct($pdo)
    {
        $this->service = new ScheduleService($pdo);
    }



    public function criar()
    {
        header('Content-Type: application/json; charset=utf-8');

        $data = json_decode(file_get_contents('php://input'), true);

        if (!is_array($data)) {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'message' => 'O corpo da requisição deve conter um JSON válido.'
            ], JSON_UNESCAPED_UNICODE);
            return;
        }

        $result = $this->service->registerSchedule($data);
        http_response_code($result['http']);
        unset($result['http']);
        echo json_encode($result, JSON_UNESCAPED_UNICODE);
    }

    public function uploadFoto()
    {
        header('Content-Type: application/json; charset=utf-8');

        $protocol = isset($_POST['protocol']) ? trim($_POST['protocol']) : null;
        $scheduleId = $_POST['schedule_id'] ?? null;
        $file = $_FILES['photo'] ?? null;

        $result = $this->service->uploadSchedulePhoto($protocol, $scheduleId, $file);
        http_response_code($result['http']);
        unset($result['http']);
        echo json_encode($result, JSON_UNESCAPED_UNICODE);
    }

    public function historicoCidadao($email)
    {
        header('Content-Type: application/json; charset=utf-8');

        $result = $this->service->getCitizenHistoryAndBalance($email);
        http_response_code($result['http']);
        unset($result['http']);
        echo json_encode($result, JSON_UNESCAPED_UNICODE);
    }
}
