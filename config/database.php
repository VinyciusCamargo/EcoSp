<?php

class Database
{
    private $host = "localhost";
    private $db = "ecosp_db";
    private $user = "root";
    private $password = "";

    public function __construct()
    {
        // Permite configurar por variáveis de ambiente (hospedagem) sem editar o código
        $this->host = getenv('ECOSP_DB_HOST') ?: $this->host;
        $this->db = getenv('ECOSP_DB_NAME') ?: $this->db;
        $this->user = getenv('ECOSP_DB_USER') ?: $this->user;
        $pass = getenv('ECOSP_DB_PASS');
        $this->password = $pass !== false ? $pass : $this->password;

        // Ou por config/config.local.php (retorna um array com db_host, db_name, db_user, db_pass)
        $local = __DIR__ . '/config.local.php';
        if (is_file($local)) {
            $c = require $local;
            $this->host = $c['db_host'] ?? $this->host;
            $this->db = $c['db_name'] ?? $this->db;
            $this->user = $c['db_user'] ?? $this->user;
            $this->password = $c['db_pass'] ?? $this->password;
        }
    }

    public function connect()
    {
        try {
            return new PDO(
                "mysql:host=$this->host;dbname=$this->db;charset=utf8mb4",
                $this->user,
                $this->password,
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
                ]
            );
        } catch (PDOException $e) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode([
                'success' => false,
                'message' => 'Erro na conexão com o banco de dados.'
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }
}
