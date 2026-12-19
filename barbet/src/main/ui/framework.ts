import { DEBUG } from 'src/main/util/build-info'

interface Context {
  readonly element: Node
  readonly anchor: Node | null
  readonly depth: number
  onDispose(cleanup: () => void): void
  dispose(): void
}

const enum Phase {
  Idle,
  DOMSetup,
  TransformUpdate,
  SinkUpdate,
}

const enum SignalState {
  Clean,
  Check,
  Dirty,
}

const SYMBOL_SUBSCRIBE = Symbol()
const SYMBOL_UNSUBSCRIBE = Symbol()
const SYMBOL_ENSURE_UPDATED = Symbol()
const SYMBOL_GET_VERSION = Symbol()

interface Subscriber {
  onDirty(): void
  onCheck(): void
}

interface Subscribable {
  [SYMBOL_SUBSCRIBE](subscriber: Subscriber): void
  [SYMBOL_UNSUBSCRIBE](subscriber: Subscriber): void
  [SYMBOL_ENSURE_UPDATED](): void
  [SYMBOL_GET_VERSION](): number
}

export interface RoSignal<T> extends Subscribable {
  get(): T
}
export interface Signal<T> extends RoSignal<T> {
  set(v: T): void
}
export type MaybeSignal<T> = T | RoSignal<T>

const isSignal = <T>(value: MaybeSignal<T>): value is RoSignal<T> =>
  value !== null && typeof value === 'object' && SYMBOL_SUBSCRIBE in value

let phase = Phase.Idle
let rootContext: Context | null = null
let currentContext: Context | null = null
let activeReadSignals: Map<Subscribable, number> | null = null
let updateScheduled = false

const dirtyTransformsByDepth: Set<() => void>[] = []
const dirtyConditionalsByDepth: Set<() => void>[] = []
const dirtySideEffects = new Set<() => void>()

const requireSetupContext = (): Context => {
  if (DEBUG && (!currentContext || phase !== Phase.DOMSetup)) {
    throw new Error(`invalid context/phase: ${phase}`)
  }
  return currentContext!
}

const createContext = (element: Node, anchor: Node | null, depth: number): Context => {
  const cleanups: (() => void)[] = []
  let disposed = false
  return {
    element,
    anchor,
    depth,
    onDispose(cleanup: () => void) {
      if (disposed) {
        cleanup()
        return
      }
      cleanups.push(cleanup)
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (let i = cleanups.length - 1; i >= 0; i--) cleanups[i]!()
      cleanups.length = 0
    },
  }
}

const insertNode = (parent: Context, node: ChildNode, registerRemove: boolean) => {
  if (parent.anchor !== null) {
    parent.element['insertBefore'](node, parent.anchor)
    if (registerRemove) {
      parent.onDispose(() => {
        node['remove']()
      })
    }
  } else {
    parent.element['appendChild'](node)
  }
}

export const onDispose = (cleanup: () => void) => {
  requireSetupContext().onDispose(cleanup)
}

const flush = () => {
  updateScheduled = true

  for (let depth = 0; depth < dirtyTransformsByDepth.length || depth < dirtyConditionalsByDepth.length; depth++) {
    const transforms = dirtyTransformsByDepth[depth]
    if (transforms) {
      phase = Phase.TransformUpdate
      for (const fn of transforms) fn()
      transforms.clear()
    }

    const conditionals = dirtyConditionalsByDepth[depth]
    if (conditionals) {
      phase = Phase.TransformUpdate
      for (const fn of conditionals) fn()
      conditionals.clear()
    }
  }
  dirtyTransformsByDepth.length = 0
  dirtyConditionalsByDepth.length = 0

  phase = Phase.SinkUpdate
  for (const fn of dirtySideEffects) fn()
  dirtySideEffects.clear()

  phase = Phase.Idle
  updateScheduled = false
}

const scheduleUpdate = () => {
  if (updateScheduled || phase === Phase.DOMSetup) return
  updateScheduled = true
  queueMicrotask(flush)
}

const queueAtDepth = (buckets: Set<() => void>[], depth: number, fn: () => void) => {
  ;(buckets[depth] ??= new Set()).add(fn)
  scheduleUpdate()
}

