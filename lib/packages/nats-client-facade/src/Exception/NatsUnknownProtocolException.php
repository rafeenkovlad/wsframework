<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Exception;

use RuntimeException;
use Throwable;

/**
 * Сигнализирует, что NATS-сервер ответил `-ERR 'Unknown Protocol Operation'`.
 * Библиотека Basis бросает на это нетипизированный \LogicException, поэтому
 * распознаём по тексту через matches() и оборачиваем, чтобы пересоздать
 * publisher по конкретному subject.
 */
class NatsUnknownProtocolException extends RuntimeException
{
    public function __construct(private readonly string $subject, Throwable $previous)
    {
        parent::__construct($previous->getMessage(), (int)$previous->getCode(), $previous);
    }

    public function getSubject(): string
    {
        return $this->subject;
    }

    public static function matches(Throwable $e): bool
    {
        return $e instanceof \LogicException
            && stripos($e->getMessage(), 'Unknown Protocol Operation') !== false;
    }
}
