<?php

declare(strict_types=1);

namespace Package\NatsClientFacade;

use Package\NatsClientFacade\Pool\Nats\PoolBucket;
use Package\NatsClientFacade\Pool\Nats\PoolConsumer;
use Package\NatsClientFacade\Pool\Nats\PoolSubject;
use Basis\Nats\Client;
use Basis\Nats\Configuration;
use Basis\Nats\Consumer\Consumer;
use Basis\Nats\Consumer\Configuration as ConsumerConfiguration;
use Basis\Nats\Message\Msg;
use Basis\Nats\Queue;
use Basis\Nats\Stream\ConsumerLimits;
use Basis\Nats\Stream\RetentionPolicy;
use Basis\Nats\Stream\StorageBackend;
use Basis\Nats\Stream\Stream;
use Package\NatsClientFacade\Exception\NatsUnknownProtocolException;
use Package\NatsClientFacade\Runtime\NatsRuntime;
use Throwable;

class NatsClient
{
    readonly private ?Client $client;

    /**
     * @var array<string, NatsKeyValueInterface>
     */
    private array $buckets = [];
    /**
     * @var array<array-key,Stream>
     */
    private array $streams = [];

    /**
     * @param array<array<array-key, string, array-key, string>> $config
     */
    private function __construct(private readonly array $config)
    {
    }

    /**
     * Инфраструктура: соединение + cleanup + стримы + cleanup consumers.
     * Для main() — один раз при старте.
     */
    public static function initInfrastructure(array $config): static
    {
        $bootstrapClient = new static($config);
        $bootstrapClient
            ->connection()
            ->cleanupOrphanStreams()
            ->cleanupOrphanConsumers()
            ->prepareStreamsWithSubjects();

        return $bootstrapClient;
    }

    /**
     * Создаёт отдельный publisher client на каждый subject.
     * @throws Throwable
     */
    public static function initPublishers(array $config): static
    {
        $bootstrapClient = new static($config);
        $bootstrapClient->connection();

        foreach ($config as $subjectConfig) {
            $subjectName = $subjectConfig['subject'];
            $publisher = new static([$subjectConfig]);
            $publisher->connection();
            $bootstrapClient->registerPublisherSubject($subjectName, $publisher);
        }

        return $bootstrapClient;
    }

    /**
     * Регистрирует отдельный NatsClient (connection) на каждое имя KV bucket в PoolBucket.
     *
     * @param array<array-key, mixed> $config
     * @param list<string> $bucketNames
     */
    public static function initKvBuckets(array $config, array $bucketNames): static
    {
        $bootstrapClient = new static($config);
        $bootstrapClient->connection();

        foreach ($bucketNames as $bucketName) {
            static::ensureKvBucket($bucketName, $config);
        }

        return $bootstrapClient;
    }

    /**
     * Lazy: один connection на bucket, если ещё не в PoolBucket.
     *
     * @param array<array-key, mixed> $config
     */
    public static function ensureKvBucket(string $bucketName, array $config = []): void
    {
        if (PoolBucket::get($bucketName) !== null) {
            return;
        }

        $kvClient = new static($config);
        $kvClient->connection();
        PoolBucket::register($bucketName, $kvClient);
    }

    /**
     * Только соединение + консумер, без cleanup/стримов.
     * Для factoryListener() — каждая корутина создаёт свой клиент.
     */
    public static function initConsumer(array $config): static
    {
        return new static($config)
            ->connection()
            ->initConsumers();
    }

    private function connection(): static
    {
        $configuration = new Configuration(
            [
                'host' => $_ENV['APP_NATS_HOST'],
                'jwt' => null,
                'lang' => 'php',
                'pass' => null,
                'pedantic' => false,
                'port' => (int)$_ENV['APP_NATS_PORT'],
                'reconnect' => true,
                'timeout' => 10,
                'token' => null,
                'user' => null,
                'nkey' => null,
                'verbose' => false,
            ],
        );

        $this->client = new Client($configuration);
        echo "nats client started \n";
        return $this;
    }

