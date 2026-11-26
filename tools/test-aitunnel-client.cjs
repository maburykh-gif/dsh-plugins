// Smoke test for the aitunnel-models client bundle without a browser.
// Verifies: module loads through __ModuleLoader__, exports shape, slot
// registration options, and that the rendered tree contains the referral link,
// the neutral docs link and the "?" hint. No app and no React needed.
const fs = require('fs');
const vm = require('vm');

const file = 'D:/Deepseek/market-plugins/packages/aitunnel-models/lib/client.js';
const source = fs.readFileSync(file, 'utf8');

let caught;
const fakeWindow = { __ModuleLoader__: { load(def) { caught = def; } } };

const React = {
  createElement(type, props, ...children) {
    const flat = children.flat(Infinity).filter((c) => c !== undefined && c !== null && c !== false);
    return { type, props: { ...(props || {}), children: flat } };
  }
};

const sandbox = {
  window: fakeWindow,
  Symbol,
  Object,
  console,
  require(id) {
    if (id === 'react') return React;
    throw new Error('unexpected require: ' + id);
  }
};
vm.runInNewContext(source, sandbox, { filename: 'client.js' });

if (!caught) throw new Error('module did not call __ModuleLoader__.load');
console.log('loader id:', caught.id);

const mod = caught.factory(sandbox.require);
console.log('exports:', Object.keys(mod).sort().join(','));
console.log('name:', mod.name, '| inject:', JSON.stringify(mod.inject));

let registration;
const ctx = {
  slots: {
    register(options, render) { registration = { options, render }; return () => {}; },
    inject(name, register) { register(); return () => {}; }
  }
};
mod.apply(ctx);
if (!registration) throw new Error('apply() registered nothing');
console.log('slot:', registration.options.name, '| id:', registration.options.id,
  '| order:', registration.options.order, '| label:', registration.options.label());

const text = [];
const links = [];
const titles = [];
(function walk(node) {
  if (node == null) return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (typeof node === 'string') { text.push(node); return; }
  if (typeof node.type === 'function') { walk(node.type(node.props)); return; }
  if (node.props) {
    if (node.type === 'a') links.push({ href: node.props.href, target: node.props.target, rel: node.props.rel });
    if (node.props.title) titles.push(node.props.title);
    walk(node.props.children);
  }
})(registration.render({}));

const joined = text.join(' ');
console.log('links:', JSON.stringify(links, null, 1));
console.log('tooltip:', JSON.stringify(titles));
if (!links.some((l) => l.href === 'https://aitunnel.ru/?r=1286')) throw new Error('referral link missing');
if (!links.some((l) => l.href === 'https://aitunnel.ru/docs/keys')) throw new Error('docs link missing');
if (!links.every((l) => l.target === '_blank' && String(l.rel).includes('noopener'))) throw new Error('link target/rel wrong');
if (!titles.some((t) => t.includes('помочь разработчику плагина'))) throw new Error('hint text missing');
if (!joined.includes('реферальная ссылка')) throw new Error('disclosure missing');
if (/setTimeout|setInterval|window\.open|fetch\(/.test(source)) throw new Error('side effects present (timers/open/fetch)');
console.log('OK: bundle loads, registers settings.section, referral + docs links, hint, disclosure, no side effects');
