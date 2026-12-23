import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => { cleanup() })

// A file's first test also loads its page's lazy chunk, over the default 1s on CI; kept under Vitest's 5s per test
configure({ asyncUtilTimeout: 4000 })

// jsdom has no layout: the router's scroll restoration calls it
window.scrollTo = () => {}

// jsdom has no layout: recharts' ResponsiveContainer only needs the observer to exist
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom has no layout: Radix's select scrolls the picked option into view
Element.prototype.scrollIntoView = () => {}

// jsdom opens no dialog
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () {
  this.open = false
  this.dispatchEvent(new Event('close'))
}
