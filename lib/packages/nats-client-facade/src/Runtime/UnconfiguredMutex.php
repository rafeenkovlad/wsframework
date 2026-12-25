<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Runtime;

use LogicException;

final class UnconfiguredMutex implements MutexInterface
{
    public function lock(string $key): bool
    {
        throw new LogicException('NATS runtime mutex is not configured.');
    }

    public function unlock(string $key): void
    {
        throw new LogicException('NATS runtime mutex is not configured.');
    }
}
