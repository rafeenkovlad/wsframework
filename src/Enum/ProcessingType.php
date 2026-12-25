<?php

declare(strict_types=1);

namespace WsFramework\Enum;

use WsFramework\Trait\EnumTrait;

enum ProcessingType: string
{
    use EnumTrait;

    case COMPRESS      = 'compress';
    case AUDIO_EXTRACT = 'audio_extract';

    /**
     * Нормализует строковое значение в валидный case.
     * Дефолт — COMPRESS (обратная совместимость со старыми задачами без processingType).
     *
     * @param string|null $value
     * @return self
     */
    public static function fromString(?string $value): self
    {
        return self::tryFrom($value ?? '') ?? self::COMPRESS;
    }
}
