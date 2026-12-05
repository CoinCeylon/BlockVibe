import { AppErrorBoundary } from './components/common/AppErrorBoundary'
import { AuthProvider } from './contexts/AuthProvider'
import { WalletProvider } from './contexts/WalletContext'
import { AppRouter } from './routes/AppRouter'

function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <WalletProvider>
          <AppRouter />
        </WalletProvider>
      </AuthProvider>
    </AppErrorBoundary>
  )
}

export default App
