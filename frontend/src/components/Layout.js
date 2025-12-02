import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { 
  LayoutDashboard, 
  TrendingUp, 
  TrendingDown, 
  Building2, 
  CreditCard, 
  HandCoins, 
  FileText, 
  LogOut,
  Menu,
  X,
  Pill,
  Download,
  Users,
  Calculator
} from 'lucide-react';
import axios from 'axios';
import { API } from '@/App';
import { toast } from 'sonner';

const Layout = ({ children, onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userRole, setUserRole] = useState('admin'); // Default to admin

  // Decode JWT to get user role
  useState(() => {
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setUserRole(payload.role || 'admin');
      }
    } catch (error) {
      console.error('Token decode error:', error);
    }
  });

  const allMenuItems = [
    { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard', testId: 'menu-dashboard', roles: ['admin', 'muhasebe', 'on_muhasebe', 'genel_sekreter', 'avukat', 'saha'] },
    { path: '/accounting', icon: Calculator, label: 'Muhasebe', testId: 'menu-accounting', roles: ['admin', 'muhasebe', 'genel_sekreter'] },
    { path: '/invoices', icon: FileText, label: 'Faturalar', testId: 'menu-invoices', roles: ['admin', 'muhasebe', 'on_muhasebe', 'genel_sekreter', 'avukat', 'saha'] },
    { path: '/incomes', icon: TrendingUp, label: 'Gelirler', testId: 'menu-incomes', roles: ['admin', 'muhasebe', 'on_muhasebe', 'genel_sekreter'] },
    { path: '/expenses', icon: TrendingDown, label: 'Giderler', testId: 'menu-expenses', roles: ['admin', 'muhasebe', 'on_muhasebe', 'genel_sekreter'] },
    { path: '/bank-accounts', icon: Building2, label: 'Banka Hesapları', testId: 'menu-bank-accounts', roles: ['admin', 'muhasebe', 'on_muhasebe', 'genel_sekreter'] },
    { path: '/bank-debts', icon: CreditCard, label: 'Banka Borçları', testId: 'menu-bank-debts', roles: ['admin', 'muhasebe', 'genel_sekreter'] },
    { path: '/bank-receivables', icon: HandCoins, label: 'Banka Alacakları', testId: 'menu-bank-receivables', roles: ['admin', 'muhasebe', 'genel_sekreter'] },
    { path: '/lawsuits', icon: FileText, label: 'Davalar', testId: 'menu-lawsuits', roles: ['admin', 'muhasebe', 'genel_sekreter', 'avukat'] },
    { path: '/users', icon: Users, label: 'Kullanıcılar', testId: 'menu-users', roles: ['admin'] },
  ];

  // Filter menu items based on user role
  const menuItems = allMenuItems.filter(item => item.roles.includes(userRole));

  const isActive = (path) => location.pathname === path;

  // Group menu items by category
  const menuGroups = [
    {
      title: 'Ana Modüller',
      items: menuItems.filter(item => ['dashboard', 'accounting'].some(key => item.testId.includes(key)))
    },
    {
      title: 'Finans Yönetimi',
      items: menuItems.filter(item => ['invoices', 'incomes', 'expenses'].some(key => item.testId.includes(key)))
    },
    {
      title: 'Banka İşlemleri',
      items: menuItems.filter(item => ['bank', 'receivables', 'debts'].some(key => item.testId.includes(key)))
    },
    {
      title: 'Hukuki & Yönetim',
      items: menuItems.filter(item => ['lawsuits', 'users'].some(key => item.testId.includes(key)))
    }
  ];

  const handleExportExcel = async () => {
    try {
      const response = await axios.get(`${API}/export/excel`, {
        responseType: 'blob',
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'epa_lojistik_rapor.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      
      toast.success('Excel raporu indirildi');
    } catch (error) {
      toast.error('Rapor indirilemedi');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-gray-50">
      {/* Mobile Menu Button */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <Button
          data-testid="mobile-menu-toggle"
          variant="outline"
          size="sm"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="bg-white shadow-lg"
        >
          {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </Button>
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full w-64 bg-white shadow-2xl border-r border-gray-200 z-40 transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Logo */}
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl flex items-center justify-center shadow-lg">
              <Pill className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold gradient-text">E.P.A Lojistik</h1>
              <p className="text-xs text-gray-500">Yönetim Sistemi</p>
            </div>
          </div>
        </div>

        {/* Menu */}
        <nav className="p-4 space-y-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                data-testid={item.testId}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-all ${
                  isActive(item.path)
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md'
                    : 'text-gray-700 hover:bg-orange-50 hover:text-orange-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Export Button */}
        <div className="p-4 border-t border-gray-200 absolute bottom-20 left-0 right-0">
          <Button
            data-testid="export-excel-button"
            onClick={handleExportExcel}
            variant="outline"
            className="w-full justify-start text-left border-green-200 hover:bg-green-50 hover:text-green-600"
          >
            <Download className="w-4 h-4 mr-2" />
            Excel Raporu İndir
          </Button>
        </div>

        {/* Logout */}
        <div className="p-4 border-t border-gray-200 absolute bottom-0 left-0 right-0">
          <Button
            data-testid="logout-button"
            onClick={onLogout}
            variant="outline"
            className="w-full justify-start text-left border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Çıkış Yap
          </Button>
        </div>
      </aside>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="lg:ml-64 p-6 lg:p-8 min-h-screen">
        <div className="max-w-7xl mx-auto fade-in">
          {children}
        </div>
      </main>
    </div>
  );
};

export default Layout;
