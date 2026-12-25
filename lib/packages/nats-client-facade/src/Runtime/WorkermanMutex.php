<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Runtime;

/**
 * No-op мьютекс для Workerman blocking-архитектуры.
 *
 * В Workerman каждый воркер — изолированный процесс, синхронный, без конкурентных корутин внутри одного воркера.
 * Поэтому lock/unlock — пустые операции (всегда успешны), гонок между операциями $client->publish() нет.
 *
 * Если в будущем Workerman интегрируют Fiber/Revolt — заменить на реальный mutex (например, через flock или Channel).
 */
final class WorkermanMutex implements MutexInterface
{
    public function lock(string $key): bool
    {
        return true; // В blocking-архитектуре гонок нет, всегда успешно
    }

    public function unlock(string $key): void
    {
        // No-op: ничего не делаем, т.к. lock тоже пустой
    }
}
