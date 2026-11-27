import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import AuthLayout from './layouts/AuthLayout';
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Transactions = lazy(() => import('./pages/TransactionsHub'));
const Reports = lazy(() => import('./pages/Reports'));
import ToolsLayout from './layouts/ToolsLayout';
const WhatIf = lazy(() => import('./pages/WhatIf'));
const Challenges = lazy(() => import('./pages/Challenges'));
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
const PurchaseCheck = lazy(() => import('./pages/PurchaseCheck'));
const Forecast = lazy(() => import('./pages/Forecast'));
const Heatmap = lazy(() => import('./pages/Heatmap'));
const Budgets = lazy(() => import('./pages/Budgets'));
const Goals = lazy(() => import('./pages/Goals'));
const Analytics = lazy(() => import('./pages/Analytics'));

export default function App() {
  return (
    <Suspense fallback={<div className="loading">Loading…</div>}>
    <Routes>
      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/tools" element={<ToolsLayout />}>
            <Route index element={<Navigate to="what-if" replace />} />
            <Route path="what-if" element={<WhatIf />} />
            <Route path="challenges" element={<Challenges />} />
            <Route path="subscriptions" element={<Subscriptions />} />
            <Route path="purchase" element={<PurchaseCheck />} />
            <Route path="forecast" element={<Forecast />} />
            <Route path="heatmap" element={<Heatmap />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
    </Suspense>
  );
}
