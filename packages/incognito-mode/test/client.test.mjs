/**
 * Wiring test for the incognito client half.
 *
 * It loads the real, hand-written `client.js` the browser loader would execute,
 * supplies a minimal React and a fake `configForms` service, renders the chip,
 * and clicks it. This verifies the registration contract and the exact host call
 * the button makes, without a browser.
 */

let loaded;
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      loaded = definition;
    },
  },
};

await import('../client.js');

let failures = 0;
function check(name, condition) {
  if (condition) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}`);
  }
}

check('module registers through the module loader', loaded !== undefined && typeof loaded.factory === 'function');
check('module id equals the package name', loaded?.id === 'dsh-incognito-mode');

// Minimal hooks runtime: enough for a single render plus its effects.
const runtime = { states: [], effects: [], index: 0 };
function resetHooks() {
  runtime.states = [];
  runtime.effects = [];
  runtime.index = 0;
}
function runEffects() {
  for (const effect of runtime.effects) effect?.();
}

const React = {
  createElement(type, props, ...children) {
    return { type, props: { ...(props ?? {}), children: children.length <= 1 ? children[0] : children } };
  },
  useState(initial) {
    const slot = runtime.index;
    runtime.index += 1;
    if (!(slot in runtime.states)) {
      runtime.states[slot] = typeof initial === 'function' ? initial() : initial;
    }
    const set = (value) => {
      runtime.states[slot] = typeof value === 'function' ? value(runtime.states[slot]) : value;
    };
    return [runtime.states[slot], set];
  },
  useEffect(fn) {
    runtime.effects.push(fn);
  },
};

const require = (name) => {
  if (name === 'react') return React;
  throw new Error(`unexpected module import: ${name}`);
};

const module_ = loaded.factory(require);
check('factory returns inject and apply', Array.isArray(module_.inject) && typeof module_.apply === 'function');
check('inject lists the services the chip needs', ['slots', 'locale', 'configForms'].every((name) => module_.inject.includes(name)));

const registrations = [];
const dictionaries = [];

function makeContext(form, formThrows = false) {
  return {
    effect: (fn) => {
      fn();
    },
    locale: {
      register: (namespace, dictionary) => {
        dictionaries.push({ namespace, dictionary });
      },
      bind: (namespace) => (key) => `${namespace}.${key}`,
    },
    configForms: {
      get: (namespace) => {
        if (formThrows) throw new Error(`unknown namespace ${namespace}`);
        return form;
      },
    },
    slots: {
      inject: (slotName, register) => {
        register();
      },
      register: (options, component) => {
        registrations.push({ options, component });
      },
    },
  };
}

const calls = [];
const form = {
  getSnapshot: () => ({ status: 'ready', value: { enabled: false }, revision: 1, writable: true }),
  subscribe: () => () => {},
  set: (field, value) => {
    calls.push([field, value]);
    return Promise.resolve(true);
  },
};

module_.apply(makeContext(form));

check('locale dictionaries registered with both baseline locales', dictionaries.length === 1
  && dictionaries[0].dictionary.en !== undefined && dictionaries[0].dictionary.zh !== undefined);
check('registered exactly one slot entry', registrations.length === 1);
check('registered into the composer tool row', registrations[0]?.options.name === 'conversation.input.left');
check('entry carries its own id', registrations[0]?.options.id === 'incognito-toggle');
check('entry declares the locale namespace for t()', registrations[0]?.options.locale === 'incognitoMode');

const Chip = registrations[0].component;

// Render in the OFF state.
resetHooks();
const off = Chip();
runEffects();
check('chip renders a switch role', off?.type === 'button' && off.props.role === 'switch');
check('chip reports aria-checked=false while off', off.props['aria-checked'] === false);
check('chip label uses the off dictionary key', JSON.stringify(off.props.children).includes('incognitoMode.off'));
check('chip is enabled when the setting is readable', off.props.disabled === false);

off.props.onClick();
await Promise.resolve();
await Promise.resolve();
check('click writes enabled=true', calls.length === 1 && calls[0][0] === 'enabled' && calls[0][1] === true);

// Render in the ON state.
const onForm = {
  getSnapshot: () => ({ status: 'ready', value: { enabled: true }, revision: 2, writable: true }),
  subscribe: () => () => {},
  set: () => Promise.resolve(true),
};
const onRegistrations = [];
module_.apply({
  ...makeContext(onForm),
  slots: {
    inject: (slotName, register) => register(),
    register: (options, component) => onRegistrations.push({ options, component }),
  },
});
resetHooks();
const on = onRegistrations[0].component();
runEffects();
check('chip reports aria-checked=true while on', on.props['aria-checked'] === true);
check('chip label uses the on dictionary key', JSON.stringify(on.props.children).includes('incognitoMode.on'));

// Degraded state: settings namespace not exposed.
const unavailableRegistrations = [];
module_.apply({
  ...makeContext(undefined, true),
  slots: {
    inject: (slotName, register) => register(),
    register: (options, component) => unavailableRegistrations.push({ options, component }),
  },
});
resetHooks();
const unavailable = unavailableRegistrations[0].component();
runEffects();
check('chip is disabled when the setting cannot be read', unavailable.props.disabled === true);
check('chip explains unavailability', JSON.stringify(unavailable.props.children).includes('incognitoMode.unavailable'));

console.log(failures === 0 ? 'ALL PASSED' : `${failures} FAILURE(S)`);
process.exitCode = failures === 0 ? 0 : 1;
