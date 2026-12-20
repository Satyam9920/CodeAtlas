import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import { WorkspaceProvider } from '@/context/WorkspaceContext';
import { AppRoutes } from '@/routes/AppRoutes';

export function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>
        <WorkspaceProvider>
          <AppRoutes />
        </WorkspaceProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
