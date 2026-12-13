import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import { type ContractRouterClient, type InferContractRouterOutputs } from '@orpc/contract'
import { createTanstackQueryUtils } from '@orpc/tanstack-query'
import { type contract } from '#contract'

export type ApiClient = ContractRouterClient<typeof contract>

/** What each procedure answers, by its name. */
export type ApiOutputs = InferContractRouterOutputs<typeof contract>

// Same origin as the bot: the session cookie goes along, no CORS
export const apiClient: ApiClient = createORPCClient(new RPCLink({ url: `${window.location.origin}/rpc` }))

export const orpcFor = (client: ApiClient) => createTanstackQueryUtils(client)

export type Orpc = ReturnType<typeof orpcFor>
