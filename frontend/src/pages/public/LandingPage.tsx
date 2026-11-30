import {
  CTASection,
  FeaturesSection,
  HeroSection,
  HowItWorksSection,
  TargetUsersSection,
  TechnologySection,
} from '../../components/landing'
import { PublicLayout } from '../../components/layout'

export function LandingPage() {
  return (
    <PublicLayout>
      <HeroSection />
      <FeaturesSection />
      <HowItWorksSection />
      <TechnologySection />
      <TargetUsersSection />
      <CTASection />
    </PublicLayout>
  )
}
