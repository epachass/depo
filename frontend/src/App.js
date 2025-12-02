import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import '@/App.css';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';

import LoginPage from '@/pages/LoginPage';
import Dashboard from '@/pages/Dashboard';
import InvoiceManagement from '@/pages/InvoiceManagementPro';
import IncomeManagement from '@/pages/IncomeManagement';
import ExpenseManagement from '@/pages/ExpenseManagement';
import BankAccountsManagement from '@/pages/BankAccountsManagement';
import BankDebtsManagement from '@/pages/BankDebtsManagement';
import BankReceivablesManagement from '@/pages/BankReceivablesManagement';
import LawsuitManagement from '@/pages/LawsuitManagement';
import PaymentPlanView from '@/pages/PaymentPlanView';
import UserManagement from '@/pages/UserManagement';
import Accounting from '@/pages/Accounting';
import ChartOfAccounts from '@/pages/ChartOfAccounts';
import JournalEntries from '@/pages/JournalEntries';
import AccountingReports from '@/pages/AccountingReports';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

// Axios interceptor for auth token
axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('epa_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('epa_token');
    if (token) {
      setIsAuthenticated(true);
    }
    setLoading(false);
  }, []);

  const handleLogin = (token) => {
    localStorage.setItem('epa_token', token);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('epa_token');
    setIsAuthenticated(false);
    toast.success('Çıkış yapıldı');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-orange-50 to-gray-100">
        <div className="text-2xl font-semibold text-orange-600">Yükleniyor...</div>
      </div>
    );
  }

  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              isAuthenticated ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <LoginPage onLogin={handleLogin} />
              )
            }
          />
          <Route
            path="/dashboard"
            element={
              isAuthenticated ? (
                <Dashboard onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/invoices"
            element={
              isAuthenticated ? (
                <InvoiceManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/incomes"
            element={
              isAuthenticated ? (
                <IncomeManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/expenses"
            element={
              isAuthenticated ? (
                <ExpenseManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/bank-accounts"
            element={
              isAuthenticated ? (
                <BankAccountsManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/bank-debts"
            element={
              isAuthenticated ? (
                <BankDebtsManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/bank-receivables"
            element={
              isAuthenticated ? (
                <BankReceivablesManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/lawsuits"
            element={
              isAuthenticated ? (
                <LawsuitManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route path="/payment-plan" element={<PaymentPlanView />} />
          <Route
            path="/users"
            element={
              isAuthenticated ? (
                <UserManagement onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/accounting"
            element={
              isAuthenticated ? (
                <Accounting onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/accounting/chart-of-accounts"
            element={
              isAuthenticated ? (
                <ChartOfAccounts onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/accounting/journal-entries"
            element={
              isAuthenticated ? (
                <JournalEntries onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/accounting/trial-balance"
            element={
              isAuthenticated ? (
                <AccountingReports onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/accounting/balance-sheet"
            element={
              isAuthenticated ? (
                <AccountingReports onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/accounting/income-statement"
            element={
              isAuthenticated ? (
                <AccountingReports onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors />
    </div>
  );
}

export default App;