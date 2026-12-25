<?php

declare(strict_types=1);

namespace Package\NatsClientFacade;

use Basis\Nats\Message\Msg;

final readonly class NatsIncomingMessage
{
    public function __construct(
        private NatsClient $client,
        private Msg $message,
    ) {
    }

    public function body(): string
    {
        return $this->message->payload->body;
    }

    public function replyTo(): ?string
    {
        return $this->message->replyTo;
    }

    public function raw(): Msg
    {
        return $this->message;
    }

    public function ack(): void
    {
        $this->client->ackMessage($this->message);
    }

    public function nack(float $delay = 0): void
    {
        $this->client->nackMessage($this->message, $delay);
    }
}
