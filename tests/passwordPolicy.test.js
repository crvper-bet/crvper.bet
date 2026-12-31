import assert from 'node:assert';
import { test, describe } from 'node:test';
import {
  PASSWORD_POLICY_REGEX,
  getPasswordChecks,
  validateNewPassword
} from '../src/services/passwordPolicy.js';

describe('Crvper.bet Password Policy', () => {
  test('rejects weak, short, repeated, or missing-class passwords', () => {
    const rejected = [
      '',
      '1111',
      'abcd',
      '1234',
      '11111111',
      'aaaaaaaa',
      '12345678',
      'abcdefgh',
      'abcdefg1',
      'Pass1'
    ];
    for (const pwd of rejected) {
      assert.strictEqual(PASSWORD_POLICY_REGEX.test(pwd), false, `Regex should reject "${pwd}"`);
      assert.strictEqual(validateNewPassword(pwd).ok, false, `validateNewPassword should reject "${pwd}"`);
    }
  });

  test('accepts compliant passwords with 8+ chars, 1+ letter, and 2+ digits', () => {
    const accepted = [
      'abcdef12',
      'Pass1234',
      'crvper26',
      'A1b2c3d4',
      'player99!'
    ];
    for (const pwd of accepted) {
      assert.strictEqual(PASSWORD_POLICY_REGEX.test(pwd), true, `Regex should accept "${pwd}"`);
      assert.strictEqual(validateNewPassword(pwd).ok, true, `validateNewPassword should accept "${pwd}"`);
      assert.strictEqual(getPasswordChecks(pwd).valid, true);
    }
  });
});
