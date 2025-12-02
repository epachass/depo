import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/App';
import Layout from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, TrendingDown, Wallet, Scale, DollarSign, FileText, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { toast } from 'sonner';

const Dashboard = ({ onLogout }) => {
  const [statistics, setStatistics] = useState(null);
  const [incomes, setIncomes] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [statsRes, incomesRes, expensesRes] = await Promise.all([
        axios.get(`${API}/api/statistics`),
        axios.get(`${API}/api/incomes`),
        axios.get(`${API}/api/expenses`),
      ]);

      setStatistics(statsRes.data);
      setIncomes(incomesRes.data);
      setExpenses(expensesRes.data);
    } catch (error) {
      toast.error('Veriler yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
    }).format(amount);
  };

  // Prepare chart data
  const categoryData = [];
  const incomeCategories = {};
  const expenseCategories = {};

  incomes.forEach(item => {
    incomeCategories[item.category] = (incomeCategories[item.category] || 0) + item.amount;
  });

  expenses.forEach(item => {
    expenseCategories[item.category] = (expenseCategories[item.category] || 0) + item.amount;
  });

  const pieData = [
    { name: 'Gelir', value: statistics?.total_income || 0, color: '#22c55e' },
    { name: 'Gider', value: statistics?.total_expense || 0, color: '#ef4444' },
  ];

  const COLORS = ['#22c55e', '#ef4444'];

  if (loading) {
    return (
      <Layout onLogout={onLogout}>
        <div className="flex items-center justify-center h-96">
          <div className="spinner"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold gradient-text">Dashboard</h1>
          <p className="text-gray-600 mt-1">E.P.A Lojistik genel bakış</p>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Total Income */}
          <Card className="card-hover stat-card border-green-100 bg-gradient-to-br from-green-50 to-white" data-testid="stat-total-income">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Toplam Gelir</CardTitle>
              <TrendingUp className="w-5 h-5 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {formatCurrency(statistics?.total_income || 0)}
              </div>
              <div className="flex items-center text-xs text-gray-600 mt-2">
                <ArrowUpRight className="w-4 h-4 mr-1" />
                <span>Finans girişleri</span>
              </div>
            </CardContent>
          </Card>

          {/* Total Expense */}
          <Card className="card-hover stat-card border-red-100 bg-gradient-to-br from-red-50 to-white" data-testid="stat-total-expense">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Toplam Gider</CardTitle>
              <TrendingDown className="w-5 h-5 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">
                {formatCurrency(statistics?.total_expense || 0)}
              </div>
              <div className="flex items-center text-xs text-gray-600 mt-2">
                <ArrowDownRight className="w-4 h-4 mr-1" />
                <span>Finans çıkışları</span>
              </div>
            </CardContent>
          </Card>

          {/* Net Profit */}
          <Card className="card-hover stat-card border-orange-100 bg-gradient-to-br from-orange-50 to-white" data-testid="stat-net-profit">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Net Kar</CardTitle>
              <DollarSign className="w-5 h-5 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${statistics?.net_profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(statistics?.net_profit || 0)}
              </div>
              <div className="text-xs text-gray-600 mt-2">
                Gelir - Gider farkı
              </div>
            </CardContent>
          </Card>

          {/* Bank Balance */}
          <Card className="card-hover stat-card border-blue-100 bg-gradient-to-br from-blue-50 to-white" data-testid="stat-bank-balance">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Banka Bakiyesi</CardTitle>
              <Wallet className="w-5 h-5 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {formatCurrency(statistics?.total_bank_balance || 0)}
              </div>
              <div className="text-xs text-gray-600 mt-2">
                Tüm hesaplar toplamı
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Secondary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Total Debt */}
          <Card className="card-hover border-purple-100" data-testid="stat-total-debt">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Toplam Borç</CardTitle>
              <Scale className="w-5 h-5 text-purple-600" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-purple-600">
                {formatCurrency(statistics?.total_debt || 0)}
              </div>
            </CardContent>
          </Card>

          {/* Total Receivable */}
          <Card className="card-hover border-teal-100" data-testid="stat-total-receivable">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Toplam Alacak</CardTitle>
              <Scale className="w-5 h-5 text-teal-600" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-teal-600">
                {formatCurrency(statistics?.total_receivable || 0)}
              </div>
            </CardContent>
          </Card>

          {/* Active Lawsuits */}
          <Card className="card-hover border-amber-100" data-testid="stat-active-lawsuits">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Aktif Davalar</CardTitle>
              <FileText className="w-5 h-5 text-amber-600" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-amber-600">
                {statistics?.active_lawsuits || 0} / {statistics?.total_lawsuits || 0}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pie Chart */}
          <Card className="card-hover">
            <CardHeader>
              <CardTitle>Gelir-Gider Dağılımı</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={(entry) => `${entry.name}: ${formatCurrency(entry.value)}`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Summary Card */}
          <Card className="card-hover">
            <CardHeader>
              <CardTitle>Finansal Özet</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Toplam Gelir</span>
                <span className="font-semibold text-green-600">{formatCurrency(statistics?.total_income || 0)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Toplam Gider</span>
                <span className="font-semibold text-red-600">{formatCurrency(statistics?.total_expense || 0)}</span>
              </div>
              <div className="border-t pt-4 flex justify-between items-center">
                <span className="font-semibold text-gray-700">Net Kar/Zarar</span>
                <span className={`font-bold text-lg ${statistics?.net_profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {formatCurrency(statistics?.net_profit || 0)}
                </span>
              </div>
              <div className="border-t pt-4 flex justify-between items-center">
                <span className="text-gray-600">Banka Bakiyesi</span>
                <span className="font-semibold text-blue-600">{formatCurrency(statistics?.total_bank_balance || 0)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Toplam Borç</span>
                <span className="font-semibold text-purple-600">{formatCurrency(statistics?.total_debt || 0)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Toplam Alacak</span>
                <span className="font-semibold text-teal-600">{formatCurrency(statistics?.total_receivable || 0)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;