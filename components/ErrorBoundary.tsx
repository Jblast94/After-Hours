'use client';

import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interruption occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('After Hours ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0E0F12] text-[#F4F1EA] p-6">
          <div className="max-w-md w-full bg-[#181A20] border border-white/10 rounded-xl p-8 space-y-5">
            <h1 className="font-display text-2xl font-semibold text-[#F4F1EA]">
              Scene Interrupted
            </h1>
            <p className="text-sm text-[#A1A4AE] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D98A3C] text-[#0E0F12] text-sm font-semibold hover:bg-[#E59B50] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Stage
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
