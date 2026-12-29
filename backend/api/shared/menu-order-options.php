<?php

function menu_order_delivery_zones(): array
{
    return [
        'resort' => [
            'label' => 'At the resort (room/table)',
            'fee_pesos' => 0,
            'estimated' => false,
        ],
        'general_luna' => [
            'label' => 'General Luna area',
            'fee_pesos' => 100,
            'estimated' => true,
        ],
        'dapa_pilar' => [
            'label' => 'Dapa / Pilar area',
            'fee_pesos' => 200,
            'estimated' => true,
        ],
        'other_siargao' => [
            'label' => 'Other Siargao area',
            'fee_pesos' => 300,
            'estimated' => true,
        ],
        'outside_siargao' => [
            'label' => 'Outside Siargao (staff must confirm)',
            'fee_pesos' => null,
            'estimated' => true,
        ],
    ];
}
