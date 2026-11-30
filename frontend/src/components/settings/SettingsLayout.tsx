import type { ReactNode } from 'react'

interface SettingsLayoutProps {
  children: ReactNode
}

export function SettingsLayout({ children }: SettingsLayoutProps) {
  return <div className="mx-auto max-w-5xl space-y-6">{children}</div>
}
