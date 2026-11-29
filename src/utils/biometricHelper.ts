import {
  getSavedBiometricCredentialId,
  saveBiometricCredentialId,
} from '../data/settingsRepository';

export async function isBiometricAvailable(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function enrollBiometricCredential(): Promise<boolean> {
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'SAVERLY' },
        user: {
          id: userId,
          name: 'saverly-local-user',
          displayName: 'Pengguna SAVERLY',
        },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) return false;
    saveBiometricCredentialId(bufferToBase64Url(cred.rawId));
    return true;
  } catch {
    return false;
  }
}

export async function verifyBiometricPrompt(): Promise<{ ok: boolean; error?: string }> {
  const credId = getSavedBiometricCredentialId();
  if (!credId) {
    return {
      ok: false,
      error: 'Kredensial biometrik belum terdaftar. Gunakan PIN/Password.',
    };
  }
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToBuffer(credId),
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    if (assertion) {
      return { ok: true };
    }
    return { ok: false, error: 'Autentikasi biometrik dibatalkan.' };
  } catch {
    return {
      ok: false,
      error: 'Sidik jari gagal atau dibatalkan.',
    };
  }
}
