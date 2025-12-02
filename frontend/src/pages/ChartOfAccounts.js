import { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Plus, Search, BookOpen } from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL;

const ChartOfAccounts = () => {
  const [accounts, setAccounts] = useState([]);
  const [filteredAccounts, setFilteredAccounts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    account_code: '',
    account_name: '',
    account_type: 'Varlıklar',
    parent_code: '',
    level: 1
  });

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    filterAccounts();
  }, [accounts, searchTerm, filterType]);

  const fetchAccounts = async () => {
    try {
      const response = await axios.get(`${API}/api/api/accounts`);
      setAccounts(response.data);
    } catch (error) {
      console.error('Hesaplar yüklenemedi:', error);
    }
  };

  const filterAccounts = () => {
    let filtered = accounts;

    if (filterType !== 'all') {
      filtered = filtered.filter(acc => acc.account_type === filterType);
    }

    if (searchTerm) {
      filtered = filtered.filter(acc =>
        acc.account_code.includes(searchTerm) ||
        acc.account_name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    setFilteredAccounts(filtered);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/api/api/accounts`, formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      alert('Hesap eklendi!');
      setShowForm(false);
      setFormData({
        account_code: '',
        account_name: '',
        account_type: 'Varlıklar',
        parent_code: '',
        level: 1
      });
      fetchAccounts();
    } catch (error) {
      alert(error.response?.data?.detail || 'Hesap eklenemedi');
    }
  };

  const typeColors = {
    'Varlıklar': 'bg-blue-100 text-blue-800',
    'Yükümlülükler': 'bg-red-100 text-red-800',
    'Özkaynak': 'bg-purple-100 text-purple-800',
    'Gelirler': 'bg-green-100 text-green-800',
    'Giderler': 'bg-orange-100 text-orange-800'
  };

  const typeCounts = {
    'Varlıklar': accounts.filter(a => a.account_type === 'Varlıklar').length,
    'Yükümlülükler': accounts.filter(a => a.account_type === 'Yükümlülükler').length,
    'Özkaynak': accounts.filter(a => a.account_type === 'Özkaynak').length,
    'Gelirler': accounts.filter(a => a.account_type === 'Gelirler').length,
    'Giderler': accounts.filter(a => a.account_type === 'Giderler').length
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Hesap Planı</h1>
          <p className="text-gray-600 mt-1">Tek Düzen Hesap Planı</p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" />
          Yeni Hesap
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {Object.keys(typeColors).map((type) => (
          <Card 
            key={type}
            className={`cursor-pointer transition-all ${filterType === type ? 'ring-2 ring-blue-500' : ''}`}
            onClick={() => setFilterType(filterType === type ? 'all' : type)}
          >
            <CardContent className="pt-6">
              <div className="text-center">
                <div className={`inline-block px-3 py-1 rounded text-xs font-semibold ${typeColors[type]}`}>
                  {type}
                </div>
                <p className="text-2xl font-bold mt-2">{typeCounts[type]}</p>
                <p className="text-xs text-gray-500 mt-1">hesap</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                <Input
                  type="text"
                  placeholder="Hesap kodu veya adı ile ara..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            {filterType !== 'all' && (
              <Button onClick={() => setFilterType('all')} variant="outline">
                Tüm Hesaplar
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Add Form */}
      {showForm && (
        <Card className="border-2 border-blue-500">
          <CardHeader className="bg-blue-50">
            <CardTitle className="text-blue-900">Yeni Hesap Ekle</CardTitle>
          </CardHeader>
          <CardContent className="mt-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="account_code">Hesap Kodu *</Label>
                  <Input
                    id="account_code"
                    value={formData.account_code}
                    onChange={(e) => setFormData({...formData, account_code: e.target.value})}
                    required
                    placeholder="örn: 100"
                  />
                </div>
                <div>
                  <Label htmlFor="account_name">Hesap Adı *</Label>
                  <Input
                    id="account_name"
                    value={formData.account_name}
                    onChange={(e) => setFormData({...formData, account_name: e.target.value})}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="account_type">Hesap Türü *</Label>
                  <select
                    id="account_type"
                    value={formData.account_type}
                    onChange={(e) => setFormData({...formData, account_type: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    required
                  >
                    <option value="Varlıklar">Varlıklar</option>
                    <option value="Yükümlülükler">Yükümlülükler</option>
                    <option value="Özkaynak">Özkaynak</option>
                    <option value="Gelirler">Gelirler</option>
                    <option value="Giderler">Giderler</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="level">Seviye *</Label>
                  <Input
                    id="level"
                    type="number"
                    value={formData.level}
                    onChange={(e) => setFormData({...formData, level: parseInt(e.target.value)})}
                    required
                    min="1"
                    max="3"
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  Ekle
                </Button>
                <Button type="button" onClick={() => setShowForm(false)} variant="outline">
                  İptal
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Accounts Table */}
      <Card>
        <CardHeader className="bg-gray-50">
          <CardTitle className="flex items-center">
            <BookOpen className="w-6 h-6 mr-2 text-blue-600" />
            Hesaplar ({filteredAccounts.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="mt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hesap Kodu</TableHead>
                <TableHead>Hesap Adı</TableHead>
                <TableHead>Hesap Türü</TableHead>
                <TableHead>Seviye</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAccounts.map((account) => (
                <TableRow key={account.id}>
                  <TableCell className="font-mono font-bold">{account.account_code}</TableCell>
                  <TableCell className="font-medium">{account.account_name}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${typeColors[account.account_type]}`}>
                      {account.account_type}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-gray-600">Seviye {account.level}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {filteredAccounts.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              Hesap bulunamadı
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ChartOfAccounts;
