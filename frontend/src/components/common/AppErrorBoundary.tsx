import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RotateCcw } from 'lucide-react'
import { ROUTES } from '../../constants/routes'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  hasError: boolean
}

/**
 * Catches unexpected UI rendering errors without exposing internal stack traces
 * or sensitive procurement session data.
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    hasError: false,
  }

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    void error
    void info
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <Card padding="lg" className="w-full max-w-md border-[#E2E8F0] bg-white">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">
                Something went wrong
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                FairTender encountered an unexpected interface error. Your saved
                procurement records remain safe. Reload the view or return to the
                home page.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  }
                  onClick={() => window.location.reload()}
                >
                  Reload Application
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Home className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    this.setState({ hasError: false })
                    window.location.assign(ROUTES.HOME)
                  }}
                >
                  Return Home
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    )
  }
}
