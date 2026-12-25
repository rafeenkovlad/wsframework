<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Runtime;

interface MutexInterface
{
    public function lock(string $key): bool;

    public function unlock(string $key): void;
}
