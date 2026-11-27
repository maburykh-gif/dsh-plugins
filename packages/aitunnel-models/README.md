# AITunnel model routes

Bundle for DeepSeek Harness that adds **AITunnel** (`https://api.aitunnel.ru/v1`, OpenAI-compatible)
to the model picker as five sections instead of one long list. Every section carries its own
shortcode in the model name (`[text]`, `[arh]`, `[design]`, `[img]`, `[video]`), and the
settings card lets you edit these shortcodes and build your own sections from any model of the
gateway:

| Section | Shortcode | Purpose |
|---|---|---|
| AITunnel · тексты | `[text]` | articles, copywriting, SEO, analysis |
| AITunnel · архитектор | `[arh]` | architecture, hard refactors, bug hunts |
| AITunnel · дизайн | `[design]` | layout, UI/UX, design systems, HTML/CSS |
| AITunnel · изображения | `[img]` | image generation (catalog; generation runs outside chat) |
| AITunnel · видео | `[video]` | video generation (catalog; generation runs outside chat) |

## Шорткоды и свои разделы

В **Настройки → AITunnel** есть три блока:

- **Ссылка на ключ** — страница ключа AITunnel, реферальная ссылка автора (с дисклеймером) и
  нейтральная документация.
- **Шорткоды разделов** — для каждого встроенного раздела можно задать свой короткий тег;
  он показывается в названии модели в селекторе, например `AITunnel · тексты [text]`.
  Кнопка «Сохранить шорткоды» пишет изменения в слой настроек `llm-pi-ai` профиля.
- **Свои разделы** — выберите любую модель шлюза из списка, задайте имя раздела, шорткод,
  контекст, максимальную длину ответа и признак приёма картинок; раздел создаётся как обычный
  OpenAI-совместимый маршрут `aitunnel-custom-<код>` и появляется в селекторе моделей.
  Ненужный раздел удаляется кнопкой «Удалить».

Всё, что делает карточка, происходит только после явного клика: автопереходов, попапов,
таймеров и фоновых запросов нет.

## Install

1. Get an API key at [api.aitunnel.ru](https://api.aitunnel.ru).
2. Install the bundle and open **Settings → Models**.
3. Paste the key into the AITunnel provider card. It is stored in the profile's credential
   store as `AITUNNEL_API_KEY`, never in this package or in the configuration file.
4. Restart the application — the sections appear in the picker.

Image and video sections are catalogs only: the chat engine serves text dialogs, so selecting
one of those models in chat produces no answer. Generate images and video with your own script
or a companion tool.

## Ключ и реферальная ссылка

Ключ создаётся в панели AITunnel: **https://aitunnel.ru/?r=1286**

Это **реферальная ссылка автора плагина**: вам цена та же, автор получает бонус от
сервиса. Если реферальная ссылка не нужна — нейтральная документация:
https://aitunnel.ru/docs/keys

Та же ссылка с дисклеймером и подсказкой «если хотите помочь разработчику плагина»
показана в **Настройки → AITunnel** — отдельным разделом, без автопереходов, попапов
и таймеров: это обычная ссылка, по которой нужно кликнуть самому.

Ключ при этом вводится на странице «Модели» в карточке провайдера и хранится в профиле
как `AITUNNEL_API_KEY`; в этом пакете и в файлах конфигурации ключа нет.

## Configuration

The bundle declares `llm-pi-ai` with `providers`. A bundle layer applies **before** the
profile's own `cordis.patch.yml`, so a user who already lists providers there keeps theirs —
this bundle never overwrites a user configuration.

To keep only some sections, override the row in your profile patch with the complete `config`
you want; a matching override replaces the whole `config` object.

## Requirements

- DeepSeek Harness with the `llm-pi-ai` plugin available (shipped by default).
- Network access to `api.aitunnel.ru`.

## Notes

- Model ids, context windows and token limits mirror the gateway catalog at the time of
  publishing (November 2026). The gateway lists ~400 models; extend the lists in the profile
  patch if you need more.
- Pricing is the gateway's; nothing here is free.

## API key

The "API key" field in this card stores the value in the profile credential store
(`DSH_HOME/.credentials.yaml`), not in the plugin's `cordis.patch.yml`, so the value never enters
the model context. The store is a file on disk: with full filesystem access an agent could in
principle read it, so do not paste keys into chat.

Alternatives: a `HUB_API_KEY` environment variable before starting DSH; the Models page
(Settings → Models); or editing `DSH_HOME/.credentials.yaml`, section `refs`.

## License

MIT.

---

Сделано в [SEO Fortuna](https://seofortuna.ru) — агентство SEO и AI-автоматизации; здесь же лежат остальные плагины DSH.
