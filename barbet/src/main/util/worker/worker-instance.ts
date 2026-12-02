import { JS_ROOT } from '@build'

const trustedTypesPolicy = { 'createScriptURL': (name: string) => `${JS_ROOT}/${name}.js` }
const policy = /* @__PURE__ */ (self as any)['trustedTypes']
  ? (self as any)['trustedTypes']['createPolicy']('other', trustedTypesPolicy)
  : trustedTypesPolicy

type ExportedFunction<A, R = void> =
  | { argument: A; result?: R; transferable?: true; noResponse?: false }
  | { argument: A; result?: never; transferable?: true; noResponse: true }

export const call = <A, R = void>() => ({}) as { argument: A; result: R }
export const callWithTransfer = <A, R = void>() => ({}) as { argument: A; result: R; transferable: true }
export const emit = <A>() => ({ noResponse: true }) as { argument: A; noResponse: true }
export const emitWithTransfer = <A>() => ({ noResponse: true }) as { argument: A; transferable: true; noResponse: true }

export type WorkerSpecification<To extends string, From extends string> = {
  scriptName: string
  to: Record<To, ExportedFunction<any, any>>
  from: Record<From, ExportedFunction<any, any>>
}

type FunctionResult<F extends ExportedFunction<any, any>> = F extends { result: infer R } ? R : void

type ListenerResult<F extends ExportedFunction<any, any>> = F extends { noResponse: true }
  ? void | Promise<void>
  : Promise<FunctionResult<F>> | FunctionResult<F>

type ListenersFor<M extends Record<string, ExportedFunction<any, any>>> = {
  [K in keyof M]: (argument: M[K]['argument']) => ListenerResult<M[K]>
}

type SenderResult<F extends ExportedFunction<any, any>> = F extends { noResponse: true }
  ? undefined
  : Promise<FunctionResult<F>>

type SendersFor<M extends Record<string, ExportedFunction<any, any>>> = {
  [K in keyof M]: M[K] extends { transferable: true }
    ? (argument: M[K]['argument'], transferable: Transferable[]) => SenderResult<M[K]>
    : (argument: M[K]['argument']) => SenderResult<M[K]>
}

type LowLevelMessage =
  { isReply: false; nonce?: number; target: string; argument: any } | { isReply: true; nonce: number; result: any }

const setupSharedCommunications = <T extends WorkerSpecification<any, any>>(
  s: T,
  listeners: ListenersFor<T['from']>,
  universalPostMessage: (msg: any) => void,
  universalPostMessageWithTransfer: (msg: any, transfer: Transferable[]) => void,
) => {
  const internalListeners = Object.fromEntries(
    Object.entries(listeners).map(([name, handler]) => {
      const noResponse = s.from[name]?.noResponse === true
      const processingQueue: any[] = []

      const processNextMessageFromQueue = () => {
        const msg = processingQueue[0]
        if (!msg) return
        ;(async () => {
          let result: any
          try {
            result = await handler(msg.argument)
          } catch (e) {
            console.error(
              'halting handling message',
              msg,
              'at',
              name,
              'in',
              (globalThis as any)['name'] || 'main-frame',
              'due to error',
              e,
            )
            return
          }

          if (noResponse) {
            if (result !== undefined) {
              throw new Error(`Handler '${name}' is marked noResponse but returned a value`)
            }
          } else {
            universalPostMessage({
              isReply: true,
              nonce: msg.nonce,
              result: result,
            } satisfies LowLevelMessage)
          }

          processingQueue.shift()
          processNextMessageFromQueue()
        })()
      }

      return [
        name,
        {
          pushMessage(msg: LowLevelMessage & { isReply: false }): void {
            processingQueue.push(msg)
            if (processingQueue.length !== 1) {
              return
            }
            processNextMessageFromQueue()
          },
        },
      ]
    }),
  )

  const callsSentAwaitingResponse: Map<number, (result: any) => void> = new Map()

  const universalOnMessage = (msg: LowLevelMessage) => {
    if (msg.isReply) {
      const call = callsSentAwaitingResponse.get(msg.nonce)
      if (!call) throw new Error()
      callsSentAwaitingResponse.delete(msg.nonce)
      call(msg.result)
    } else {
      const listener = internalListeners[msg.target]
      if (!listener) {
        console.error('missing handler for', msg)
        return
      }
      listener.pushMessage(msg)
    }
  }

  let nonceCounter = 1
  const senders = Object.fromEntries(
    Object.entries(s.to).map(([name, specEntry]) => {
      if (specEntry.noResponse === true) {
        return [
          name,
          (argument: any, transfer: Transferable[] | undefined = undefined) => {
            const msg = {
              isReply: false,
              target: name,
              argument: argument,
            } satisfies LowLevelMessage
            if (transfer) universalPostMessageWithTransfer(msg, transfer)
            else universalPostMessage(msg)
            return undefined
          },
        ]
      }

      return [
        name,
        (argument: any, transfer: Transferable[] | undefined = undefined) => {
          const nonce = nonceCounter++
          return new Promise(resolve => {
            callsSentAwaitingResponse.set(nonce, resolve)

            const msg = {
              isReply: false,
              target: name,
              nonce: nonce,
              argument: argument,
            } satisfies LowLevelMessage
            if (transfer) universalPostMessageWithTransfer(msg, transfer)
            else universalPostMessage(msg)
          })
        },
      ]
    }),
  )

  return { senders, universalOnMessage }
}

export const spawnNew = async <T extends WorkerSpecification<any, any>>(s: T, listeners: ListenersFor<T['from']>) => {
  const worker = new Worker(policy['createScriptURL'](s.scriptName), { 'name': s.scriptName, 'type': 'module' })

  await new Promise<void>((resolve, reject) => {
    // worker will send a ready message once loaded
    worker['addEventListener']('message', () => resolve(), { 'once': true })
    worker['addEventListener']('error', () => reject('failed to load worker'))
  })

  // worker is loaded, let's start setting up listeners

  const universalPostMessage = (msg: any) => worker['postMessage'](msg)
  const universalPostMessageWithTransfer = (msg: any, transfer: Transferable[]) => worker['postMessage'](msg, transfer)

  const { senders, universalOnMessage } = setupSharedCommunications(
    s,
    listeners,
    universalPostMessage,
    universalPostMessageWithTransfer,
  )

  worker['addEventListener']('message', event => {
    universalOnMessage(event['data'] as LowLevelMessage)
  })

  return {
    rpc: senders,
    terminate() {
      worker['terminate']()
    },
  } as {
    rpc: SendersFor<T['to']>
    terminate(): void
  }
}

export const bind = <T extends WorkerSpecification<any, any>>(s: T, listeners: ListenersFor<T['to']>) => {
  globalThis['postMessage'](null)

  const universalPostMessage = (msg: any) => globalThis['postMessage'](msg)
  const universalPostMessageWithTransfer = (msg: any, transfer: Transferable[]) =>
    (globalThis as unknown as DedicatedWorkerGlobalScope)['postMessage'](msg, transfer)

  const sCloned = { ...s, to: s.from, from: s.to }
  const { senders, universalOnMessage } = setupSharedCommunications(
    sCloned,
    listeners,
    universalPostMessage,
    universalPostMessageWithTransfer,
  )

  globalThis['addEventListener']('message', event => {
    universalOnMessage(event['data'] as LowLevelMessage)
  })

  return senders as SendersFor<T['from']>
}
