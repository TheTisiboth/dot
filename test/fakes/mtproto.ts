import { type MtprotoClient } from '#adapters/mtproto/client'

/** A GramJS client stand-in with an empty history; `disconnect` can be made to hang, and an `unreachable` one never connects. */
export const fakeMtproto = ({ disconnect = async () => {}, unreachable = false }: { disconnect?: () => Promise<void>; unreachable?: boolean } = {}) => {
  const client = {
    connected: false,
    connect: async () => {
      if (unreachable) throw new Error('MTProto unreachable')
      client.connected = true
    },
    disconnect,
    getDialogs: async () => [],
    getInputEntity: async () => ({}),
    invoke: async () => ({ messages: [] }),
    getMessages: async () => []
  }
  // The library boundary: the fake implements only the GramJS methods the app calls
  return client as unknown as MtprotoClient
}
