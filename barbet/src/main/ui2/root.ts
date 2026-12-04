import {
  Button,
  ConditionalElement,
  Div,
  Element,
  initRoot,
  MountNode,
  onDispose,
  RoSignal,
  SideEffect,
  Span,
  ToString,
  Transform,
  Variable,
} from 'src/main/ui2/framework'

const Timer = () => {
  const start = performance.now()
  const counter = Variable(0)
  const id = setInterval(() => {
    counter.set(performance.now() - start)
  }, 1000)
  onDispose(() => clearInterval(id))
  return counter as RoSignal<number>
}

const SvgIcon = (paths: string[], size: number = 24) => {
  const svg = document['createElementNS']('http://www.w3.org/2000/svg', 'svg')
  svg['setAttribute']('width', `${size}px`)
  svg['setAttribute']('height', `${size}px`)
  svg['setAttribute']('viewBox', '0 0 24 24')
  return MountNode(svg, () => {
    for (const d of paths) {
      const path = document['createElementNS']('http://www.w3.org/2000/svg', 'path')
      path['setAttribute']('d', d)
      MountNode(path)
    }
  })
}

const TPS_ICON_PATHS = [
  'M16.24 7.76C15.07 6.59 13.54 6 12 6v6l-4.24 4.24c2.34 2.34 6.14 2.34 8.49 0 2.34-2.34 2.34-6.14-.01-8.48zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z',
]

export const bootstrapRootUi = () => {
  const root = initRoot(() => {
    Div({ className: 'one' }, () => {
      const now = Timer()
      const counter = Variable(0)

      Div({ className: 'two' }, () => {
        Element('span', { className: 'three', textContent: ToString(counter) })
      })

      Div({ className: 'two' }, () => {
        Element('span', { className: 'three', textContent: ToString(counter) })
      })

      Div({ className: 'two' }, () => {
        Element('span', { className: 'three', textContent: ToString(counter) })
      })

      Div({}, () => {
        Span({ textContent: ToString(now) })
      })

      SideEffect(() => {
        console.log('xd', now.get())
      })

      const tripled = Transform(() => counter.get() * 3)
      const tripledStr = ToString(tripled)

      const isEven = Transform(() => tripled.get() % 2 === 0)

      const combined = Transform(() => {
        return isEven.get() ? `even ${tripledStr.get()}!` : `lolz`
      })

      Div({ className: 'two' }, () => {
        Element('span', { className: 'three', textContent: combined })
      })
      Button({
        className: 'btn',
        textContent: 'Hello world',
        attributes: {
          'disabled': Transform(() => ((now.get() / 1000) | 0) % 2 === 1),
        },
        on: {
          click() {
            counter.set(counter.get() + 1)
            console.log('clicked')
          },
        },
      })
      ConditionalElement(isEven, () => {
        const now = Timer()
        SvgIcon(TPS_ICON_PATHS)
        Span({ textContent: Transform(() => `Number is EVEN! now is ${now.get()}`) })
      })

      const xd = Variable(0)
      Element('input', {
        attributes: { 'type': 'number' },
        on: {
          input: ev => {
            const value = (ev['target'] as any)['value']
            xd.set(+value || 0)
          },
        },
      })
      Div({ className: 'two', textContent: ToString(xd) })
    })
  })
  document['body']['appendChild'](root)
}
