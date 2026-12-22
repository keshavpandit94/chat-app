import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  generateRecoveryKey,
  hashRecoveryKey,
  verifyRecoveryKey,
} from '../src/utils/crypto.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';

describe('Security & Cryptography Unit Tests', () => {
  it('should hash and verify passwords using Argon2id', async () => {
    const rawPassword = 'SuperSecretPassword123!';
    const hash = await hashPassword(rawPassword);

    expect(hash).toBeDefined();
    expect(hash.startsWith('$argon2id$')).toBe(true);

    const isValid = await verifyPassword(hash, rawPassword);
    expect(isValid).toBe(true);

    const isInvalid = await verifyPassword(hash, 'WrongPassword');
    expect(isInvalid).toBe(false);
  });

  it('should generate valid recovery keys and verify them', async () => {
    const recoveryKey = generateRecoveryKey();
    expect(recoveryKey).toBeDefined();
    expect(recoveryKey.split('-').length).toBe(8);

    const hash = await hashRecoveryKey(recoveryKey);
    expect(hash.startsWith('$argon2id$')).toBe(true);

    const isValid = await verifyRecoveryKey(hash, recoveryKey);
    expect(isValid).toBe(true);

    const isInvalid = await verifyRecoveryKey(hash, 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH');
    expect(isInvalid).toBe(false);
  });

  it('should sign and verify access JWTs', () => {
    const payload = { userId: 'user_123456789' };
    const token = signAccessToken(payload);
    expect(token).toBeDefined();

    const decoded = verifyAccessToken(token);
    expect(decoded.userId).toBe('user_123456789');
  });
});