const createSignalTracker = (subscriber: Subscriber) => {
  let currentSignals = new Map<Subscribable, number>()
  let spareSignals = new Map<Subscribable, number>()

  return {
    getSignals: () => currentSignals,
    track<T>(func: () => T): T {
      const outerSignals = activeReadSignals
      activeReadSignals = spareSignals
      const result = func()
      activeReadSignals = outerSignals
      for (const s of currentSignals.keys()) {
        if (!spareSignals.has(s)) s[SYMBOL_UNSUBSCRIBE](subscriber)
      }
      for (const s of spareSignals.keys()) {
        if (!currentSignals.has(s)) s[SYMBOL_SUBSCRIBE](subscriber)
      }
      currentSignals.clear()
      const previous = currentSignals
      currentSignals = spareSignals
      spareSignals = previous
      return result
    },
    dispose() {
      for (const s of currentSignals.keys()) s[SYMBOL_UNSUBSCRIBE](subscriber)
      currentSignals.clear()
    },
  }
}

export const SideEffect = (func: () => void | (() => void)) => {
  const ctx = requireSetupContext()
  let disposed = false
  let cleanup: (() => void) | undefined

  const runCleanup = () => {
    if (cleanup) {
      cleanup()
      cleanup = undefined
    }
  }

  const update = () => {
    if (disposed) return
    runCleanup()
    const result = tracker.track(func)
    cleanup = typeof result === 'function' ? result : undefined
  }

  const subscriber: Subscriber = {
    onDirty() {
      if (disposed) return
      dirtySideEffects.add(update)
      scheduleUpdate()
    },
    onCheck() {},
  }

  const tracker = createSignalTracker(subscriber)
  ctx.onDispose(() => {
    disposed = true
    runCleanup()
    tracker.dispose()
  })
  subscriber.onDirty()
}

export const Transform = <T>(transform: () => T): RoSignal<T> => {
  const ctx = requireSetupContext()

  let state = SignalState.Clean
  let initialized = false
  let disposed = false
  let version = 0
  let currentValue: any = null
  const listeners = new Set<Subscriber>()

  const ensureUpdated = () => {
    if (disposed || state === SignalState.Clean) return

    if (state === SignalState.Check) {
      let dependencyChanged = false
      for (const [dependency, dependencyVersion] of tracker.getSignals()) {
        dependency[SYMBOL_ENSURE_UPDATED]()
        if (dependency[SYMBOL_GET_VERSION]() !== dependencyVersion) {
          dependencyChanged = true
          break
        }
      }
      if (!dependencyChanged) {
        state = SignalState.Clean
        return
      }
      state = SignalState.Dirty
    }

    const newValue = tracker.track(transform)
    state = SignalState.Clean

    if (!initialized || currentValue !== newValue) {
      initialized = true
      currentValue = newValue
      version++
      for (const l of listeners) l.onDirty()
    }
  }

  const subscriber: Subscriber = {
    onDirty() {
      if (disposed || state === SignalState.Dirty) return
      const wasClean = state === SignalState.Clean
      state = SignalState.Dirty
      if (wasClean) {
        queueAtDepth(dirtyTransformsByDepth, ctx.depth, ensureUpdated)
        for (const l of listeners) l.onCheck()
      }
    },
    onCheck() {
      if (disposed || state !== SignalState.Clean) return
      state = SignalState.Check
      queueAtDepth(dirtyTransformsByDepth, ctx.depth, ensureUpdated)
      for (const l of listeners) l.onCheck()
    },
  }

  const tracker = createSignalTracker(subscriber)
  ctx.onDispose(() => {
    disposed = true
    tracker.dispose()
    listeners.clear()
  })
  subscriber.onDirty()

  return {
    get(): T {
      if (DEBUG && disposed) throw new Error('signal is disposed')
      if (DEBUG && phase === Phase.DOMSetup) throw new Error('cannot get in DOMSetup')
      if (state !== SignalState.Clean) {
        const previousPhase = phase
        phase = Phase.TransformUpdate
        ensureUpdated()
        phase = previousPhase
      }
      activeReadSignals?.set(this, version)
      return currentValue
    },
    [SYMBOL_SUBSCRIBE](subscriber: Subscriber) {
      if (DEBUG && disposed) throw new Error('signal is disposed')
      listeners.add(subscriber)
    },
    [SYMBOL_UNSUBSCRIBE](subscriber: Subscriber) {
      listeners.delete(subscriber)
    },
    [SYMBOL_ENSURE_UPDATED]: ensureUpdated,
    [SYMBOL_GET_VERSION]: () => version,
  }
}

