import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useStore } from '../../store/store'

/** keeps the shell alive if a page fails, and offers a way back */
export class PageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page failed to render', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="pagefail">
        <h1>This page couldn't load</h1>
        <p>Something in the saved demo data didn't fit. Resetting the demo data fixes it.</p>
        <code className="mono">{this.state.error.message}</code>
        <div className="pagefail__actions">
          <button
            className="btn btn--primary btn--md"
            onClick={() => {
              useStore.getState().reset()
              this.setState({ error: null })
            }}
          >
            Reset demo data
          </button>
          <button className="btn btn--secondary btn--md" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    )
  }
}
