# AI Hubs — восемь AI-хабов в одном бандле

Один бандл для DeepSeek Harness: объявляет маршруты `llm-pi-ai` для восьми OpenAI-совместимых
хабов, добавляет карточку настроек со ссылками на панели (реферальные ссылки автора, с
дисклеймером) и шорткоды-команды для переключения модели сессии.

## Почему один общий экземпляр `llm-pi-ai`

Отдельные экземпляры `llm-pi-ai` в DSH 0.2.2-rc.5 конфликтуют: каждый регистрирует весь
встроенный каталог провайдеров, и второй экземпляр падает с
`configurable provider "amazon-bedrock" is already declared`. Поэтому бандл не создаёт
дополнительных экземпляров, а дополняет **общую строку `llm-pi-ai`** маршрутами всех хабов.
Профильный патч пользователя (если он задаёт свои маршруты) остаётся главнее.

## Хабы и разделы

| Хаб | Провайдеры (разделы) | Ключ |
|---|---|---|
| AITunnel | `aitunnel`, `-architect`, `-design`, `-image`, `-video` | `AITUNNEL_API_KEY` |
| Polza.ai | `polza-text`, `-architect`, `-design`, `-image`, `-video` | `POLZA_AI_API_KEY` |
| GenAPI | `genapi-text`, `-architect`, `-design`, `-image`, `-video` | `GENAPI_API_KEY` |
| ruGPT | `rugpt-text`, `-architect`, `-design` | `RUGPT_API_KEY` |
| ChadGPT | `chadgpt-text`, `-architect`, `-design` | `CHADGPT_API_KEY` |
| BotHub | `bothub-text`, `-architect`, `-design`, `-image`, `-video` | `BOTHUB_API_KEY` |
| provod.ai | `provod-text`, `-architect`, `-design`, `-image`, `-video` | `PROVOD_API_KEY` |
| GPTunnel | `gptunnel-text`, `-architect`, `-design`, `-image`, `-video` | `GPTUNNEL_API_KEY` |

Итого 36 маршрутов. Каждый раздел — отдельный провайдер с моделями, контекстом и лимитом
вывода из каталога хаба.

## Установка

1. Удалите отдельные бандлы хабов (например, `dsh-aitunnel-models`, `dsh-polza-models`, …),
   если они установлены: они тоже переопределяют строку `llm-pi-ai`, и порядок слоёв решает,
   какой набор маршрутов победит.
2. Установите этот бандл: Настройки → Плагины → `dsh-ai-hubs-models` (или
   `plugin_manager install_bundle` с путём к пакету).
3. Введите ключи на странице «Модели» — они хранятся в хранилище учётных данных профиля,
   в файлах плагина ключей нет.
4. Перезапустите DSH.

## Шорткоды

Команды в композере переключают провайдера и модель сессии, не создавая сообщение модели:

- AITunnel: `/at-txt`, `/at-arh`, `/at-dsg`, `/at-img`, `/at-vid`;
- Polza: `/pz-txt`, `/pz-arh`, `/pz-dsg`, `/pz-img`, `/pz-vid`;
- GenAPI: `/gapi-txt`, `/gapi-arh`, `/gapi-dsg`, `/gapi-img`, `/gapi-vid`;
- ruGPT: `/rg-txt`, `/rg-arh`, `/rg-dsg`;
- ChadGPT: `/cg-txt`, `/cg-arh`, `/cg-dsg`;
- BotHub: `/bh-txt`, `/bh-arh`, `/bh-dsg`, `/bh-img`, `/bh-vid`;
- provod.ai: `/pv-txt`, `/pv-arh`, `/pv-dsg`, `/pv-img`, `/pv-vid`;
- GPTunnel: `/gt-txt`, `/gt-arh`, `/gt-dsg`, `/gt-img`, `/gt-vid`.

## Свой раздел

1. В `~/.dsh/profiles/<profile>/cordis.patch.yml` добавьте провайдера в раздел `providers`
   строки `llm-pi-ai` профиля:

```yaml
- id: llm-pi-ai
  name: '@deepseek-ai/dsh-llm-pi-ai'
  config:
    providers:
      my-route:
        displayName: Мой раздел
        api: openai-completions
        baseURL: https://example.com/v1
        apiKeyEnv: MY_KEY
        models:
          - id: my-model
            name: My Model
            contextWindow: 128000
            maxTokens: 32000
            input: [text]
```

2. Допишите шорткод строкой `tag=provider/model` в конфиге плагина
   (Настройки → Плагины → ai-hubs-models → `extra`):

```
my=my-route/my-model
```

## Проверено

- `/models` и авторизация ключами из таблицы — для Polza, GenAPI, ChadGPT, BotHub, provod.ai,
  GPTunnel; список моделей каждого хаба собран из их каталогов;
- живой чат: BotHub и provod.ai; у Polza на момент проверки был нулевой баланс, у ChadGPT
  исчерпана квота — для них проверены каталог и авторизация, но не чат;
- ruGPT: маршруты собраны из локального каталога хаба; список моделей через API получить не
  удалось (анти-бот HTML), живой чат не проверялся.

## Реферальные ссылки

Ссылки на панели хаба в настройках — реферальные: цена для пользователя та же, автор плагина
получает бонус от сервиса. Это указано в карточке настроек.

## Лицензия

MIT.

---

Сделано в [SEO Fortuna](https://seofortuna.ru) — агентство SEO и AI-автоматизации; здесь же лежат остальные плагины DSH.
