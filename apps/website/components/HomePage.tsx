import { HeroSection } from './home/HeroSection';
import { HowItWorks } from './home/HowItWorks';
import { ProductDemo } from './home/ProductDemo';
import { FeatureGrid } from './home/FeatureGrid';
import { CompatibleTools } from './home/CompatibleTools';
import { CallToAction } from './home/CallToAction';
import { Footer } from './home/Footer';

export function HomePage() {
  return (
    <div>
      <HeroSection />
      <HowItWorks />
      <ProductDemo />
      <FeatureGrid />
      <CompatibleTools />
      <CallToAction />
      <Footer />
    </div>
  );
}
