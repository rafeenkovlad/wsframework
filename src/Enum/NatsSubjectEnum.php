<?php

declare(strict_types=1);

namespace WsFramework\Enum;

use WsFramework\Trait\EnumTrait;

enum NatsSubjectEnum: string
{
    use EnumTrait;

    case S3_DOWNLOAD = 's3Pipeline.download';
    case S3_UPLOAD   = 's3Pipeline.upload';
    case FFMPEG_JOB  = 'ffmpegQueue.addJob';
    case BROWSERLESS_JOB = 'browserlessQueue.addJob';

    public function stream(): NatsStreamEnum
    {
        return match ($this) {
            self::S3_DOWNLOAD => NatsStreamEnum::S3_DOWNLOAD,
            self::S3_UPLOAD   => NatsStreamEnum::S3_UPLOAD,
            self::FFMPEG_JOB  => NatsStreamEnum::FFMPEG_JOB,
            self::BROWSERLESS_JOB => NatsStreamEnum::BROWSERLESS_JOB,
        };
    }

    /**
     * Конфиг для NatsClient::init().
     *
     * @return array{stream: string, name: string, ackWait?: int}
     */
    public function toConfig(): array
    {
        $config = [
            'stream' => $this->stream()->getValue(),
            'name' => $this->getValue(),
        ];

        // ack_wait в наносекундах: если джоба обрабатывается дольше дефолта (30s),
        // NATS делает redelivery. Задаём = timeout + буфер на overhead.
        $ackWait = $this->ackWaitNanoseconds();
        if ($ackWait !== null) {
            $config['ackWait'] = $ackWait;
        }

        return $config;
    }

    /**
     * Возвращает ack_wait в наносекундах для долгих consumer'ов (ffmpeg, browserless).
     * Null = использовать дефолт JetStream (30s).
     */
    private function ackWaitNanoseconds(): ?int
    {
        return match ($this) {
            self::FFMPEG_JOB => (
                ((int)($_ENV['FFMPEG_TIMEOUT'] ?? 3600)) + 60
            ) * 1_000_000_000,
            self::BROWSERLESS_JOB => (
                ((int)($_ENV['BROWSERLESS_CLIENT_TIMEOUT'] ?? 180)) + 60
            ) * 1_000_000_000,
            default => null, // S3_DOWNLOAD/S3_UPLOAD быстрые, дефолт 30s достаточен
        };
    }

    /**
     * Полный конфиг всех subjects для NatsClient::init().
     *
     * @return list<array{stream: string, name: string}>
     */
    public static function allConfigs(): array
    {
        return array_map(
            static fn(self $case): array => $case->toConfig(),
            self::cases(),
        );
    }
}
