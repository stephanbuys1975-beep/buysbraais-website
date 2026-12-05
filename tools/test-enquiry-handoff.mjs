import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
function testForm(values, search = '') {
  const menuNote = { textContent: '', hidden: true };
  const form = { hidden: true, onSubmit: null, addEventListener(event, fn) { assert.equal(event, 'submit'); this.onSubmit = fn; } };
  let validation = '', inputHandler;
  const field = { addEventListener(event, fn) { assert.equal(event, 'input'); inputHandler = fn; }, setCustomValidity(message) { validation = message; }, reportValidity() {} };
  form.elements = { namedItem(name) { assert.equal(name, 'location'); return field; } };
  form.querySelector = selector => selector === '[data-menu-selection]' ? menuNote : null;
  const win = { location: { search, href: '' } };
  vm.runInNewContext(script, {
    document: { querySelector: selector => selector === '[data-enquiry-form]' ? form : null },
    window: win, Intl, URLSearchParams,
    FormData: class { get(key) { return values[key] ?? ''; } }
  });
  assert.equal(form.hidden, false);
  let prevented = false;
  form.onSubmit({ preventDefault: () => { prevented = true; } });
  assert.ok(prevented);
  const previousValidation = validation;
  inputHandler();
  assert.equal(validation, '');
  return { href: win.location.href, validation: previousValidation, menuNote };
}
const minimal = { location: '  Offham  ', guest_count: '35' };
const basic = new URL(testForm(minimal).href);
assert.equal(basic.origin, 'https://wa.me');
assert.equal(basic.pathname, '/447741639494');
assert.match(basic.searchParams.get('text'), /Event location: Offham\nApproximate guests: 35\nEvent date: Not confirmed yet/);
assert.doesNotMatch(basic.searchParams.get('text'), /email|telephone|name:/i);
const detailed = new URL(testForm({ ...minimal, event_date: '2027-01-05', event_requirements: 'BBQ & salads? #1' }).href);
assert.match(detailed.searchParams.get('text'), /5 January 2027/);
assert.ok(detailed.searchParams.get('text').includes('BBQ & salads? #1'));
assert.equal(testForm({ ...minimal, website: 'spam' }).href, '');
assert.match(testForm({ ...minimal, location: '  ' }).validation, /postcode/);
for (const guests of ['', '0', '1.5', '-2']) assert.equal(testForm({ ...minimal, guest_count: guests }).href, '');
for (const [key, name] of [
  ['classic-braai', 'The Classic Braai'],
  ['slow-smoked-feast', 'The Slow-Smoked Feast'],
  ['kentfield-buffet', 'The Kentfield Buffet']
]) {
  const result = testForm(minimal, '?menu=' + key);
  assert.equal(result.menuNote.hidden, false);
  assert.equal(result.menuNote.textContent, 'Menu: ' + name);
  assert.ok(new URL(result.href).searchParams.get('text').includes('Menu: ' + name));
}
for (const search of ['', '?menu=invalid', '?menu=__proto__']) {
  const result = testForm(minimal, search);
  assert.equal(result.menuNote.hidden, true);
  assert.ok(!new URL(result.href).searchParams.get('text').includes('Menu: '));
}
console.log('Enquiry checks passed: optional date, details encoding, required values, menu selections, and spam trap. No messages sent.');
