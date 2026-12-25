<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Runtime;

use LogicException;

final class UnconfiguredSleeper implements SleeperInterface
{
    public function sleep(float $seconds): void
    {
        throw new LogicException('NATS runtime sleeper is not configured.');
    }
}
