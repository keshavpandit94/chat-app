import argon2 from 'argon2';
import crypto from 'crypto';

export const hashPassword = async (password) => {
  return await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 2 ** 16,
    timeCost: 3,
    parallelism: 1,
  });
};

export const verifyPassword = async (hash, password) => {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
};

export const generateRecoveryKey = () => {
  const bytes = crypto.randomBytes(32);
  // Format as readable 8 chunks of 4 characters: XXXX-XXXX-XXXX-...
  const hex = bytes.toString('hex').toUpperCase();
  const chunks = [];
  for (let i = 0; i < 32; i += 4) {
    chunks.push(hex.slice(i, i + 4));
  }
  return chunks.join('-');
};

export const hashRecoveryKey = async (recoveryKey) => {
  const normalized = recoveryKey.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return await argon2.hash(normalized, {
    type: argon2.argon2id,
  });
};

export const verifyRecoveryKey = async (hash, recoveryKey) => {
  try {
    const normalized = recoveryKey.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return await argon2.verify(hash, normalized);
  } catch {
    return false;
  }
};
