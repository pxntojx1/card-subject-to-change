import { Component, type ReactNode, useState } from 'react';
import type { World } from '../engine';
import { bugReport, noteError } from './report';
import { exportWorld } from './storage';

/** Copies the details of a bug. Where the clipboard is blocked, shows them to copy by hand. */
export function CopyReport({ world }: { world?: World | null }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const text = bugReport(world);
  return (
    <>
      <button className="pill" onClick={() => {
        const manual = () => setState('manual');
        if (!navigator.clipboard) return manual();
        navigator.clipboard.writeText(text).then(() => setState('copied'), manual);
      }}>{state === 'copied' ? 'Copied' : 'Copy the details'}</button>
      {state === 'manual' && <textarea className="report-text" readOnly aria-label="Bug report" value={text} rows={8} data-no-i18n onFocus={(e) => e.target.select()} />}
    </>
  );
}

interface Props {
  children: ReactNode;
  world?: World | null;
  /** Changing it clears the error: another page, another save. */
  resetKey?: string;
  /** The way out that isn't broken. */
  escape: { label: string; run: () => void };
}

/** One broken page doesn't take the whole game down: it says so and offers a way out. */
export class ErrorBoundary extends Component<Props, { error: unknown; key?: string }> {
  state: { error: unknown; key?: string } = { error: null, key: this.props.resetKey };
  static getDerivedStateFromError(error: unknown) { return { error }; }
  static getDerivedStateFromProps(props: Props, state: { error: unknown; key?: string }) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }
  componentDidCatch(error: unknown) { noteError(error); }
  render() {
    if (!this.state.error) return this.props.children;
    const { world, escape } = this.props;
    return (
      <section className="panel broke" role="alert">
        <h2>This page broke</h2>
        <p>The rest of the game still works. If it keeps happening, copy the details and send them along with your save so it can be fixed. Once you have played a week, the main menu can also bring back an older copy of it, under Load save.</p>
        <div className="row">
          <button className="pill primary" onClick={() => { this.setState({ error: null }); escape.run(); }}>{escape.label}</button>
          <CopyReport world={world} />
          {world && <button className="pill ghost" onClick={() => void exportWorld(world)}>Export save</button>}
        </div>
      </section>
    );
  }
}
