<?php

declare(strict_types=1);

namespace WsFramework\Service\Video;

use Symfony\Component\Process\Process;

class FfmpegAudioExtractor
{
    private readonly array $config;

    public function __construct(
        private readonly string $filesDirectory = '/var/www/html/public/files/',
        private readonly int $sampleRate = 16000,
        private readonly int $channels = 1,
    ) {
        $this->config = [
            'ffmpeg.binaries' => $_ENV['FFMPEG_BINARY_PATH'] ?? '/usr/local/bin/ffmpeg',
            'timeout' => (int) ($_ENV['FFMPEG_TIMEOUT'] ?? 3600),
        ];
    }

    /**
     * Извлекает звуковую дорожку в WAV 16 kHz моно (pcm_s16le) — формат для STT-транскрибации.
     *
     * @param string $filePath относительный путь (как s3Download.inputFile, напр. "tmp_jobs/{id}/video.mp4")
     * @return string относительный путь к .wav (напр. "tmp_jobs/{id}/video.wav")
     * @throws \RuntimeException
     * @throws \Symfony\Component\Process\Exception\ProcessFailedException
     */
    public function extract(string $filePath): string
    {
        $absolutePath = $this->filesDirectory . $filePath;
        if (!is_file($absolutePath)) {
            throw new \RuntimeException("Input file not found: {$absolutePath}");
        }

        $outputPath = preg_replace('/\.[^.\/]+$/', '', $absolutePath) . '.wav';

        $process = new Process([
            $this->config['ffmpeg.binaries'],
            '-i', $absolutePath,
            '-vn',                            // без видео
            '-ac', (string) $this->channels,   // моно
            '-ar', (string) $this->sampleRate, // 16 kHz — нативно для Whisper
            '-acodec', 'pcm_s16le',            // WAV без потерь
            '-y',                              // перезаписать, идемпотентность при retry
            $outputPath,
        ]);
        $process->setTimeout($this->config['timeout']);
        $process->mustRun();

        if (!is_file($outputPath) || filesize($outputPath) === 0) {
            throw new \RuntimeException("FFmpeg produced empty/missing audio: {$outputPath}");
        }

        return substr($outputPath, strlen($this->filesDirectory));
    }
}
