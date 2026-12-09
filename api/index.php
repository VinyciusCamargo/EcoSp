<?php

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../controllers/CategoryController.php';
require_once __DIR__ . '/../controllers/EcoPointController.php';
require_once __DIR__ . '/../controllers/ScheduleController.php';

// CORS: permite que o front (outro domínio/porta) consuma a API
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept');
header('Content-Type: application/json; charset=utf-8');

date_default_timezone_set('America/Sao_Paulo');

$method = $_SERVER['REQUEST_METHOD'];

// Preflight do navegador
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$database = new Database();
$pdo = $database->connect();

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

$route = preg_replace('#^.*/api#', '', $uri);
$route = rtrim($route, '/');

if ($method === 'GET' && $route === '/categories') {
    $controller = new CategoryController($pdo);
    $controller->listar();
    exit;
}

if ($method === 'GET' && $route === '/ecopoints') {
    $controller = new EcopointController($pdo);
    $controller->listar();
    exit;
}

if ($method === 'POST' && $route === '/schedules') {
    $controller = new ScheduleController($pdo);
    $controller->criar();
    exit;
}

if ($method === 'POST' && $route === '/schedules/upload-photo') {
    $controller = new ScheduleController($pdo);
    $controller->uploadFoto();
    exit;
}

if ($method === 'GET' && preg_match('#^/schedules/citizen/([^/]+)$#', $route, $matches)) {
    $email = rawurldecode($matches[1]);
    $controller = new ScheduleController($pdo);
    $controller->historicoCidadao($email);
    exit;
}

http_response_code(404);
echo json_encode([
    'success' => false,
    'message' => 'Rota não encontrada.'
], JSON_UNESCAPED_UNICODE);
