'use client';

import React, { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md bg-zinc-900 border border-zinc-800 p-8 rounded-2xl shadow-2xl">
            <h2 className="text-xl font-bold text-rose-400 mb-2">Something interrupted the scene.</h2>
            <p className="text-sm text-zinc-400 mb-6">{this.state.error?.message || 'An unexpected error occurred in the simulation stage.'}</p>
            <button
              onClick={() => window.location.reload()}
              className="bg-zinc-800 hover:bg-zinc-700 text-white font-medium px-6 py-2.5 rounded-xl transition"
            >
              Restart Scene
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
