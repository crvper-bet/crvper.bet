import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * Bulkhead Error Boundary so an exception inside one isolated widget/route
 * never crashes the entire gaming or wallet application.
 */
export default class SectionErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error'
    };
  }

  componentDidCatch(error, info) {
    console.warn(`[Bulkhead:${this.props.name || 'section'}]`, error, info?.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="fintech-card border-rose-500/30 rounded-3xl p-5 my-4 max-w-lg mx-auto text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">
              {this.props.name || 'Section'} temporarily paused
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Other parts of CRVPER remain operational. Retry loading this module.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="btn-ghost px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload {this.props.name || 'Module'}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
