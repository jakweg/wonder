import State from '@utils/state'
import IndexedState from '@utils/state/indexed-state'
import { onDispose, RoSignal, Variable } from 'src/main/ui2/framework'

export const observeField = <S, K extends keyof S>(
  state: State<S> | IndexedState<S>,
  key: K,
): RoSignal<Readonly<S[K]>> => {
  const signal = Variable<Readonly<S[K]>>(state.get(key))
  const cancel = state.observe(
    key,
    value => {
      signal.set(value)
    },
    false,
  )
  onDispose(cancel)
  return signal
}

export const intervalSignal = <T>(producer: () => T, intervalMilliseconds: number): RoSignal<T> => {
  const signal = Variable(producer())
  let timeoutId = 0
  let frameId = 0

  const schedule = () => {
    timeoutId = setTimeout(() => {
      frameId = requestAnimationFrame(() => {
        signal.set(producer())
        schedule()
      })
    }, intervalMilliseconds)
  }
  schedule()

  onDispose(() => {
    clearTimeout(timeoutId)
    cancelAnimationFrame(frameId)
  })
  return signal
}
