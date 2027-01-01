import { can, MemberPermissions } from '@seampan/room-snapshot'
import { sleep } from '@seampan/util'
import KeyboardController from '@utils/keyboard-controller'
import { initKeyboardMappings } from '@utils/keyboard-mappings'
import CONFIG, {
  initSettingsFromLocalStorage,
  observeSetting,
  saveSettingsToLocalStorage,
} from '@utils/persistence/observable-settings'
import { addSaveCallback, registerSaveSettingsCallback } from '@utils/persistence/serializable-settings'
import IndexedState from '@utils/state/indexed-state'
import { GameSession } from '../game-session'
import { createLocalSession } from '../game-session/local'
import { createRemoteConnection } from '../game-session/remote'
import { defaults, NetworkStateField } from '../network/state'
import { createUi } from '../ui/root'

initSettingsFromLocalStorage()
addSaveCallback(() => saveSettingsToLocalStorage())
registerSaveSettingsCallback()
KeyboardController.registerToWindow()
initKeyboardMappings()

document['body'].classList['remove']('not-loaded-body')

let session: GameSession | null = null
const uiHandlers = createUi({
  root: document['body'],
  isPaused(): boolean {
    return session?.isPaused() === true
  },
  onPauseRequested() {
    session?.pause()
  },
  onResumeRequested() {
    session?.resume(CONFIG.get('other/tps'))
  },
  dispatchAction(action) {
    session?.dispatchAction(action)
  },
})

const setupAutopause = () => {
  let shouldPauseOnBlur = false
  observeSetting('other/pause-on-blur', v => (shouldPauseOnBlur = v))
  let shouldResumeOnFocus = false
  window.addEventListener('blur', () => {
    shouldResumeOnFocus = shouldPauseOnBlur && session?.isMultiplayer() === false && session?.pause() === true
  })
  window.addEventListener('focus', () => {
    if (shouldResumeOnFocus && shouldPauseOnBlur && session?.isMultiplayer() === false)
      session?.resume(CONFIG.get('other/tps'))
  })
}
setupAutopause()

observeSetting('other/tps', tps => {
  if (session?.isPaused() === false) session.resume(tps)
})

const waitForOtherPlayers = async (state: IndexedState<typeof defaults>, minCount: number) => {
  while (Object.keys(state.get(NetworkStateField.PlayersInRoom) ?? {}).length < minCount) await sleep(50)
}

const startRemote = async () => {
  const connection = await createRemoteConnection()

  await connection.connect('localhost:3719')

  await connection.joinRoom('default')

  CONFIG.observe('multiplayer/latency', v => connection.setRoomLatencyMilliseconds(v))

  await waitForOtherPlayers(connection.getState(), 1)

  const myRole = (connection.getState().get(NetworkStateField.PlayersInRoom) ?? {})[
    connection.getState().get(NetworkStateField.MyId) ?? ''
  ]?.['role']
  if (can(myRole, MemberPermissions.SendGameState)) {
    console['info']("I'm the owner, waiting for other players")

    const remote = (session = await connection.createSession({}, uiHandlers.canvas.recreate()))
    uiHandlers.attachGame(remote.game)

    await waitForOtherPlayers(connection.getState(), 2)
    connection.lockRoom(true)

    await sleep(100)

    await remote.broadcastGameToOthers()
    console['info']('Game broadcasted')

    await sleep(1000)
    remote.listenForOperations()
    remote.resume(CONFIG.get('other/tps'))
  } else {
    console['info']("I'm not the owner, wait for map to be sent")

    const remote = (session = await connection.waitForGameFromNetwork(uiHandlers.canvas.recreate()))
    uiHandlers.attachGame(remote.game)
    remote.listenForOperations()
  }
}

const startLocal = async () => {
  const local = (session = await createLocalSession({
    gameArgs: {},
    canvas: uiHandlers.canvas.recreate(),
  }))

  uiHandlers.attachGame(local.game)

  local.resume(CONFIG.get('other/tps'))
}

const initPageState = async () => {
  // startRemote()
  startLocal()
}

initPageState().then(() => void 0)