export const Variable = <T>(defaultValue: T): Signal<T> => {
  const ctx = requireSetupContext()

  let disposed = false
  let version = 0
  let currentValue = defaultValue
  const listeners = new Set<Subscriber>()

  ctx.onDispose(() => {
    disposed = true
    listeners.clear()
  })

  return {
    get(): T {
      if (DEBUG && disposed) throw new Error('signal is disposed')
      if (DEBUG && phase === Phase.DOMSetup) throw new Error('cannot get in DOMSetup')
      activeReadSignals?.set(this, version)
      return currentValue
    },
    set(value: T): void {
      if (DEBUG && disposed) throw new Error('signal is disposed')
      if (DEBUG && phase !== Phase.Idle) throw new Error(`cannot set in phase ${phase}`)
      if (value === currentValue) return
      currentValue = value
      version++
      for (const l of listeners) l.onDirty()
    },
    [SYMBOL_SUBSCRIBE](subscriber: Subscriber) {
      if (DEBUG && disposed) throw new Error('signal is disposed')
      listeners.add(subscriber)
    },
    [SYMBOL_UNSUBSCRIBE](subscriber: Subscriber) {
      listeners.delete(subscriber)
    },
    [SYMBOL_ENSURE_UPDATED]() {},
    [SYMBOL_GET_VERSION]: () => version,
  }
}

export const initRoot = (init: () => void, className?: string): HTMLDivElement => {
  if (DEBUG && rootContext) throw new Error('root already initialized')

  const htmlElement = document.createElement('div')
  if (className) htmlElement['classList']['add'](className)
  rootContext = createContext(htmlElement, null, 0)

  phase = Phase.DOMSetup
  currentContext = rootContext
  init()
  currentContext = null
  phase = Phase.Idle

  flush()
  return htmlElement
}

export const disposeRoot = () => {
  if (!rootContext) return
  rootContext.dispose()
  rootContext = null
  dirtyTransformsByDepth.length = 0
  dirtyConditionalsByDepth.length = 0
  dirtySideEffects.clear()
  updateScheduled = false
  phase = Phase.Idle
  currentContext = null
  activeReadSignals = null
}

export interface DomEventListenerObject<E extends Event> {
  readonly handler: (event: E) => void
  readonly passive?: boolean
  readonly capture?: boolean
  readonly once?: boolean
}

export type DomEventHandler<E extends Event> = ((event: E) => void) | DomEventListenerObject<E>

const EVENT_NAMES = {
  click: 'click',
  input: 'input',
  change: 'change',
  pointerdown: 'pointerdown',
  pointerup: 'pointerup',
  pointermove: 'pointermove',
  pointerleave: 'pointerleave',
  keydown: 'keydown',
  keyup: 'keyup',
  focus: 'focus',
  blur: 'blur',
} as const satisfies { readonly [K in keyof HTMLElementEventMap]?: K }

export type DomEventHandlers = {
  readonly [K in keyof typeof EVENT_NAMES]?: DomEventHandler<HTMLElementEventMap[K]>
}

export type DomAttributeValue = string | boolean | null

export type DomClassNames = readonly string[] | Readonly<Record<string, MaybeSignal<boolean> | undefined>>

export interface DomElementOptions {
  readonly classNames?: DomClassNames
  readonly textContent?: MaybeSignal<string>
  readonly attributes?: Readonly<Record<string, MaybeSignal<DomAttributeValue> | undefined>>
  readonly style?: Readonly<Record<string, MaybeSignal<string | null> | undefined>>
  readonly on?: DomEventHandlers
}

const applyAttribute = (htmlElement: HTMLElement, name: string, value: DomAttributeValue) => {
  if (name === 'value') {
    ;(htmlElement as any)['value'] = value ?? ''
    return
  }
  if (name === 'checked') {
    ;(htmlElement as any)['checked'] = Boolean(value)
    return
  }
  if (value === null || value === false) {
    htmlElement['removeAttribute'](name)
  } else {
    htmlElement['setAttribute'](name, value === true ? '' : value)
  }
}

const bind = <T>(value: MaybeSignal<T>, apply: (v: T) => void) => {
  if (isSignal(value)) {
    SideEffect(() => {
      apply(value.get())
    })
  } else {
    apply(value)
  }
}

