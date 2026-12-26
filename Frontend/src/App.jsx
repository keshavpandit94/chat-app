import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { JoinGroupPage } from './pages/JoinGroupPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';
import api from './services/api.js';
import { setAuth, setLoading, logoutAction } from './store/slices/authSlice.js';

let initialRefreshPromise = null;

export const App = () => {
  const dispatch = useDispatch();
  const { isAuthenticated, isLoading } = useSelector((state) => state.auth);

  useEffect(() => {
    let isMounted = true;

    // Check initial refresh token (HttpOnly cookie or sessionStorage cross-origin fallback)
    const restoreSession = async () => {
      try {
        if (!initialRefreshPromise) {
          const storedRt = sessionStorage.getItem('__RT__');
          initialRefreshPromise = api
            .post('/auth/refresh', storedRt ? { refreshToken: storedRt } : {})
            .finally(() => {
              initialRefreshPromise = null;
            });
        }
        const { data } = await initialRefreshPromise;
        if (data.accessToken && isMounted) {
          window.__ACCESS_TOKEN__ = data.accessToken;
          if (data.refreshToken) {
            sessionStorage.setItem('__RT__', data.refreshToken);
          }
          const meRes = await api.get('/auth/me');
          if (isMounted) {
            dispatch(setAuth({ user: meRes.data.user, accessToken: data.accessToken }));
          }
        }
      } catch (err) {
        sessionStorage.removeItem('__RT__');
        if (isMounted) {
          dispatch(setLoading(false));
        }
      }
    };

    restoreSession();

    const handleLogoutEvent = () => {
      sessionStorage.removeItem('__RT__');
      dispatch(logoutAction());
    };
    window.addEventListener('auth:logout', handleLogoutEvent);
    return () => {
      isMounted = false;
      window.removeEventListener('auth:logout', handleLogoutEvent);
    };
  }, [dispatch]);

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#0c1317] text-[#00a884]">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#00a884]" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(16px)',
            color: '#f1f5f9',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '14px',
          },
        }}
      />
      <Routes>
        <Route
          path="/login"
          element={!isAuthenticated ? <LoginPage /> : <Navigate to="/" replace />}
        />
        <Route
          path="/register"
          element={!isAuthenticated ? <RegisterPage /> : <Navigate to="/" replace />}
        />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/"
          element={isAuthenticated ? <DashboardPage /> : <Navigate to="/login" replace />}
        />
        <Route
          path="/join/:inviteCode"
          element={isAuthenticated ? <JoinGroupPage /> : <Navigate to="/login" replace />}
        />
        <Route
          path="/admin"
          element={isAuthenticated ? <AdminDashboardPage /> : <Navigate to="/login" replace />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};
