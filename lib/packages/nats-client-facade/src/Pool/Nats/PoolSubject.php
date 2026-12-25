<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Pool\Nats;

use Package\NatsClientFacade\NatsClient;
use RuntimeException;

final class PoolSubject
{
    /**
     * @var array<string, PublisherSubjectEntry>
     */
    private static array $subjects = [];

    public static function register(string $subject, NatsClient $client): void
    {
        self::$subjects[$subject] = new PublisherSubjectEntry($subject, $client);
        echo "+1 added nats subject, total amount: " . self::count() . " \n";
    }

    public static function get(string $subject): ?PublisherSubjectEntry
    {
        return self::$subjects[$subject] ?? null;
    }

    public static function publish(string $subject, mixed $data): void
    {
        self::require($subject)->publish($data);
    }

    public static function request(string $subject, mixed $data): mixed
    {
        return self::require($subject)->request($data);
    }

    public static function replaceClient(string $subject, NatsClient $client): void
    {
        self::require($subject)->replaceClient($client);
    }

    public static function unset(string $subject): void
    {
        if (!isset(self::$subjects[$subject])) {
            return;
        }

        unset(self::$subjects[$subject]);
        echo "-1 remove nats subject, total amount: " . self::count() . " \n";
    }

    public static function count(): int
    {
        return count(self::$subjects);
    }

    private static function require(string $subject): PublisherSubjectEntry
    {
        return self::$subjects[$subject]
            ?? throw new RuntimeException(sprintf('NATS subject "%s" is not initialized.', $subject));
    }
}
