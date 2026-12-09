<?php

class Schedule
{
    private $id;
    private $protocol;
    private $citizenName;
    private $citizenEmail;
    private $ecopointId;
    private $categoryId;
    private $weightKg;
    private $ecopointsEarned;
    private $scheduledDate;
    private $status;
    private $photoPath;

    public function __construct($data = [])
    {
        $this->id = $data['id'] ?? null;
        $this->protocol = $data['protocol'] ?? null;
        $this->citizenName = $data['citizen_name'] ?? null;
        $this->citizenEmail = $data['citizen_email'] ?? null;
        $this->ecopointId = $data['ecopoint_id'] ?? null;
        $this->categoryId = $data['category_id'] ?? null;
        $this->weightKg = $data['weight_kg'] ?? null;
        $this->ecopointsEarned = $data['ecopoints_earned'] ?? null;
        $this->scheduledDate = $data['scheduled_date'] ?? null;
        $this->status = $data['status'] ?? 'Pendente';
        $this->photoPath = $data['photo_path'] ?? null;
    }
}
