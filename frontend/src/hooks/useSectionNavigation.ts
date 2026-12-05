import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ROUTES } from '../constants/routes'

/**
 * Navigates cleanly across routes and in-page section anchors from any page.
 */
export function useSectionNavigation(onNavigate?: () => void) {
  const location = useLocation()
  const navigate = useNavigate()

  return useCallback(
    (href: string) => {
      onNavigate?.()

      if (href === ROUTES.HOME) {
        if (location.pathname === ROUTES.HOME) {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        } else {
          navigate(ROUTES.HOME)
        }
        return
      }

      if (href.startsWith('/#')) {
        const sectionId = href.slice(2)
        if (location.pathname === ROUTES.HOME) {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
        } else {
          navigate(ROUTES.HOME)
          window.setTimeout(() => {
            document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
          }, 80)
        }
        return
      }

      navigate(href)
    },
    [location.pathname, navigate, onNavigate],
  )
}
