import { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Calculator, BarChart3, TrendingUp } from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL;

const AccountingReports = () => {
  const [activeReport, setActiveReport] = useState('trial-balance');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState({
    start_date: '',
    end_date: new Date().toISOString().split('T')[0]
  });

  const reports = [
    { id: 'trial-balance', name: 'Mizan', icon: Calculator, color: 'purple' },
    { id: 'balance-sheet', name: 'Bilanço', icon: BarChart3, color: 'orange' },
    { id: 'income-statement', name: 'Gelir Tablosu', icon: TrendingUp, color: 'red' }
  ];

  useEffect(() => {
    fetchReport();
  }, [activeReport]);

  const fetchReport = async () => {
    setLoading(true);
    try {
      let url = `${API}/reports/${activeReport}`;
      const params = new URLSearchParams();
      
      if (dateRange.start_date) params.append('start_date', dateRange.start_date);
      if (dateRange.end_date) params.append('end_date', dateRange.end_date);
      
      if (params.toString()) url += `?${params.toString()}`;
      
      const response = await axios.get(url);
      setData(response.data);
    } catch (error) {
      console.error('Rapor yüklenemedi:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY'
    }).format(amount);
  };

  const renderTrialBalance = () => {
    if (!data || !Array.isArray(data)) return null;

    const totalDebit = data.reduce((sum, item) => sum + item.total_debit, 0);
    const totalCredit = data.reduce((sum, item) => sum + item.total_credit, 0);

    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Hesap Kodu</TableHead>
            <TableHead>Hesap Adı</TableHead>
            <TableHead className="text-right">Borç</TableHead>
            <TableHead className="text-right">Alacak</TableHead>
            <TableHead className="text-right">Bakiye</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((item) => (
            <TableRow key={item.account_code}>
              <TableCell className="font-mono">{item.account_code}</TableCell>
              <TableCell>{item.account_name}</TableCell>
              <TableCell className="text-right">{formatCurrency(item.total_debit)}</TableCell>
              <TableCell className="text-right">{formatCurrency(item.total_credit)}</TableCell>
              <TableCell className={`text-right font-bold ${item.balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(Math.abs(item.balance))}
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="bg-gray-100 font-bold">
            <TableCell colSpan={2}>TOPLAM</TableCell>
            <TableCell className="text-right">{formatCurrency(totalDebit)}</TableCell>
            <TableCell className="text-right">{formatCurrency(totalCredit)}</TableCell>
            <TableCell className="text-right">
              {Math.abs(totalDebit - totalCredit) < 0.01 ? '✓ Dengeli' : '✗ Dengesiz'}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
  };

  const renderBalanceSheet = () => {
    if (!data) return null;

    return (
      <div className="grid grid-cols-2 gap-6">
        {/* Assets */}
        <div>
          <h3 className="text-lg font-bold text-blue-900 mb-4 border-b-2 pb-2">AKTİF (Varlıklar)</h3>
          <Table>
            <TableBody>
              {data.assets?.map((item) => (
                <TableRow key={item.account_code}>
                  <TableCell className="font-mono text-sm">{item.account_code}</TableCell>
                  <TableCell className="text-sm">{item.account_name}</TableCell>
                  <TableCell className="text-right font-semibold">{formatCurrency(item.balance)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-blue-100 font-bold">
                <TableCell colSpan={2}>TOPLAM AKTİF</TableCell>
                <TableCell className="text-right">{formatCurrency(data.total_assets)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        {/* Liabilities & Equity */}
        <div>
          <h3 className="text-lg font-bold text-red-900 mb-4 border-b-2 pb-2">PASİF (Kaynaklar)</h3>
          
          <h4 className="text-sm font-bold text-gray-700 mt-4 mb-2">Yükümlülükler</h4>
          <Table>
            <TableBody>
              {data.liabilities?.map((item) => (
                <TableRow key={item.account_code}>
                  <TableCell className="font-mono text-sm">{item.account_code}</TableCell>
                  <TableCell className="text-sm">{item.account_name}</TableCell>
                  <TableCell className="text-right font-semibold">{formatCurrency(Math.abs(item.balance))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <h4 className="text-sm font-bold text-gray-700 mt-4 mb-2">Özkaynak</h4>
          <Table>
            <TableBody>
              {data.equity?.map((item) => (
                <TableRow key={item.account_code}>
                  <TableCell className="font-mono text-sm">{item.account_code}</TableCell>
                  <TableCell className="text-sm">{item.account_name}</TableCell>
                  <TableCell className="text-right font-semibold">{formatCurrency(Math.abs(item.balance))}</TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-red-100 font-bold">
                <TableCell colSpan={2}>TOPLAM PASİF</TableCell>
                <TableCell className="text-right">{formatCurrency(data.total_liabilities + data.total_equity)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>
    );
  };

  const renderIncomeStatement = () => {
    if (!data) return null;

    return (
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-bold text-green-900 mb-4 border-b-2 pb-2">GELİRLER</h3>
          <Table>
            <TableBody>
              {data.revenues?.map((item) => (
                <TableRow key={item.account_code}>
                  <TableCell className="font-mono text-sm">{item.account_code}</TableCell>
                  <TableCell className="text-sm">{item.account_name}</TableCell>
                  <TableCell className="text-right font-semibold text-green-600">
                    {formatCurrency(Math.abs(item.balance))}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-green-100 font-bold">
                <TableCell colSpan={2}>TOPLAM GELİR</TableCell>
                <TableCell className="text-right">{formatCurrency(data.total_revenues)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <div>
          <h3 className="text-lg font-bold text-orange-900 mb-4 border-b-2 pb-2">GİDERLER</h3>
          <Table>
            <TableBody>
              {data.expenses?.map((item) => (
                <TableRow key={item.account_code}>
                  <TableCell className="font-mono text-sm">{item.account_code}</TableCell>
                  <TableCell className="text-sm">{item.account_name}</TableCell>
                  <TableCell className="text-right font-semibold text-orange-600">
                    {formatCurrency(item.balance)}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-orange-100 font-bold">
                <TableCell colSpan={2}>TOPLAM GİDER</TableCell>
                <TableCell className="text-right">{formatCurrency(data.total_expenses)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <Card className={`border-4 ${data.net_income >= 0 ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          <CardContent className="pt-6">
            <div className="text-center">
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                {data.net_income >= 0 ? 'DÖNEM NET KARI' : 'DÖNEM NET ZARARI'}
              </h3>
              <p className={`text-4xl font-bold ${data.net_income >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(Math.abs(data.net_income))}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Muhasebe Raporları</h1>
        <p className="text-gray-600 mt-1">Mizan, Bilanço ve Gelir Tablosu</p>
      </div>

      {/* Report Tabs */}
      <div className="flex gap-4">
        {reports.map((report) => {
          const Icon = report.icon;
          return (
            <Button
              key={report.id}
              onClick={() => setActiveReport(report.id)}
              variant={activeReport === report.id ? "default" : "outline"}
              className={activeReport === report.id ? `bg-${report.color}-600 hover:bg-${report.color}-700` : ''}
            >
              <Icon className="w-4 h-4 mr-2" />
              {report.name}
            </Button>
          );
        })}
      </div>

      {/* Date Filter */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-3 gap-4 items-end">
            <div>
              <Label>Başlangıç Tarihi</Label>
              <Input
                type="date"
                value={dateRange.start_date}
                onChange={(e) => setDateRange({...dateRange, start_date: e.target.value})}
              />
            </div>
            <div>
              <Label>Bitiş Tarihi</Label>
              <Input
                type="date"
                value={dateRange.end_date}
                onChange={(e) => setDateRange({...dateRange, end_date: e.target.value})}
              />
            </div>
            <Button onClick={fetchReport} className="bg-blue-600 hover:bg-blue-700">
              Raporu Getir
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Report Content */}
      <Card>
        <CardHeader className="bg-gray-50">
          <CardTitle>
            {reports.find(r => r.id === activeReport)?.name}
          </CardTitle>
        </CardHeader>
        <CardContent className="mt-4">
          {loading ? (
            <div className="text-center py-8 text-gray-500">Yükleniyor...</div>
          ) : (
            <>
              {activeReport === 'trial-balance' && renderTrialBalance()}
              {activeReport === 'balance-sheet' && renderBalanceSheet()}
              {activeReport === 'income-statement' && renderIncomeStatement()}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AccountingReports;
