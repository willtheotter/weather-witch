import { Component } from 'react';

/**
 * Keeps one broken view from taking down the page: shows what failed and a
 * retry button instead. `resetKey` (e.g. the place) clears the error.
 */
export default class ViewBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, key: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error, info) {
    console.error(`${this.props.name ?? 'View'} crashed:`, error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    // After a new version is deployed, an open tab asks for code files that are gone: only a reload helps.
    const stale = /dynamically imported module|module script failed|Loading chunk/i.test(String(this.state.error?.message ?? ''));
    return (
      <div className="status status-error" role="alert">
        <p>
          <span aria-hidden="true">✦</span>{' '}
          {stale ? 'Weather Witch was updated since this tab opened, so this page needs a reload.' : `The ${this.props.name ?? 'section'} hit a snag and couldn’t be shown.`}
        </p>
        {!stale && <p className="aside">{String(this.state.error?.message ?? this.state.error)}</p>}
        <button type="button" className="link-button" onClick={() => (stale ? window.location.reload() : this.setState({ error: null }))}>
          {stale ? 'Reload' : 'Try again'}
        </button>
      </div>
    );
  }
}
