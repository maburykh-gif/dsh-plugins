# provod.ai model routes

Bundle for DeepSeek Harness that adds **provod.ai** (https://api.provod.ai/v1/, OpenAI-compatible)
to the model picker as 5 sections instead of one long list:

| Section | Purpose |
|---|---|
| provod · тексты | статьи, копирайт, SEO, анализ |
| provod · архитектор | проектирование, сложный код, разбор багов |
| provod · дизайн | структура страниц, UI/UX, вёрстка, ревью макетов |
| provod · изображения | генерация картинок (каталог; запускается скриптом) |
| provod · видео | генерация видео (каталог; запускается скриптом) |

## Install

1. Get an API key in the provod.ai dashboard: https://app.provod.ai/api-keys
2. Install the bundle and open **Settings → Models**.
3. Paste the key into the provod.ai provider card. It is stored in the profile's credential
   store as `PROVOD_API_KEY`, never in this package or in the configuration file.
4. Restart the application — the sections appear in the picker.

Image and video sections are catalogs only: the chat engine serves text dialogs, so
selecting one of those models in chat produces no answer. Generate images and video
with your own script or a companion tool.

## Ключ и реферальная ссылка

Ключ создаётся в панели provod.ai: **https://app.provod.ai/register?ref=R9D3QVKD**

Это **реферальная ссылка автора плагина**: вам цена та же, автор получает бонус от
сервиса. Если реферальная ссылка не нужна — нейтральная страница:
https://provod.ai/ru/docs

Та же ссылка с дисклеймером и подсказкой «если хотите помочь разработчику плагина»
показана в **Настройки → provod.ai** — отдельным разделом, без автопереходов, попапов
и таймеров: это обычная ссылка, по которой нужно кликнуть самому.

Ключ при этом вводится на странице «Модели» в карточке провайдера и хранится в профиле
как `PROVOD_API_KEY`; в этом пакете и в файлах конфигурации ключа нет.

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
- Network access to `api.provod.ai`.

## Notes

- Model ids come from the provider's `GET https://api.provod.ai/v1/models` catalog checked on
  26 ноября 2026. Capacities are taken from the provider catalog where published; otherwise a
  conservative family value is used.
- Model availability and pricing are the provider's; nothing here is free.

## Notes

Часть моделей provod.ai доступна только после первого пополнения (ошибка FIRST_TOP_UP_REQUIRED); доступность отмечена в каталоге модели. Медиа-раздел — каталог: чат DSH умеет только текстовые диалоги.

## License

MIT.
