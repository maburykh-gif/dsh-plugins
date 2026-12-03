/**
 * Client half of the incognito-mode bundle: an ON/OFF chip in the composer tool row.
 *
 * The chip reads and writes the Host plugin's volatile `enabled` config field
 * through the shared settings mirror (`ctx.configForms`), so no custom RPC
 * channel is needed and the value survives a restart.
 *
 * @module dsh-incognito-mode/client
 */

window.__ModuleLoader__.load({
  id: 'dsh-incognito-mode',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Runtime locale namespace (must differ from the settings row id). */
    const NS = 'incognitoMode';

    /** Settings namespace: the local id of the plugin row in the profile patch. */
    const ROW_ID = 'incognito-mode';

    /**
     * Pull the boolean out of whatever shape the settings mirror exposes.
     * @param snapshot - form snapshot, possibly nested.
     * @returns the current value, or undefined when it cannot be read.
     */
    function readEnabled(snapshot) {
      if (snapshot === undefined || snapshot === null || typeof snapshot !== 'object') return undefined;
      const candidates = [snapshot.value, snapshot.values, snapshot.config, snapshot];
      for (const candidate of candidates) {
        if (candidate !== null && typeof candidate === 'object' && typeof candidate.enabled === 'boolean') {
          return candidate.enabled;
        }
      }
      return undefined;
    }

    /**
     * Build the chip component around one settings form.
     * @param form - settings form for the plugin row.
     * @param t - translator bound to this plugin's locale namespace.
     * @returns a React component.
     */
    function createChip(form, t) {
      return function IncognitoChip() {
        const [snapshot, setSnapshot] = React.useState(() => {
          try {
            return form?.getSnapshot?.();
          } catch {
            return undefined;
          }
        });
        const [busy, setBusy] = React.useState(false);
        const [failure, setFailure] = React.useState(null);

        React.useEffect(() => {
          if (form === undefined || form === null) return undefined;
          let unsubscribe;
          const refresh = () => {
            try {
              setSnapshot(form.getSnapshot());
            } catch {
              setSnapshot(undefined);
            }
          };
          try {
            unsubscribe = form.subscribe(refresh);
          } catch {
            unsubscribe = undefined;
          }
          refresh();
          return () => {
            try {
              unsubscribe?.();
            } catch {
              /* the mirror is gone; nothing to release */
            }
          };
        }, []);

        const enabled = readEnabled(snapshot) === true;
        const ready = readEnabled(snapshot) !== undefined;

        const toggle = () => {
          if (!ready || busy || form === undefined) return;
          setBusy(true);
          setFailure(null);
          Promise.resolve()
            .then(() => form.set('enabled', !enabled))
            .then((applied) => {
              if (applied === false) setFailure(t('failed'));
            })
            .catch((error) => {
              setFailure(String(error?.message ?? error));
            })
            .finally(() => {
              setBusy(false);
            });
        };

        const label = ready ? t(enabled ? 'on' : 'off') : t('unavailable');
        const hint = failure === null ? t('title') : `${t('title')} — ${failure}`;

        return h(
          'button',
          {
            type: 'button',
            role: 'switch',
            'aria-checked': enabled,
            'aria-label': t('title'),
            title: hint,
            disabled: !ready || busy,
            onClick: toggle,
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              margin: 0,
              padding: '2px 9px',
              borderRadius: '999px',
              border: `1px solid ${enabled ? 'var(--dsw-alias-border-l2, #b9b9b9)' : 'var(--dsw-alias-border-l2, #d6d6d6)'}`,
              background: enabled ? 'var(--dsw-alias-bg-layer-2, #eef1f5)' : 'transparent',
              color: enabled
                ? 'var(--dsw-alias-label-primary, #1a1a1a)'
                : 'var(--dsw-alias-label-secondary, #666)',
              font: 'inherit',
              fontSize: '12px',
              lineHeight: '18px',
              cursor: ready && !busy ? 'pointer' : 'not-allowed',
              opacity: ready && !busy ? 1 : 0.6,
              userSelect: 'none',
            },
          },
          h('span', {
            'aria-hidden': true,
            style: {
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: enabled ? 'var(--dsw-alias-label-primary, #1a1a1a)' : 'transparent',
              border: enabled ? 'none' : '1px solid var(--dsw-alias-label-secondary, #888)',
            },
          }),
          h('span', null, label),
        );
      };
    }

    return {
      inject: ['slots', 'locale', 'configForms'],

      apply(ctx) {
        ctx.effect(
          () =>
            ctx.locale.register(NS, {
              en: {
                title: 'Incognito mode — new chats are not written to disk',
                on: 'Incognito on',
                off: 'Incognito off',
                unavailable: 'Incognito unavailable',
                failed: 'the setting was not applied',
              },
              zh: {
                title: '隐身模式 — 新的对话不会写入磁盘',
                on: '隐身已开启',
                off: '隐身已关闭',
                unavailable: '隐身不可用',
                failed: '设置未生效',
              },
              ru: {
                title: 'Режим инкогнито — новые диалоги не пишутся на диск',
                on: 'Инкогнито включён',
                off: 'Инкогнито выключен',
                unavailable: 'Инкогнито недоступен',
                failed: 'настройка не применилась',
              },
            }),
          'incognito: locale dictionaries',
        );

        let form;
        try {
          form = ctx.configForms.get(ROW_ID);
        } catch {
          form = undefined;
        }

        const t = ctx.locale.bind(NS);
        const Chip = createChip(form, t);

        ctx.slots.inject('conversation.input.left', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.left',
              id: 'incognito-toggle',
              order: 40,
              locale: NS,
            },
            Chip,
          ),
        );
      },
    };
  },
});
