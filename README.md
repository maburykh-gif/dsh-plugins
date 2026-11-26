# DSH plugins: AI-хабы, text.ru и пауза

Девять бандлов для [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) в одном
репозитории, плюс индекс маркета, чтобы их можно было ставить из интерфейса.

| Пакет | Что делает |
|---|---|
| [`packages/aitunnel-models`](packages/aitunnel-models) | шлюз AITunnel пятью разделами моделей: тексты, архитектура, дизайн, изображения, видео |
| [`packages/polza-models`](packages/polza-models) | шлюз Polza.ai пятью разделами моделей: тексты, архитектура, дизайн, изображения, видео |
| [`packages/genapi-models`](packages/genapi-models) | чат-шлюз GenAPI тремя разделами: тексты, архитектура, дизайн |
| [`packages/rugpt-models`](packages/rugpt-models) | шлюз ruGPT тремя разделами: тексты, архитектура, дизайн |
| [`packages/chadgpt-models`](packages/chadgpt-models) | API ChadGPT тремя разделами: тексты, архитектура, дизайн |
| [`packages/bothub-models`](packages/bothub-models) | шлюз BotHub четырьмя разделами: тексты, архитектура, дизайн, изображения |
| [`packages/provod-models`](packages/provod-models) | шлюз provod.ai пятью разделами: тексты, архитектура, дизайн, изображения, видео |
| [`packages/textru-unique`](packages/textru-unique) | проверка уникальности через API text.ru: процент, источники, фрагменты под рерайт |
| [`packages/pause-ru`](packages/pause-ru) | пауза перед следующим шагом агента с русским интерфейсом — форк [dsh-pause](https://github.com/better-er/dsh-pause) (MIT) |

## Установка из исходников

```powershell
# из папки пакета — через plugin_manager в вашем профиле
# target: абсолютный путь к packages\<пакет>
```

Ключи не входят в репозиторий: каждый бандл читает свой `apiKeyEnv` из хранилища учётных
данных профиля:

| Пакет | Переменная |
|---|---|
| AITunnel | `AITUNNEL_API_KEY` |
| Polza.ai | `POLZA_AI_API_KEY` |
| GenAPI | `GENAPI_API_KEY` |
| ruGPT | `RUGPT_API_KEY` |
| ChadGPT | `CHADGPT_API_KEY` |
| BotHub | `BOTHUB_API_KEY` |
| provod.ai | `PROVOD_API_KEY` |
| text.ru | `TEXT_RU_KEY` |

## Несколько хабов одновременно

Каждый хаб-бандл объявляет свои маршруты на общем плагине `llm-pi-ai` — так же, как это
делает AITunnel. Слой бандла применяется раньше пользовательского патча профиля, поэтому
`cordis.patch.yml` профиля всегда главнее и может держать маршруты сразу нескольких хабов
(они не конфликтуют: имена провайдеров уникальны). Если установить несколько хаб-бандлов без
профильного патча, применятся маршруты только последнего бандла — это ограничение слоёв DSH,
а не пакетов.

## Публикация индекса маркета

Маркет в DSH не имеет центрального реестра: «магазин» — это любой https-адрес с JSON-индексом
формата 1. Поэтому публикация выглядит так:

1. Создайте пустой репозиторий на GitHub, скопируйте его адрес (https или ssh).
2. В этой папке:

```powershell
.\publish.ps1 -RepoUrl https://github.com/<user>/<repo>
```

Скрипт сделает первый коммит, соберёт `market/index.json` с реальным коммитом пакетов,
закоммитит индекс и отправит всё в `origin/main`.

3. Адрес индекса для пользователей:

```
https://raw.githubusercontent.com/<user>/<repo>/main/market/index.json
```

4. В DSH: **Настройки → Плагины → Discover → Add index** (или `plugin_market`), вставить этот
   адрес. После этого плагины видны в каталоге и ставятся в один клик.

Без доступа к git-хостингу можно собрать всё локально: `.\publish.ps1 -SkipPush` создаст коммиты и
индекс, а отправить их вы сможете любым удобным способом.

## Этот репозиторий уже опубликован

- Код: <https://github.com/maburykh-gif/dsh-plugins>
- Индекс маркета: <https://raw.githubusercontent.com/maburykh-gif/dsh-plugins/main/market/index.json>

Магазин DSH не имеет центрального реестра: «магазин» — это любой https-адрес с JSON-индексом
формата 1. Поэтому достаточно добавить адрес выше как источник в Discover.

## Что проверено

- Каталоги моделей и способы авторизации шести хабов проверены живыми запросами
  `GET /v1/models` с ключами владельца профиля (26.11.2026); модель-идентификаторы в
  бандлах сверены с ответами API.
- Все девять бандлов установлены в профиль и активируются без диагностик.
- `textru_unique` и `textru_balance` вызывались на живом API: проверка вернула процент,
  источники и фрагменты; баланс — остаток символов.
- `pause-ru`: хостовая половина активна (`include:pause-ru`, `fiberPhase: active`), бандлы
  проходят `node --check`; после установки в composer появилась русская кнопка «Пауза»
  (проверено пользователем).
- `market/index.json` проходит `tools/validate-index.mjs` (правила формата 1).

## Лицензия

MIT — см. `LICENSE` в каждом пакете. `pause-ru` сохраняет copyright апстрима
(`better-er/dsh-pause`) и содержит `NOTICE` с перечнем изменений.