export const Element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: DomElementOptions = {},
  body?: () => void,
): HTMLElementTagNameMap[K] => {
  if (DEBUG && options.textContent !== undefined && body) {
    throw new Error('cannot use textContent together with body')
  }

  const parent = requireSetupContext()
  const htmlElement = document.createElement(tag)
  insertNode(parent, htmlElement, true)
  const ctx = createContext(htmlElement, null, parent.depth)
  parent.onDispose(ctx.dispose)

  const previousContext = currentContext
  currentContext = ctx

  if (options.on) {
    for (const [key, entry] of Object.entries(options.on)) {
      if (!entry) continue
      const eventName = (EVENT_NAMES as Record<string, string | undefined>)[key] ?? key
      const handler = (typeof entry === 'function' ? entry : entry.handler) as EventListener
      const listenerOptions =
        typeof entry === 'function'
          ? undefined
          : { 'passive': entry.passive, 'capture': entry.capture, 'once': entry.once }
      htmlElement.addEventListener(eventName, handler, listenerOptions)
      ctx.onDispose(() => htmlElement.removeEventListener(eventName, handler, listenerOptions))
    }
  }

  if (options.classNames) {
    const classList = htmlElement.classList
    if (Array.isArray(options.classNames)) {
      for (const name of options.classNames as readonly string[]) {
        if (DEBUG && name.indexOf(' ') !== -1) {
          throw new Error(`invalid class token: ${name}`)
        }
        classList.add(name)
      }
    } else {
      for (const [name, value] of Object.entries(
        options.classNames as Readonly<Record<string, MaybeSignal<boolean> | undefined>>,
      )) {
        if (DEBUG && name.indexOf(' ') !== -1) {
          throw new Error(`invalid class token: ${name}`)
        }
        if (value !== undefined) {
          bind(value, v => classList.toggle(name, v))
        }
      }
    }
  }
  if (options.textContent !== undefined) bind(options.textContent, v => (htmlElement['textContent'] = v))

  if (options.attributes) {
    for (const [name, value] of Object.entries(options.attributes)) {
      if (value !== undefined) bind(value, v => applyAttribute(htmlElement, name, v))
    }
  }

  if (options.style) {
    for (const [name, value] of Object.entries(options.style)) {
      if (value !== undefined) {
        bind(value, v => {
          if (v === null) htmlElement['style']['removeProperty'](name)
          else htmlElement['style']['setProperty'](name, v)
        })
      }
    }
  }

  if (body) body()

  currentContext = previousContext
  return htmlElement
}

export const MountNode = <T extends ChildNode>(node: T, body?: () => void): T => {
  const parent = requireSetupContext()
  insertNode(parent, node, true)
  if (body) {
    const ctx = createContext(node, null, parent.depth)
    parent.onDispose(ctx.dispose)
    const previousContext = currentContext
    currentContext = ctx
    body()
    currentContext = previousContext
  }
  return node
}

export const ConditionalElement = (condition: RoSignal<boolean>, body: () => void) => {
  const ctx = requireSetupContext()
  const anchor = document['createComment']('')
  insertNode(ctx, anchor, false)

  let disposed = false
  let mountedBranch: Context | null = null

  const update = () => {
    if (disposed) return
    const shouldMount = condition.get()
    if (shouldMount && !mountedBranch) {
      const branchCtx = createContext(ctx.element, anchor, ctx.depth + 1)
      phase = Phase.DOMSetup
      currentContext = branchCtx
      body()
      currentContext = null
      phase = Phase.TransformUpdate
      mountedBranch = branchCtx
    } else if (!shouldMount && mountedBranch) {
      mountedBranch.dispose()
      mountedBranch = null
    }
  }

  const subscriber: Subscriber = {
    onDirty() {
      if (!disposed) queueAtDepth(dirtyConditionalsByDepth, ctx.depth, update)
    },
    onCheck() {},
  }

  condition[SYMBOL_SUBSCRIBE](subscriber)
  ctx.onDispose(() => {
    disposed = true
    condition[SYMBOL_UNSUBSCRIBE](subscriber)
    mountedBranch?.dispose()
    mountedBranch = null
    anchor['remove']()
  })
  subscriber.onDirty()
}

export const ToString = <T>(v: RoSignal<T>) => Transform(() => v.get()?.toString() ?? '<null>')
export const NotNull = <T>(v: RoSignal<T>) => Transform(() => v.get() != null)

export const Div = (options?: DomElementOptions, body?: () => void) => Element('div', options, body)
export const Br = (options?: DomElementOptions, body?: () => void) => Element('br', options, body)
export const Span = (options?: DomElementOptions, body?: () => void) => Element('span', options, body)
export const Button = (options?: DomElementOptions, body?: () => void) => Element('button', options, body)
