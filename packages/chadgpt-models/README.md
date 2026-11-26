# ChadGPT model routes

Bundle for DeepSeek Harness that adds **ChadGPT** (https://chadgpt.ru/api/v1/, OpenAI-compatible)
to the model picker as 3 sections instead of one long list:

| Section | Purpose |
|---|---|
| ChadGPT · тексты | статьи, копирайт, SEO, анализ |
| ChadGPT · архитектор | проектирование, сложный код, разбор багов |
| ChadGPT · дизайн | структура страниц, UI/UX, вёрстка, ревью макетов |

## Install

1. Get an API key in the ChadGPT dashboard: https://ask.chadgpt.ru/profile
2. Install the bundle and open **Settings → Models**.
3. Paste the key into the ChadGPT provider card. It is stored in the profile's credential
   store as `CHADGPT_API_KEY`, never in this package or in the configuration file.
4. Restart the application — the sections appear in the picker.



## Ключ и реферальная ссылка

Ключ создаётся в панели ChadGPT: **https://chadgpt.ru/ref/29e0a45ff20e4824**

Это **реферальная ссылка автора плагина**: вам цена та же, автор получает бонус от
сервиса. Если реферальная ссылка не нужна — нейтральная страница:
https://api.chadgpt.ru/

Та же ссылка с дисклеймером и подсказкой «если хотите помочь разработчику плагина»
показана в **Настройки → ChadGPT** — отдельным разделом, без автопереходов, попапов
и таймеров: это обычная ссылка, по которой нужно кликнуть самому.

Ключ при этом вводится на странице «Модели» в карточке провайдера и хранится в профиле
как `CHADGPT_API_KEY`; в этом пакете и в файлах конфигурации ключа нет.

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
- Network access to `chadgpt.ru`.

## Notes

- Model ids come from the provider's `GET https://chadgpt.ru/api/v1/models` catalog checked on
  26 ноября 2026. Capacities are taken from the provider catalog where published; otherwise a
  conservative family value is used.
- Model availability and pricing are the provider's; nothing here is free.

## Notes

ChadGPT не публикует контекстные окна и лимиты вывода в API-каталоге, поэтому ёмкости взяты по семействам моделей с запасом (консервативно). Генерация изображений в OpenAI-совместимом API не подтверждена — в бандл входят только текстовые модели.

## License

MIT.
