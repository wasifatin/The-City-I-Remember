import { AccessibleCityListView } from '@/components/views/AccessibleCityListView';
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WifiOff } from 'lucide-react';
import { CityProvider, useCity } from '@/context/CityContext';
import { CityErrorPage, ErrorBoundary } from '@/components/common/ErrorBoundary';
import { AuthModal } from '@/components/auth/AuthModal';
import { EntranceSequence } from '@/components/experience/EntranceSequence';
import { FloatingCityHud } from '@/components/experience/FloatingCityHud';
import { FuturisticControls } from '@/components/experience/FuturisticControls';
import { EnvironmentControls } from '@/components/experience/EnvironmentControls';
import { LocationInfoPanel } from '@/components/experience/LocationInfoPanel';
import { AriaGuide } from '@/components/experience/AriaGuide';
import { WalkModeHud } from '@/components/experience/WalkModeHud';
import { DiscoverPanel } from '@/components/explore/DiscoverPanel';
import { StoryPanel } from '@/components/story/StoryPanel';

const CityCanvas = lazy(() =>
  import('@/components/city/CityCanvas').then((m) => ({ default: m.CityCanvas }))
);
const BuildMemoryWizard = lazy(() =>
  import('@/components/create/BuildMemoryWizard').then((m) => ({
    default: m.BuildMemoryWizard,
  }))
);
const MemoryArchivePage = lazy(() =>
  import('@/components/views/MemoryArchivePage').then((m) => ({
    default: m.MemoryArchivePage,
  }))
);
const MyMemoriesPage = lazy(() =>
  import('@/components/views/MyMemoriesPage').then((m) => ({
    default: m.MyMemoriesPage,
  }))
);
const AdminModerationPage = lazy(() =>
  import('@/components/views/AdminModerationPage').then((m) => ({
    default: m.AdminModerationPage,
  }))
);
const AnnualRecapModal = lazy(() =>
  import('@/components/views/AnnualRecapModal').then((m) => ({
    default: m.AnnualRecapModal,
  }))
);
const TreeListViewModal = lazy(() =>
  import('@/components/views/TreeListViewModal').then((m) => ({
    default: m.TreeListViewModal,
  }))
);
const LegalAndTrustPages = lazy(() =>
  import('@/components/views/LegalAndTrustPages').then((m) => ({
    default: m.LegalAndTrustPages,
  }))
);
const PlotsAndBridgesModal = lazy(() =>
  import('@/components/experience/PlotsAndBridgesModal').then((m) => ({
    default: m.PlotsAndBridgesModal,
  }))
);
const WorldCustomizerPanel = lazy(() =>
  import('@/components/experience/WorldCustomizerPanel').then((m) => ({
    default: m.WorldCustomizerPanel,
  }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
    },
  },
});

const CityWorkspace: React.FC = () => {
  const {
    route,
    navigate,
    user,
    isAuthLoading,
    enteredCity,
    enterCity,
    listViewOpen,
    setListViewOpen,
    webglFallbackReason,
    createWizardOpen,
    discoverOpen,
    treeListModalOpen,
    plotsModalOpen,
  } = useCity();

  const showScene = enteredCity && route === '/' && !listViewOpen && !webglFallbackReason;
  const [sceneMounted, setSceneMounted] = useState(showScene);
  useEffect(() => {
    if (!showScene || sceneMounted) return;
    // Let the entrance fade finish. Cancel startup if the visitor switches views.
    const timer = window.setTimeout(() => setSceneMounted(true), 450);
    return () => window.clearTimeout(timer);
  }, [showScene, sceneMounted]);

  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const isLegalRoute =
    route === '/about' ||
    route === '/privacy' ||
    route === '/terms' ||
    route === '/guidelines' ||
    route === '/contact' ||
    route === '/support' ||
    route === '/credits';

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-midnight text-cream">
      {/* First-focus accessibility skip links */}
      <nav aria-label="Skip navigation" className="skip-links">
        <a href="#main-content" className="skip-link-btn">
          Skip to main content
        </a>
        <button
          type="button"
          className="skip-link-btn"
          onClick={() => {
            if (!enteredCity) enterCity();
            navigate('/');
            setListViewOpen(true);
          }}
        >
          Open accessible List View
        </button>
      </nav>

      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold/45 bg-midnight/95 px-4 py-1.5 font-ui-label text-xs text-gold shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5" />
          <span>You are offline — reading cached lights safely</span>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="relative h-full w-full outline-none">
        {showScene && !sceneMounted && (
          <img src="/entrance-preview.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        {!webglFallbackReason && sceneMounted && (
          <ErrorBoundary scope="city-canvas" onFallbackHome={() => navigate('/')}>
            <Suspense
              fallback={
                <div className="fixed inset-0 flex items-center justify-center bg-midnight">
                  <p className="font-serif-editorial text-xl italic text-cream/80">
                    Preparing night air and harbor reflections…
                  </p>
                </div>
              }
            >
              <CityCanvas />
            </Suspense>
          </ErrorBoundary>
        )}

        <EntranceSequence />
        <FloatingCityHud />
        <FuturisticControls />
        <EnvironmentControls />
        <LocationInfoPanel />
        <AriaGuide />
        <WalkModeHud />
        {discoverOpen && <DiscoverPanel />}

        <ErrorBoundary scope="route-view" onFallbackHome={() => navigate('/')}>
          {route === '/' && listViewOpen && <AccessibleCityListView />}
          <Suspense fallback={null}>
            {createWizardOpen && <BuildMemoryWizard />}
            {route === '/archive' && <MemoryArchivePage />}
            {route === '/my-memories' && <MyMemoriesPage />}
            {/* Security & Performance: Admin moderation chunk NEVER downloads or mounts for non-admins */}
            {route === '/admin' && user?.isAdmin && <AdminModerationPage />}
            {route === '/recap' && <AnnualRecapModal />}
            {treeListModalOpen && <TreeListViewModal />}
            {plotsModalOpen && <PlotsAndBridgesModal />}
            {enteredCity && <WorldCustomizerPanel />}
            {isLegalRoute && <LegalAndTrustPages />}
          </Suspense>
        </ErrorBoundary>

        {(route === '/404' ||
          route === '/500' ||
          (route === '/admin' && !isAuthLoading && !user?.isAdmin)) && (
          <CityErrorPage code={route === '/500' ? '500' : '404'} onGoHome={() => navigate('/')} />
        )}

        <StoryPanel />
        <AuthModal />
      </main>
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary scope="root">
      <QueryClientProvider client={queryClient}>
        <CityProvider>
          <CityWorkspace />
        </CityProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
