import {useCallback, useEffect, useState} from 'react';
import {MasterAdminPanel} from './components/MasterAdminPanel';
import {OwnerDashboard} from './components/OwnerDashboard';
import {PlatformLanding} from './components/PlatformLanding';
import {RestaurantStorefront} from './components/RestaurantStorefront';

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigatePath = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  }, []);

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return <MasterAdminPanel onNavigatePath={navigatePath} />;
  }

  if (pathname === '/owner' || pathname.startsWith('/owner/')) {
    return <OwnerDashboard onNavigatePath={navigatePath} />;
  }

  if (pathname.startsWith('/r/')) {
    const slug = pathname.slice(3).split('/')[0] || '';
    if (slug) {
      return <RestaurantStorefront key={slug} slug={slug} onNavigatePath={navigatePath} />;
    }
  }

  return <PlatformLanding onNavigatePath={navigatePath} />;
}
