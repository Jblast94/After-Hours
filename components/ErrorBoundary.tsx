'use client';

import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('After Hours ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#0E0F12] text-[#F3EFEA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181A20] border border-white/10 p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#D98A3C]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-lg">Scene Interrupted</h2>
            </div>
            <p className="text-sm text-[#B4B0A8] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#D98A3C] text-[#0E0F12] text-xs font-semibold uppercase tracking-wider hover:bg-[#e59a4e] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload Studio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
