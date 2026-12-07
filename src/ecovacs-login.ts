/**
 * Ecovacs login with the "login risk" e-mail verification (login2 → sendEmailVerifyCode →
 * loginByRiskVerify).
 *
 * Around 2026-11-28 Ecovacs changed its account login: the old `user/login` + device-verification
 * calls (`sendEmailVerifyCode` with EMAIL_VERIFY_DEVICE, `verifyDevice`) now answer
 * "0003 Parameter error" to unverified devices. The new flow (same as the Ecovacs app and the
 * Home Assistant fix, see mrbungle64/ecovacs-deebot.js#610 / #609):
 *
 *   1. `v2/.../user/login2` with the RSA-encrypted e-mail and plaintext password. A known device
 *      gets `uid` + `accessToken`; a new one gets `loginResult: "HIGH_RISK"` and a `riskTicket`.
 *   2. `user/sendEmailVerifyCode` with `verifyType: EMAIL_LOGIN_RISK_CHECK` → `verifyId`.
 *   3. `v2/.../user/loginByRiskVerify` with riskTicket + verifyId + the e-mailed code →
 *      `uid` + `accessToken`.
 *
 * Both login results then go through the library's `completeLogin()` (getAuthCode +
 * loginByItToken). Everything else reuses ecovacs-deebot 1.0 internals (signed verification
 * requests, RSA public key), which exist in 1.0.0-alpha.23.
 */

export const LOGIN2_PATH = 'user/login2';
export const RISK_VERIFY_PATH = 'user/loginByRiskVerify';
export const SEND_CODE_PATH = 'user/sendEmailVerifyCode';

/** Thrown by login2() when Ecovacs wants an e-mailed code for this device. */
export class LoginRiskCheckRequired extends Error {
  constructor(readonly riskTicket: string) {
    super('Ecovacs requires e-mail verification for this device (login risk check)');
    this.name = 'LoginRiskCheckRequired';
  }
}

/** Route the two v2 endpoints to the v2 private API (the library only knows v1). */
function useV2Paths(api: any): void {
  if (api.__v2Paths) return;
  const orig = api.getPortalPath.bind(api);
  api.getPortalPath = (p: string) => {
    const base = orig(p);
    return (p === LOGIN2_PATH || p === RISK_VERIFY_PATH) ? base.replace('/v1/private/', '/v2/private/') : base;
  };
  api.__v2Paths = true;
}

function encrypt(api: any, text: string, publicKey: string): string {
  const ctor = api.constructor;
  if (typeof ctor?.encryptWithPublicKey !== 'function') {
    throw new Error('ecovacs-deebot is missing encryptWithPublicKey (needs 1.0.0-alpha.23 or newer)');
  }
  return ctor.encryptWithPublicKey(text, publicKey);
}

/**
 * Password login (login2). Resolves with the login access token handed to completeLogin(),
 * or throws LoginRiskCheckRequired when the device must be verified by e-mail.
 */
export async function login2(api: any, email: string, password: string): Promise<void> {
  useV2Paths(api);
  api.account = email; // used by encryptAccount() for the code request
  const publicKey = await api.getVerificationPublicKey();
  const res = await api.callVerificationApi(LOGIN2_PATH, {
    encryptAccount: encrypt(api, email, publicKey),
    encryptPwd: encrypt(api, password, publicKey),
  });
  if (res?.loginResult === 'HIGH_RISK') {
    if (!res.riskTicket) throw new Error('Ecovacs login2: HIGH_RISK response without riskTicket');
    throw new LoginRiskCheckRequired(String(res.riskTicket));
  }
  if (!res?.uid || !res?.accessToken) throw new Error('Ecovacs login2: response without uid/accessToken');
  api.uid = res.uid;
  await api.completeLogin(res.accessToken);
}

/** Ask Ecovacs to e-mail a login risk-check code. Returns the verifyId needed to confirm it. */
export async function requestRiskCode(api: any, email: string): Promise<string> {
  useV2Paths(api);
  api.account = email;
  const res = await api.callVerificationApi(SEND_CODE_PATH, {
    encryptEmail: await api.encryptAccount(email),
    verifyType: 'EMAIL_LOGIN_RISK_CHECK',
    supportChar: 'N',
    isForce: 'N',
  });
  if (!res?.verifyId) throw new Error('Ecovacs sendEmailVerifyCode: response without verifyId');
  return String(res.verifyId);
}

/**
 * Confirm the e-mailed code and finish the login. Returns the login access token so the caller
 * can keep the verified device identity (uid + accessToken) for later logins.
 * An invalid/expired code throws the library's InvalidVerificationCode (Ecovacs code 1012).
 */
export async function verifyRiskCode(api: any, email: string, riskTicket: string, verifyId: string,
                                     code: string): Promise<{ uid: string; accessToken: string }> {
  useV2Paths(api);
  api.account = email;
  const res = await api.callVerificationApi(RISK_VERIFY_PATH, {
    riskTicket,
    encryptEmail: await api.encryptAccount(email),
    verifyId,
    verifyCode: String(code).trim(),
  });
  if (!res?.uid || !res?.accessToken) throw new Error('Ecovacs loginByRiskVerify: response without uid/accessToken');
  api.uid = res.uid;
  await api.completeLogin(res.accessToken);
  return { uid: String(res.uid), accessToken: String(res.accessToken) };
}
