import { AuthProvider } from './contexts/AuthProvider'
import { WalletProvider } from './contexts/WalletContext'
import { AppRouter } from './routes/AppRouter'

function App() {
  return (
    <AuthProvider>
      <WalletProvider>
        <AppRouter />
      </WalletProvider>
    </AuthProvider>
  )
}

export default App
