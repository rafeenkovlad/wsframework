<?php

declare(strict_types=1);

namespace Package\NatsClientFacade\Runtime;

final class NatsRuntime
{
    private static ?SleeperInterface $sleeper = null;
    private static ?MutexInterface $mutex = null;

    public static function configure(SleeperInterface $sleeper, MutexInterface $mutex): void
    {
        self::$sleeper = $sleeper;
        self::$mutex = $mutex;
    }

    public static function sleeper(): SleeperInterface
    {
        return self::$sleeper ??= new UnconfiguredSleeper();
    }

    public static function mutex(): MutexInterface
    {
        return self::$mutex ??= new UnconfiguredMutex();
    }

    public static function reset(): void
    {
        self::$sleeper = null;
        self::$mutex = null;
    }
}
