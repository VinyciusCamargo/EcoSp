<?php

require_once __DIR__ . "/../repositories/CategoryRepository.php";

class CategoryController {
    private $repository;

    public function __construct($pdo) {
        $this->repository = new CategoryRepository($pdo);
    }

    public function listar() {
        $categories = $this->repository->getAll();

        header("Content-Type: application/json; charset=utf-8");
        echo json_encode($categories, JSON_UNESCAPED_UNICODE);
    }
}