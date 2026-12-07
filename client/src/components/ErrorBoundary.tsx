import { Component, ErrorInfo, ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { NightLinkButton } from '@/components/pichangas/night-controls';
import { NightEmpty } from '@/components/pichangas/night-ui';
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
  errorId?: number;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorId: 0,
    showDetails: false
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('=== ERROR BOUNDARY CAUGHT ===');
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
    console.error('Component Stack:', errorInfo.componentStack);
    console.error('=== END ERROR ===');
    this.setState({ errorInfo });
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: undefined, errorInfo: undefined, errorId: (this.state.errorId || 0) + 1 });
  };

  private toggleDetails = () => {
    this.setState({ showDetails: !this.state.showDetails });
  };

  public render() {
    if (this.state.hasError) {
      const { error, errorInfo, showDetails } = this.state;
      
      return (
        <div className="flex min-h-dvh flex-col bg-night font-satoshi text-night-text">
          <NightEmpty
            tone="error"
            icon={<TriangleAlert className="size-icon-empty" />}
            title="Algo salió mal"
            description="Ha ocurrido un error inesperado. Por favor, intenta de nuevo."
            action={
              <div className="flex max-w-lg flex-col items-center gap-3">
                <div className="flex flex-wrap justify-center gap-3">
                  <Button onClick={this.handleRetry}>Reintentar</Button>
                  <Button variant="secondary" onClick={() => window.location.reload()}>Recargar página</Button>
                </div>
                <NightLinkButton onClick={this.toggleDetails} aria-expanded={showDetails} className="underline">
                  {showDetails ? 'Ocultar detalles' : 'Ver detalles del error'}
                </NightLinkButton>
                {showDetails && error && (
                  <div className="max-h-48 w-full overflow-auto rounded-sm bg-night-high p-3 text-left">
                    <p className="mb-2 break-words text-label text-crimson">{error.message}</p>
                    {error.stack && (
                      <pre className="whitespace-pre-wrap break-all text-caption text-night-muted">
                        {error.stack.split('\n').slice(0, 5).join('\n')}
                      </pre>
                    )}
                    {errorInfo?.componentStack && (
                      <pre className="mt-2 whitespace-pre-wrap break-all text-caption text-night-muted">
                        {errorInfo.componentStack.split('\n').slice(0, 5).join('\n')}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            }
          />
        </div>
      );
    }

    return this.props.children;
  }
}