import * as oidc from 'openid-client'
import { z } from 'zod'
import { type IdentityProvider } from '#panel/ports'

const TELEGRAM_ISSUER = new URL('https://oauth.telegram.org')
// Seconds, as openid-client counts them: for discovery and every call after it
const OIDC_TIMEOUT_S = 5

// Telegram has no userinfo endpoint: the user is in the ID token. `sub` is not the Telegram id, `id` is
const claimsSchema = z.object({ id: z.union([z.number(), z.string()]).transform(String), name: z.string().optional(), given_name: z.string().optional() })

interface TelegramLoginConfig { clientId: string; clientSecret: string; redirectUri: URL }

/** Log in with Telegram through openid-client. Discovery waits for the first login, and is tried again after a failure. */
export const telegramLogin = ({ clientId, clientSecret, redirectUri }: TelegramLoginConfig): IdentityProvider => {
  let configuration: Promise<oidc.Configuration> | undefined
  const discovered = () => {
    configuration ??= oidc.discovery(TELEGRAM_ISSUER, clientId, clientSecret, oidc.ClientSecretBasic(clientSecret), { timeout: OIDC_TIMEOUT_S })
      .catch((error: unknown) => { configuration = undefined; throw error })
    return configuration
  }

  return {
    async start() {
      const codeVerifier = oidc.randomPKCECodeVerifier()
      const state = oidc.randomState()
      const url = oidc.buildAuthorizationUrl(await discovered(), {
        redirect_uri: redirectUri.href,
        scope: 'openid profile',
        code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
        code_challenge_method: 'S256',
        state
      })
      return { url, check: { state, codeVerifier } }
    },

    async finish(callbackUrl, { state, codeVerifier }) {
      const tokens = await oidc.authorizationCodeGrant(await discovered(), callbackUrl, { pkceCodeVerifier: codeVerifier, expectedState: state, idTokenExpected: true })
      const { id, name, given_name: givenName } = claimsSchema.parse(tokens.claims())
      return { telegramId: id, name: name ?? givenName ?? id }
    }
  }
}
