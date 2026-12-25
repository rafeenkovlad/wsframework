<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Pool\Nats;

use Basis\Nats\Consumer\Consumer;
use Basis\Nats\Queue;

final readonly class ConsumerEntry
{
    public function __construct(
        private string $name,
        private Consumer $consumer,
        private Queue $queue,
    ) {
    }

    public function name(): string
    {
        return $this->name;
    }

    public function consumer(): Consumer
    {
        return $this->consumer;
    }

    public function queue(): Queue
    {
        return $this->queue;
    }
}
