<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Runtime;

use Workerman\Timer;

/**
 * Workerman-совместимая реализация SleeperInterface через Timer::sleep().
 * В blocking-архитектуре Workerman это блокирует текущий процесс, но не ломает Event Loop,
 * т.к. воркеры изолированы и блокировка одного не влияет на другие.
 */
final class WorkermanSleeper implements SleeperInterface
{
    public function sleep(float $seconds): void
    {
        Timer::sleep($seconds);
    }
}
