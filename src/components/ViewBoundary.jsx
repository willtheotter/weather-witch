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
    return (
      <div className="status status-error" role="alert">
        <p>
          <span aria-hidden="true">✦</span> The {this.props.name ?? 'section'} hit a snag and couldn’t be shown.
        </p>
        <p className="aside">{String(this.state.error?.message ?? this.state.error)}</p>
        <button type="button" className="link-button" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    );
  }
}
