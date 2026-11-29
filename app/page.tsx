import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AfterHoursGame } from '@/components/AfterHoursGame';

export default function HomePage() {
  return (
    <ErrorBoundary>
      <AfterHoursGame />
    </ErrorBoundary>
  );
}
