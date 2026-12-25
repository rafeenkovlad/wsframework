<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Pool\Nats;

use Package\NatsClientFacade\NatsClient;
use Package\NatsClientFacade\NatsKeyValueInterface;
use RuntimeException;

final class PoolBucket
{
    /**
     * @var array<string, BucketKvEntry>
     */
    private static array $buckets = [];

    public static function register(string $bucketName, NatsClient $client): void
    {
        self::$buckets[$bucketName] = new BucketKvEntry($bucketName, $client);
        echo "+1 added nats kv bucket, total amount: " . self::count() . " \n";
    }

    public static function get(string $bucketName): ?BucketKvEntry
    {
        return self::$buckets[$bucketName] ?? null;
    }

    /**
     * @param array<array-key, mixed> $config
     */
    public static function keyValue(string $bucketName, array $config = []): NatsKeyValueInterface
    {
        if (!isset(self::$buckets[$bucketName])) {
            NatsClient::ensureKvBucket($bucketName, $config);
        }

        return self::require($bucketName)->keyValue();
    }

    public static function replaceClient(string $bucketName, NatsClient $client): void
    {
        self::require($bucketName)->replaceClient($client);
    }

    public static function unset(string $bucketName): void
    {
        if (!isset(self::$buckets[$bucketName])) {
            return;
        }

        unset(self::$buckets[$bucketName]);
        echo "-1 remove nats kv bucket, total amount: " . self::count() . " \n";
    }

    public static function count(): int
    {
        return count(self::$buckets);
    }

    private static function require(string $bucketName): BucketKvEntry
    {
        return self::$buckets[$bucketName]
            ?? throw new RuntimeException(sprintf('NATS KV bucket "%s" is not initialized.', $bucketName));
    }
}