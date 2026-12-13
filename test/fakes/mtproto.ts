import { type MtprotoClient } from '#adapters/mtproto/client'

/** A GramJS client stand-in with an empty history; `disconnect` can be made to hang. */
export const fakeMtproto = ({ disconnect = async () => {} }: { disconnect?: () => Promise<void> } = {}) => {
  const client = {
    connected: false,
    connect: async () => { client.connected = true },
    disconnect,
    getDialogs: async () => [],
    getInputEntity: async () => ({}),
    invoke: async () => ({ messages: [] }),
    getMessages: async () => []
  }
  // The library boundary: the fake implements only the GramJS methods the app calls
  return client as unknown as MtprotoClient
}
