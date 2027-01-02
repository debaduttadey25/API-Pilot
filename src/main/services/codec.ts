import { safeStorage } from 'electron'
import { UserError } from '../errors'
import type { SecretCodec } from './secrets'

const PREFIX = 'enc:v1:'

/** Encrypts with the operating system's key store (DPAPI on Windows). */
export const osSecretCodec: SecretCodec = {
  async encrypt(value) {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      // Refusing beats silently writing a credential in plain text.
      throw new UserError('Secure storage is unavailable, so credentials cannot be saved.')
    }
    return PREFIX + (await safeStorage.encryptStringAsync(value)).toString('base64')
  },

  async decrypt(value) {
    if (!value.startsWith(PREFIX)) return value
    try {
      const buffer = Buffer.from(value.slice(PREFIX.length), 'base64')
      return (await safeStorage.decryptStringAsync(buffer)).result
    } catch {
      // For example, a database copied from another computer or user account.
      return ''
    }
  }
}
