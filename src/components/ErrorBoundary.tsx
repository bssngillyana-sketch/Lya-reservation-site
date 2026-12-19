import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught ErrorBoundary exception:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let friendlyMsg = "Une erreur inattendue est survenue lors de l'opération.";
      if (this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendlyMsg =
          "Accès refusé par les règles de sécurité Firestore. Vérifiez que vous êtes connecté avec le compte autorisé.";
      }

      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-black/10 rounded-2xl p-8 text-center shadow-sm">
            <p className="text-xs uppercase tracking-widest text-zinc-400 mb-2">Art BY lya</p>
            <h2 className="font-editorial text-3xl text-zinc-900 mb-3">
              Interruption momentanée
            </h2>
            <p className="text-sm text-zinc-600 mb-6 leading-relaxed">{friendlyMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-full bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 transition-colors"
            >
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
