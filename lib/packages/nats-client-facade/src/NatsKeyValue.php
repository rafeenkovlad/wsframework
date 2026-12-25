<?php

declare(strict_types=1);

namespace Package\NatsClientFacade;

use Basis\Nats\KeyValue\Bucket;
use Basis\Nats\KeyValue\Entry;
use Basis\Nats\KeyValue\Status;
use Package\NatsClientFacade\Runtime\NatsRuntime;
use Throwable;

readonly class NatsKeyValue implements NatsKeyValueInterface
{
    public function __construct(
        private Bucket $bucket,
        private ?string $mutexKey = null,
    ) {
    }

    public function get(string $key): ?string
    {
        return static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->get($key)),
        );
    }

    public function getEntry(string $key): ?Entry
    {
        return static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->getEntry($key)),
        );
    }

    public function getAll(): array
    {
        return static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->getAll()),
        );
    }

    public function put(string $key, string $value): int
    {
        return static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->put($key, $value)),
        );
    }

    public function update(string $key, string $value, int $revision): int
    {
        return static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->update($key, $value, $revision)),
        );
    }

    public function delete(string $key): void
    {
        static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->delete($key)),
        );
    }

    public function purge(string $key): void
    {
        static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->purge($key)),
        );
    }

    public function getStatus(): Status
    {
        return static::retryConnection(
            fn () => $this->withMutex(fn () => $this->bucket->getStatus()),
        );
    }

    /**
     * @template T
     * @param callable(): T $callback
     * @return T
     */
    private function withMutex(callable $callback): mixed
    {
        $mutex = NatsRuntime::mutex();
        $key = $this->resolveMutexKey();
        $locked = $mutex->lock($key);

        try {
            return $callback();
        } finally {
            if ($locked) {
                $mutex->unlock($key);
            }
        }
    }

    private function resolveMutexKey(): string
    {
        if ($this->mutexKey !== null) {
            return $this->mutexKey;
        }

        return 'nats_key_value_mutex_' . spl_object_id($this->bucket->client);
    }

    /**
     * @param callable $fn
     * @param int $maxAttempts
     * @return mixed
     * @throws Throwable
     */
    private static function retryConnection(callable $fn, int $maxAttempts = 5): mixed
    {
        $lastException = null;

        for ($attempt = 1; $attempt <= $maxAttempts; ++$attempt) {
            try {
                return $fn();
            } catch (\Throwable $e) {
                $lastException = $e;
                echo "Nats KV connection failed, attempt: {$attempt}/{$maxAttempts} — {$e->getMessage()}\n";

                if ($attempt < $maxAttempts) {
                    $delay = min($attempt * $attempt, 10);
                    NatsRuntime::sleeper()->sleep((float) $delay);
                }
            }
        }

        throw $lastException;
    }
}