<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Pool\Nats;

use Package\NatsClientFacade\NatsClient;

final class PublisherSubjectEntry
{
    public function __construct(
        private readonly string $subject,
        private NatsClient $client,
    ) {
    }

    public function subject(): string
    {
        return $this->subject;
    }

    public function client(): NatsClient
    {
        return $this->client;
    }

    public function replaceClient(NatsClient $client): void
    {
        $this->client = $client;
    }

    public function publish(mixed $data): void
    {
        $this->client->publish($data, $this->subject);
    }

    public function request(mixed $data): mixed
    {
        return $this->client->request($data, $this->subject);
    }
}
