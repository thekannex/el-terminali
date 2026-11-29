import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSendMdi } from '../www/js/ui/mdi.js';
import { allowedActions } from '../www/js/safety.js';

test('MDI: $ commands allowed in Alarm, G-code only when Idle', () => {
  assert.equal(canSendMdi('$X', allowedActions('Alarm', true)), true);
  assert.equal(canSendMdi('$$', allowedActions('Alarm', true)), true);
  assert.equal(canSendMdi('G0 X1', allowedActions('Alarm', true)), false);
  assert.equal(canSendMdi('G0 X1', allowedActions('Idle', true)), true);
  assert.equal(canSendMdi('G0 X1', allowedActions('Run', true)), false);
  assert.equal(canSendMdi('$H', allowedActions('Run', true)), false, 'kesim sürerken $ de yok');
  assert.equal(canSendMdi('$X', allowedActions('Idle', false)), false);
});
