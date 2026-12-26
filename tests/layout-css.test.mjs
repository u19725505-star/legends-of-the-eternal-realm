import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const rule = (selector) => {
  const m = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `rule ${selector} exists`);
  return m[1];
};

// Regression: a real Chromium run at 844x390 (landscape phone) showed the "Choose Champion" button pushed off screen because the
// card grid overflowed a layout box that was allowed to shrink to nothing. The layouts must scroll inside themselves.
test('realm and champion layouts scroll internally so footer buttons stay reachable on short screens', () => {
  for (const sel of ['.realm-layout', '.select-layout']) {
    const body = rule(sel);
    assert.match(body, /min-height:\s*0/, `${sel} can shrink inside the screen`);
    assert.match(body, /overflow-y:\s*auto/, `${sel} scrolls its own content`);
    assert.match(body, /flex:\s*1/, `${sel} fills the space above the footer`);
  }
});
