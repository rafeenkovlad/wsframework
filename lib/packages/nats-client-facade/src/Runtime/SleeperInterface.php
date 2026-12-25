<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Runtime;

interface SleeperInterface
{
    public function sleep(float $seconds): void;
}
