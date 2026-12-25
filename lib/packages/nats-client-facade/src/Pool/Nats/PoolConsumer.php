<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Pool\Nats;

use Basis\Nats\Consumer\Consumer;
use Basis\Nats\Queue;
use RuntimeException;

final class PoolConsumer
{
    /**
     * @var array<string, ConsumerEntry>
     */
    private static array $consumers = [];

    public static function register(string $name, Consumer $consumer, Queue $queue): void
    {
        self::$consumers[$name] = new ConsumerEntry($name, $consumer, $queue);
        echo "+1 added nats consumer, total amount: " . self::count() . " \n";
    }

    public static function get(string $name): ?ConsumerEntry
    {
        return self::$consumers[$name] ?? null;
    }

    public static function consumer(string $name): Consumer
    {
        return self::require($name)->consumer();
    }

    public static function queue(string $name): Queue
    {
        return self::require($name)->queue();
    }

    public static function unset(string $name): void
    {
        if (!isset(self::$consumers[$name])) {
            return;
        }

        unset(self::$consumers[$name]);
        echo "-1 remove nats consumer, total amount: " . self::count() . " \n";
    }

    public static function count(): int
    {
        return count(self::$consumers);
    }

    private static function require(string $name): ConsumerEntry
    {
        return self::$consumers[$name]
            ?? throw new RuntimeException(sprintf('NATS consumer "%s" is not initialized.', $name));
    }
}
