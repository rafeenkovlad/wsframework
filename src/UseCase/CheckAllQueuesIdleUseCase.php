<?php

declare(strict_types=1);

namespace WsFramework\UseCase;

use Basis\Nats\KeyValue\Entry;
use GuzzleHttp\Client;
use GuzzleHttp\RequestOptions;
use JsonException;
use WsFramework\Dto\DataTransferObject;
use WsFramework\Dto\UseCase\JobKVDTO;
use WsFramework\Enum\JobType;

/**
 * Проверяет отсутствие активных задач во всех пайплайнах (FFmpeg, Browserless).
 *
 * Обходит KV-бакеты каждого JobType, десериализует JobKVDTO и считает задачи
 * с не-терминальным статусом (всё кроме completed/failed/cancelled).
 * Используется для graceful shutdown — безопасно останавливать процесс только при idle = true.
 *
 * Возвращает:
 *  - idle: bool         — true если activeJobs === 0
 *  - activeJobs: int    — общее число активных задач по всем типам
 *  - breakdown: array   — детализация по JobType (ключ "ffmpeg"|"browserless" => кол-во)
 */
final class CheckAllQueuesIdleUseCase extends AbstractUseCase
{

    private int $idleCountCheckWithTrue = 0;

    /**
     * @return array{idle: bool, activeJobs: int, breakdown: array<string, int>}
     * @throws JsonException|\Throwable
     */
    private function execute(): array
    {
        $totalActive = 0;
        $breakdown = [];

        foreach (JobType::cases() as $jobType) {
            $activeCount = $this->countActiveJobs($jobType);
            $breakdown[$jobType->value] = $activeCount;
            $totalActive += $activeCount;
        }

        $this->idleCountCheckWithTrue = $totalActive === 0 ? $this->idleCountCheckWithTrue + 1 : 0;
        if ($this->idleCountCheckWithTrue >= 3) {
            $this->idleCountCheckWithTrue = 0;
            $this->shutdown();
        }

        return [
            'idle' => $totalActive === 0,
            'activeJobs' => $totalActive,
            'breakdown' => $breakdown,
        ];
    }

    /**
     * @throws JsonException|\Throwable
     */
    private function countActiveJobs(JobType $jobType): int
    {
        $activeCount = 0;
        $entries = $jobType->kvBucket()->getAll();

        /** @var Entry $entry */
        foreach ($entries as $entry) {
            $data = json_decode($entry->value, true, 512, JSON_THROW_ON_ERROR);
            $jobKVDTO = JobKVDTO::createFromArray($data) ?? JobKVDTO::createWithDefaultValues();

            if ($jobKVDTO->status === null) {
                continue;
            }

            $status = $jobType->statusClass()::tryFrom($jobKVDTO->status);

            if ($status !== null && !$status->isTerminal()) {
                $activeCount++;
            }
        }

        return $activeCount;
    }

    /**
     * @return void
     * @throws \GuzzleHttp\Exception\GuzzleException
     */
    private function shutdown(): void
    {
        $serverId = $_ENV['CLOUD_SERVER_ID'] ?? '';
        $apiUrl   = $_ENV['CLOUD_SERVER_API_URL'] ?? '';
        $apiKey   = $_ENV['CLOUD_SERVER_API_KEY'] ?? '';

        if ($serverId === '' || $apiUrl === '' || $apiKey === '') {
            return;
        }

        echo '[' . date('Y-m-d H:i:s') . '] All queues idle — sending shutdown to cloud server #' . $serverId . PHP_EOL;

        $client = new Client(['cookies' => true, 'http_errors' => false]);

        // Получаем CSRF token
        $response = $client->get("{$apiUrl}/", [
            RequestOptions::HEADERS => ['Authorization' => "Bearer {$apiKey}"],
        ]);
        if (!$this->isSuccessfulResponse($response->getStatusCode(), 'CSRF request')) {
            return;
        }

        $csrfToken = '';
        $cookieJar = $client->getConfig('cookies');
        if ($cookieJar instanceof \GuzzleHttp\Cookie\CookieJarInterface) {
            foreach ($cookieJar as $cookie) {
                if ($cookie->getName() === 'csrftoken') {
                    $csrfToken = $cookie->getValue();
                    break;
                }
            }
        }

        // Отправляем команду остановки
        $response = $client->post("{$apiUrl}/api/v2/cloud-servers/{$serverId}/actions/", [
            RequestOptions::ALLOW_REDIRECTS => false,
            RequestOptions::JSON    => ['status' => -1],
            RequestOptions::HEADERS => [
                'Authorization' => "Bearer {$apiKey}",
                'X-CSRFTOKEN' => $csrfToken,
                'Referer' => $apiUrl,
            ],
        ]);

        if ($this->isSuccessfulResponse($response->getStatusCode(), 'Shutdown request')) {
            echo '[' . date('Y-m-d H:i:s') . '] Shutdown request accepted.' . PHP_EOL;
        }
    }

    private function isSuccessfulResponse(int $status, string $operation): bool
    {
        if ($status >= 200 && $status < 300) {
            return true;
        }

        echo '[' . date('Y-m-d H:i:s') . "] {$operation} failed: HTTP {$status}" . PHP_EOL;
        return false;
    }

    /**
     * @param DataTransferObject|null $DTO
     * @param ...$args
     * @return array
     * @throws JsonException
     * @throws \Throwable
     */
    public static function handle(?DataTransferObject $DTO = null, ...$args): array
    {
       return static::create()
            ->execute();
    }
}
