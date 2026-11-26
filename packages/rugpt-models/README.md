# ruGPT model routes

Bundle for DeepSeek Harness that adds **ruGPT** (https://rugpt.io/api/openai/v1/, OpenAI-compatible)
to the model picker as 3 sections instead of one long list:

| Section | Purpose |
|---|---|
| ruGPT · тексты | статьи, копирайт, SEO, анализ |
| ruGPT · архитектор | проектирование, сложный код, разбор багов |
| ruGPT · дизайн | структура страниц, UI/UX, вёрстка, ревью макетов |

## Install

1. Get an API key in the ruGPT dashboard: https://rugpt.io/
2. Install the bundle and open **Settings → Models**.
3. Paste the key into the ruGPT provider card. It is stored in the profile's credential
   store as `RUGPT_API_KEY`, never in this package or in the configuration file.
4. Restart the application — the sections appear in the picker.



## Ключ и реферальная ссылка

Ключ создаётся в панели ruGPT: **https://rugpt.io?ref=b689dc95-2a2b-4e98-b0f7-0580448c1fcc**

Это **реферальная ссылка автора плагина**: вам цена та же, автор получает бонус от
сервиса. Если реферальная ссылка не нужна — нейтральная страница:
https://rugpt.io/api/openai/v1/models

Та же ссылка с дисклеймером и подсказкой «если хотите помочь разработчику плагина»
показана в **Настройки → ruGPT** — отдельным разделом, без автопереходов, попапов
и таймеров: это обычная ссылка, по которой нужно кликнуть самому.

Ключ при этом вводится на странице «Модели» в карточке провайдера и хранится в профиле
как `RUGPT_API_KEY`; в этом пакете и в файлах конфигурации ключа нет.

## Configuration

The bundle declares its routes on the shared `llm-pi-ai` plugin, the same way the AITunnel
bundle does. A bundle layer applies **before** the profile's own `cordis.patch.yml`, so a user
who already lists providers there keeps theirs — this bundle never overwrites a user
configuration.

Each section is a separate provider route. To keep only some sections, override the
`llm-pi-ai` row in your profile patch with the complete `config` you want; a matching override
replaces the whole `config` object.

> Several hub bundles installed at once all target the same `llm-pi-ai` row, and the last
> bundle layer wins. To run more than one hub at the same time, list the desired providers in
> the profile's own `cordis.patch.yml` — the profile patch is applied after every bundle layer
> and therefore takes precedence.

## Requirements

- DeepSeek Harness with the `llm-pi-ai` plugin available (shipped by default).
- Network access to `rugpt.io`.

## Notes

- Model ids come from the provider's `GET https://rugpt.io/api/openai/v1/models` catalog checked on
  26 ноября 2026. Capacities are taken from the provider catalog where published; otherwise a
  conservative family value is used.
- Model availability and pricing are the provider's; nothing here is free.

## Notes

Доступ к конкретным моделям зависит от тарифа аккаунта ruGPT: при отсутствии доступа шлюз отвечает ошибкой AI_MODEL.USER_HAS_NO_ACCESS. Список моделей получен из GET /api/openai/v1/models.

## License

MIT.
