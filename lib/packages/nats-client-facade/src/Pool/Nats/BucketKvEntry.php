<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Pool\Nats;

use Package\NatsClientFacade\NatsClient;
use Package\NatsClientFacade\NatsKeyValueInterface;

final class BucketKvEntry
{
    public function __construct(
        private readonly string $bucketName,
        private NatsClient $client,
    ) {
    }

    public function bucketName(): string
    {
        return $this->bucketName;
    }

    public function client(): NatsClient
    {
        return $this->client;
    }

    public function replaceClient(NatsClient $client): void
    {
        $this->client = $client;
    }

    public function keyValue(): NatsKeyValueInterface
    {
        return $this->client->bucket($this->bucketName);
    }
}