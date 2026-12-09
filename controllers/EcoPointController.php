<?php

require_once __DIR__ . "/../repositories/EcopointRepository.php";

class EcopointController {
    private $repository;

    public function __construct($pdo) {
        $this->repository = new EcopointRepository($pdo);
    }

    public function listar() {
        $category_id = isset($_GET['category_id']) ? $_GET['category_id'] : null;
        $neighborhood = isset($_GET['neighborhood']) ? $_GET['neighborhood'] : null;

        $ecopoints = $this->repository->getAll($category_id, $neighborhood);

        header("Content-Type: application/json; charset=utf-8");
        echo json_encode($ecopoints, JSON_UNESCAPED_UNICODE);
    }
}
