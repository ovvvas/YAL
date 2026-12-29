import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { translate } from '../../core/i18n';
import type { LanguageCode } from '../../core/types';
import { Button } from './Button';

interface ErrorBoundaryProps {
  language: LanguageCode;
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || '',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[YAL ErrorBoundary]', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    const { language } = this.props;
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center flex flex-col items-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)]">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          {translate(language, 'error.title')}
        </h2>
        <p className="mt-2 text-sm text-[var(--text-muted)] max-w-md leading-relaxed">
          {translate(language, 'error.description')}
        </p>
        {this.state.message && (
          <p className="mt-2 text-xs text-[var(--text-muted)] max-w-md truncate">
            {this.state.message}
          </p>
        )}
        <div className="mt-6">
          <Button
            variant="secondary"
            onClick={this.handleRetry}
            iconStart={<RotateCcw className="w-4 h-4" />}
          >
            {translate(language, 'error.retry')}
          </Button>
        </div>
      </div>
    );
  }
}
