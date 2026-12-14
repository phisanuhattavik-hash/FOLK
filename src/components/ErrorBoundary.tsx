import React from 'react';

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
    let readable = error.message;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = `${parsed.error} (${parsed.operationType || 'operation'} · ${parsed.path || 'firestore'})`;
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F8F6] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E5E4DF] rounded-xl p-8 space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-[#B91C1C]">
              System Notice
            </p>
            <h1 className="text-xl font-semibold text-[#141413]">
              เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล
            </h1>
            <p className="text-sm text-[#575652] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-[#141413] text-[#F8F8F6] rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer"
            >
              โหลดหน้าใหม่
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
