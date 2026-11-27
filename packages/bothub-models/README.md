# BotHub model routes

Bundle for DeepSeek Harness that adds **BotHub** (https://openai.bothub.chat/v1/, OpenAI-compatible) to the model picker
as 5 sections, with editable shortcodes and a builder for your own sections:

| Section | Purpose |
|---|---|
| BotHub · тексты | статьи, копирайт, SEO, анализ |
| BotHub · архитектор | проектирование, сложный код, разбор багов |
| BotHub · дизайн | структура страниц, UI/UX, вёрстка, ревью макетов |
| BotHub · изображения | генерация картинок (каталог; запускается скриптом) |
| BotHub · видео | генерация видео (каталог; запускается скриптом) |

## Install

1. Get an API key in the BotHub dashboard: https://bothub.chat/profile/for-developers
2. Install the bundle and open **Settings → Models**.
3. Paste the key into the BotHub provider card. It is stored in the profile's credential
   store as `BOTHUB_API_KEY`, never in this package or in the configuration file.
4. Restart the application — the sections appear in the picker.

Image and video sections are catalogs only: the chat engine serves text dialogs, so selecting one of those models in chat produces no answer. Generate media with your own script or the provider's media API.

## Settings → BotHub

The settings card does three things:

- **Key and referral.** Links to the key page and to the author's referral link, with a plain
  disclosure; a neutral documentation link is offered next to it.
- **Section shortcodes.** Every built-in section gets a short label shown in the model picker, e.g.
  `BotHub · тексты [text]`. Edit a code and press
  **Сохранить шорткоды** — the label is written to the profile's `llm-pi-ai` settings layer.
- **Your own sections.** Pick any model of BotHub, give the section a name and a shortcode,
  optionally set the context window and output cap and mark it as accepting images. The section is
  created as a normal OpenAI-compatible provider route `bothub-custom-<code>`, so it appears in
  the model picker next to the built-in ones. **Удалить** removes it again.

Custom sections are stored in the profile settings document of `llm-pi-ai`, not in this package: they
survive plugin upgrades and are visible in the Models page.

## Ключ и реферальная ссылка

Ключ создаётся в панели BotHub: **https://bothub.ru/?invitedBy=9cxpmPgZ8_dc5CxK6StP-**

Это **реферальная ссылка автора плагина**: вам цена та же, автор получает бонус от сервиса. Если
реферальная ссылка не нужна — нейтральная документация:
https://bothub.ru/api/documentation/ru/

Ключ вводится на странице «Модели» в карточке провайдера и хранится в профиле как `BOTHUB_API_KEY`;
в этом пакете и в файлах конфигурации ключа нет.

## Configuration

The bundle declares its routes on the shared `llm-pi-ai` plugin, the same way the AITunnel bundle
does. A bundle layer applies **before** the profile's own `cordis.patch.yml`, so a user who already
lists providers there keeps theirs — this bundle never overwrites a user configuration.

> Several hub bundles installed at once all target the same `llm-pi-ai` row, and the last bundle
> layer wins. To run more than one hub at the same time, list the desired providers in the profile's
> own `cordis.patch.yml` — the profile patch is applied after every bundle layer and therefore takes
> precedence. The user-defined sections from this card are written on top of that and work in either
> case.

## Requirements

- DeepSeek Harness with the `llm-pi-ai` plugin available (shipped by default).
- Network access to `openai.bothub.chat`.

## Notes

- Model ids come from the provider's `GET https://openai.bothub.chat/v1/models` catalog checked on 26 ноября 2026.
  Capacities are taken from the provider catalog where published; otherwise a conservative family
  value is used.
- Section shortcodes are searchable labels in the picker, not an automatic request router.
- Model availability and pricing are the provider's; nothing here is free.

## Notes

BotHub не публикует max output tokens в OpenAI-каталоге; значения выставлены консервативно (131 072). Медиа-раздел — каталог: чат DSH умеет только текстовые диалоги, картинки генерируются отдельным скриптом.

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
