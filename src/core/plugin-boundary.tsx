"use client";

import { Component, type ReactNode } from "react";

/**
 * Client render failures stay local; plugins own async failure/cleanup.
 * `words` is what the visitor reads in the plugin's place, in the page's
 * language. Without it a failed plugin leaves nothing behind, as in the slots
 * around the page, where a message would lie over the content.
 */
export class PluginBoundary extends Component<
  { children: ReactNode; words?: { failed: string; retry: string } },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const { children, words } = this.props;
    if (!this.state.failed) return children;
    return words ? (
      <div role="status">
        <p>{words.failed}</p>
        <button type="button" onClick={() => this.setState({ failed: false })}>
          {words.retry}
        </button>
      </div>
    ) : null;
  }
}