    private function prepareStreamsWithSubjects(): static
    {
        $streamBySubjects = [];
        foreach ($this->config as ['stream' => $stream, 'subject' => $subject]) {
            $streamBySubjects[$stream][] = $subject;
        }

        echo "[prepareStreams] config: " . json_encode($this->config) . "\n";
        echo "[prepareStreams] grouped: " . json_encode($streamBySubjects) . "\n";

        foreach ($streamBySubjects as $stream => $subjects) {
            echo "[prepareStreams] creating stream '{$stream}' with subjects: " . json_encode($subjects) . "\n";
            try {
                $this->createStream($stream, $subjects);
                echo "[prepareStreams] stream '{$stream}' OK\n";
            } catch (\Throwable $e) {
                echo "[prepareStreams] stream '{$stream}' FAILED: {$e->getMessage()}\n";
                throw $e;
            }
        }

        return $this;
    }

    /**
     * Привязывает subject к локальному publisher client.
     */
    private function registerPublisherSubject(string $subjectName, NatsClient $publisherClient): void
    {
        PoolSubject::register($subjectName, $publisherClient);
    }

    /**
     * @return $this
     */
    private function initConsumers(): static
    {
        foreach ($this->config as $entry) {
            ['stream' => $stream, 'consumer' => $consumerName, 'subject' => $subjectName] = $entry;
            $ackWait = $entry['ackWait'] ?? null;

            $this->waitForStream($stream);

            $consumerConfig = new ConsumerConfiguration(
                $stream,
                $consumerName,
            );
            $consumerConfig->setSubjectFilter($subjectName);
            if ($ackWait !== null) {
                $consumerConfig->setAckWait($ackWait);
            }

            $consumer = new Consumer(
                $this->client,
                $stream,
                $consumerName,
            );
            $consumer->setConfiguration($consumerConfig);

            if (!$consumer->exists()) {
                $consumer->create();
            } elseif ($ackWait !== null && $this->consumerAckWaitDiffers($consumer, $ackWait)) {
                // durable-консьюмер не обновляется через create() при существовании —
                // пересоздаём, чтобы применить новый ack_wait (стрим WORK_QUEUE хранит сообщения отдельно).
                $consumer->delete();
                $consumer->create();
            }

            PoolConsumer::register($consumerName, $consumer, $consumer->getQueue());
        }

        echo "nats consumers started \n";
        return $this;
    }

    /**
     * Ждёт появления стрима (создаётся в initInfrastructure() другим процессом).
     */
    private function waitForStream(string $streamName, int $maxAttempts = 10): void
    {
        $stream = $this->client->getApi()->getStream($streamName);

        for ($attempt = 1; $attempt <= $maxAttempts; ++$attempt) {
            if ($stream->exists()) {
                return;
            }
            echo "Waiting for stream '{$streamName}', attempt {$attempt}/{$maxAttempts}\n";
            NatsRuntime::sleeper()->sleep((float) min($attempt, 5));
        }

        throw new \RuntimeException("Stream '{$streamName}' not found after {$maxAttempts} attempts");
    }

    /**
     * Сравнивает текущий ack_wait существующего консьюмера с желаемым (наносекунды).
     * При недоступности/неоднозначности info считаем, что значение различается, чтобы пересоздать консьюмер.
     */
    private function consumerAckWaitDiffers(Consumer $consumer, int $desiredAckWait): bool
    {
        try {
            $currentAckWait = $consumer->info()->config->ack_wait ?? null;
        } catch (\Throwable $e) {
            echo "Failed to read consumer info for ack_wait check: {$e->getMessage()}\n";
            return true;
        }

        return (int)$currentAckWait !== $desiredAckWait;
    }

    /**
     * @param string $name
     * @return Consumer
     */
    public static function getConsumer(string $name): Consumer
    {
        return PoolConsumer::consumer($name);
    }

    /**
     * @param string $name
     * @return Queue
     */
    public static function getConsumerQueue(string $name): Queue
    {
        return PoolConsumer::queue($name);
    }

    /**
     * Цикл чтения сообщений из NATS consumer.
     * Не управляет ack/nack — это ответственность callback-а.
     */
    public function on(Consumer $consumer, Queue $queue, callable $callback): void
    {
        /** @var Msg|null $msg */
        while ($msg = $queue->fetch()) {

            if ($msg->payload->isEmpty()) {
                $this->replyEmpty($msg);
                continue;
            }

            call_user_func($callback, $msg);
        }
    }

