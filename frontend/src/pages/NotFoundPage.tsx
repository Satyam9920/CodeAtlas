import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { PageContainer } from '@/components/layout';
import { Button, EmptyState } from '@/components/ui';

export function NotFoundPage() {
  return (
    <PageContainer title="Route Not Found" description="The requested CodeAtlas view does not exist.">
      <EmptyState
        icon={<Compass className="h-5 w-5 text-[#F2B45C]" />}
        title="404 — Unknown Route"
        description="Use the sidebar navigation or return to the CodeAtlas overview."
        action={
          <Link to="/">
            <Button variant="primary">Return to Overview</Button>
          </Link>
        }
      />
    </PageContainer>
  );
}
