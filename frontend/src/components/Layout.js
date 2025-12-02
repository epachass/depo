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
        className={`fixed left-0 top-0 h-full w-72 bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900 shadow-2xl transform transition-transform duration-300 z-50 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Logo Area */}
        <div className="p-6 border-b border-gray-700">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg flex items-center justify-center shadow-lg">
              <span className="text-white font-bold text-xl">EPA</span>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">E.P.A Lojistik</h1>
              <p className="text-xs text-gray-400 mt-0.5">İlaç Taşıma & Yönetim</p>
            </div>
          </div>
        </div>
        
        {/* Navigation */}
        <nav className="p-4 space-y-6 overflow-y-auto h-[calc(100vh-180px)]">
          {menuGroups.map((group, groupIndex) => (
            group.items.length > 0 && (
              <div key={groupIndex}>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 px-3">
                  {group.title}
                </h3>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.path);
                    return (
                      <button
                        key={item.path}
                        onClick={() => {
                          navigate(item.path);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 group ${
                          active
                            ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-500/50'
                            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                        }`}
                        data-testid={item.testId}
                      >
                        <Icon className={`w-5 h-5 ${active ? 'text-white' : 'text-gray-400 group-hover:text-orange-400'}`} />
                        <span className="font-medium text-sm">{item.label}</span>
                        {active && (
                          <div className="ml-auto w-2 h-2 bg-white rounded-full"></div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          ))}
        </nav>

        {/* Export Button */}
        <div className="absolute bottom-16 left-0 right-0 p-4 border-t border-gray-700">
          <button
            data-testid="export-excel-button"
            onClick={handleExportExcel}
            className="w-full flex items-center space-x-3 px-4 py-2.5 text-green-400 hover:bg-green-900/20 hover:text-green-300 rounded-lg transition-all duration-200 group"
          >
            <Download className="w-5 h-5" />
            <span className="font-medium text-sm">Excel Raporu İndir</span>
          </button>
        </div>

        {/* User Profile & Logout */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-700 bg-gray-900">
          <div className="flex items-center space-x-3 px-3 py-2 mb-2">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
              <span className="text-white font-bold text-sm">EA</span>
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-white">Eren ATEŞ</p>
              <p className="text-xs text-gray-400">Admin</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center space-x-3 px-4 py-2.5 text-red-400 hover:bg-red-900/20 hover:text-red-300 rounded-lg transition-all duration-200 group"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium text-sm">Çıkış Yap</span>
          </button>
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