    /**
     * @param callable $fn
     * @param int $maxAttempts
     * @return mixed
     * @throws Throwable
     */
    private static function retryConnection(callable $fn, int $maxAttempts = 5): mixed
    {
        $lastException = null;

        for ($attempt = 1; $attempt <= $maxAttempts; ++$attempt) {
            try {
                return $fn();
            } catch (NatsUnknownProtocolException $e) {
                throw $e;
            } catch (\Throwable $e) {
                $lastException = $e;
                echo "Nats connection failed, attempt: {$attempt}/{$maxAttempts} — {$e->getMessage()}\n";

                if ($attempt < $maxAttempts) {
                    $delay = min($attempt * $attempt, 10);
                    NatsRuntime::sleeper()->sleep((float) $delay);
                }
            }
        }

        throw $lastException;
    }

    /**
     * @param mixed $data
     * @param string $subject
     * @return void
     * @throws Throwable
     */
    public function publish(mixed $data, string $subject): void
    {
        try {
            $this->dispatchPublish($data, $subject);
        } catch (NatsUnknownProtocolException $e) {
            $this->recreatePublisher($subject)->dispatchPublish($data, $subject);
        }
    }

    /**
     * Выполняет request/reply на отдельном connection.
     *
     * @return mixed
     */
    public function request(mixed $data, string $subject): mixed
    {
        try {
            return $this->dispatchRequest($data, $subject);
        } catch (NatsUnknownProtocolException $e) {
            return $this->recreatePublisher($subject)->dispatchRequest($data, $subject);
        }
    }

    /**
     * @throws Throwable
     */
    private function dispatchPublish(mixed $data, string $subject): void
    {
        static::retryConnection(function () use ($data, $subject): void {
            $this->withMutex(function () use ($data, $subject): void {
                try {
                    $this->client->publish($subject, $data);
                } catch (\Throwable $e) {
                    if (NatsUnknownProtocolException::matches($e)) {
                        throw new NatsUnknownProtocolException($subject, $e);
                    }
                    throw $e;
                }
            });
        });
    }

    /**
     * @return mixed
     * @throws Throwable
     */
    private function dispatchRequest(mixed $data, string $subject): mixed
    {
        return static::retryConnection(function () use ($data, $subject): mixed {
            return $this->withMutex(function () use ($data, $subject): mixed {
                try {
                    return $this->client->dispatch($subject, $data);
                } catch (\Throwable $e) {
                    if (NatsUnknownProtocolException::matches($e)) {
                        throw new NatsUnknownProtocolException($subject, $e);
                    }
                    throw $e;
                }
            });
        });
    }

    /**
     * Пересоздаёт publisher только для указанного subject и подменяет его
     * в пуле, не затрагивая остальные publisher'ы.
     */
    private function recreatePublisher(string $subject): NatsClient
    {
        $publisher = new static($this->config);
        $publisher->connection();

        PoolSubject::replaceClient($subject, $publisher);

        return $publisher;
    }

    public function ackMessage(Msg $msg): void
    {
        $this->withMutex(function () use ($msg): void {
            $this->assertOwnMessageClient($msg);
            $msg->ack();
        });
    }

    public function nackMessage(Msg $msg, float $delay = 0): void
    {
        $this->withMutex(function () use ($msg, $delay): void {
            $this->assertOwnMessageClient($msg);
            $msg->nack($delay);
        });
    }

    public function replyEmpty(Msg $msg): void
    {
        if ($msg->replyTo === null || $msg->replyTo === '') {
            return;
        }

        $this->withMutex(function () use ($msg): void {
            $client = $this->assertOwnMessageClient($msg);
            $client->publish($msg->replyTo, '');
        });
    }

    public function wrapMessage(Msg $msg): NatsIncomingMessage
    {
        return new NatsIncomingMessage($this, $msg);
    }

    public function getStreamInfo(string $name): object
    {
        return $this->withMutex(fn (): object => $this->client->getApi()->getStream($name)->info());
    }

    public function getConsumerInfo(string $streamName, string $consumerName): object
    {
        return $this->withMutex(fn (): object => $this->client->getApi()
            ->getStream($streamName)
            ->getConsumer($consumerName)
            ->info());
    }

    public function bucket(string $name): NatsKeyValueInterface
    {
        if (!isset($this->buckets[$name])) {
            $this->buckets[$name] = new NatsKeyValue(
                $this->client->getApi()->getBucket($name),
                $this->mutexKey(),
            );
        }

        return $this->buckets[$name];
    }

    private function createStream(string $name, array $subjects): void
    {
        if (!array_key_exists($name, $this->streams)) {
            $stream = $this->client->getApi()->getStream($name);
            $this->streams[$name] = $stream;
            $subjects = array_values(
                array_unique([...$stream->getConfiguration()->getSubjects(), ...$subjects]),
            );

            $stream
                ->getConfiguration()
                ->setRetentionPolicy(RetentionPolicy::WORK_QUEUE)
                ->setStorageBackend(StorageBackend::FILE)
                ->setSubjects($subjects)
                ->setConsumerLimits([
                    ConsumerLimits::MAX_ACK_PENDING => 0,
                    ConsumerLimits::INACTIVE_THRESHOLD => 0,
                ]);

            if ($stream->exists()) {
                $stream->update();
            } else {
                $stream->create();
            }
        }
    }

    /**
     * Удаляет stream'ы из NATS, которых нет в текущем конфиге.
     * Решает проблему "subjects overlap with an existing stream"
     * при переходе от multi-stream к single-stream архитектуре.
     **/
    private function cleanupOrphanStreams(): static
    {
        $existingStreams = $this->client->getApi()->getStreamNames();
        $activeStreamNames = [];
        foreach ($this->config as ['stream' => $stream]) {
            $activeStreamNames[] = $stream;
        }

        echo "[cleanup] existing streams in NATS: " . json_encode($existingStreams) . "\n";
        echo "[cleanup] active streams in config: " . json_encode(array_unique($activeStreamNames)) . "\n";

        $streamsForDelete = array_diff($existingStreams, $activeStreamNames);
        $streamsForDelete = array_filter($streamsForDelete, fn(string $name) => !str_starts_with($name, 'KV_'));

        echo "[cleanup] streams to delete: " . json_encode(array_values($streamsForDelete)) . "\n";

        foreach ($streamsForDelete as $streamDel) {
            $stream = $this->client->getApi()->getStream($streamDel);
            $stream->delete();
            echo "[cleanup] deleted orphan stream: {$streamDel}\n";
        }

        return $this;
    }

    /**
     * @return $this
     */
    private function cleanupOrphanConsumers(): static
    {
        $activeConsumerNames = [];
        foreach ($this->config as ['stream' => $stream, 'consumer' => $name]) {
            $activeConsumerNames[$stream][] = $name;
        }

        foreach ($activeConsumerNames as $streamName => $activeConsumers) {
            $streamObj = $this->client->getApi()->getStream($streamName);
            if (!$streamObj->exists()) {
                continue;
            }
            $existingConsumers = $streamObj->getConsumerNames();
            foreach ($existingConsumers as $consumerName) {
                if (!in_array($consumerName, $activeConsumers)) {
                    $consumer = $streamObj->getConsumer($consumerName);
                    $consumer->delete();
                    echo "deleted orphan consumer: {$consumerName}\n";
                }
            }
        }

        return $this;
    }

    /**
     * @template T
     * @param callable(): T $callback
     * @return T
     */
    private function withMutex(callable $callback): mixed
    {
        $mutex = NatsRuntime::mutex();
        $key = $this->mutexKey();
        $locked = $mutex->lock($key);

        try {
            return $callback();
        } finally {
            if ($locked) {
                $mutex->unlock($key);
            }
        }
    }

    private function mutexKey(): string
    {
        return 'nats_client_mutex_' . spl_object_id($this);
    }

    private function assertOwnMessageClient(Msg $msg): Client
    {
        $client = $msg->getClient();
        if ($client === null) {
            throw new \LogicException('NATS message client is not initialized.');
        }

        if (!isset($this->client) || $client !== $this->client) {
            throw new \LogicException('NATS message belongs to another client instance.');
        }

        return $client;
    }

    /**
     * Backward-compatibility: создаёт клиент только с connection, без стримов/консьюмеров.
     * В wsframework используется для KVNatsBucket — доступ только к KV, без JetStream-очередей.
     */
    public static function initKV(): static
    {
        return new static([])->connection();
    }

}
