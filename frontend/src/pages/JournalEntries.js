import { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Plus, FileText, Trash2 } from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL;

const JournalEntries = () => {
  const [entries, setEntries] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    entry_date: new Date().toISOString().split('T')[0],
    description: '',
    lines: [
      { account_code: '', debit: 0, credit: 0 },
      { account_code: '', debit: 0, credit: 0 }
    ]
  });

  useEffect(() => {
    fetchEntries();
    fetchAccounts();
  }, []);

  const fetchEntries = async () => {
    try {
      const response = await axios.get(`${API}/api/api/journal-entries?limit=50`);
      setEntries(response.data);
    } catch (error) {
      console.error('Kayıtlar yüklenemedi:', error);
    }
  };

  const fetchAccounts = async () => {
    try {
      const response = await axios.get(`${API}/api/api/accounts`);
      setAccounts(response.data);
    } catch (error) {
      console.error('Hesaplar yüklenemedi:', error);
    }
  };

  const addLine = () => {
    setFormData({
      ...formData,
      lines: [...formData.lines, { account_code: '', debit: 0, credit: 0 }]
    });
  };

  const removeLine = (index) => {
    const newLines = formData.lines.filter((_, i) => i !== index);
    setFormData({ ...formData, lines: newLines });
  };

  const updateLine = (index, field, value) => {
    const newLines = [...formData.lines];
    newLines[index][field] = field === 'account_code' ? value : parseFloat(value) || 0;
    setFormData({ ...formData, lines: newLines });
  };

  const getTotalDebit = () => {
    return formData.lines.reduce((sum, line) => sum + (line.debit || 0), 0);
  };

  const getTotalCredit = () => {
    return formData.lines.reduce((sum, line) => sum + (line.credit || 0), 0);
  };

  const isBalanced = () => {
    return Math.abs(getTotalDebit() - getTotalCredit()) < 0.01;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!isBalanced()) {
      alert('Borç ve Alacak toplamları eşit olmalı!');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/api/api/journal-entries`, formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      alert('Yevmiye kaydı oluşturuldu!');
      setShowForm(false);
      setFormData({
        entry_date: new Date().toISOString().split('T')[0],
        description: '',
        lines: [
          { account_code: '', debit: 0, credit: 0 },
          { account_code: '', debit: 0, credit: 0 }
        ]
      });
      fetchEntries();
    } catch (error) {
      alert(error.response?.data?.detail || 'Kayıt eklenemedi');
    }
  };

  const getAccountName = (code) => {
    const account = accounts.find(a => a.account_code === code);
    return account ? account.account_name : code;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Yevmiye Defteri</h1>
          <p className="text-gray-600 mt-1">Çift kayıt muhasebe işlemleri</p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-green-600 hover:bg-green-700">
          <Plus className="w-4 h-4 mr-2" />
          Yeni Kayıt
        </Button>
      </div>

      {showForm && (
        <Card className="border-2 border-green-500">
          <CardHeader className="bg-green-50">
            <CardTitle className="text-green-900">Yeni Yevmiye Kaydı</CardTitle>
          </CardHeader>
          <CardContent className="mt-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="entry_date">Tarih *</Label>
                  <Input
                    id="entry_date"
                    type="date"
                    value={formData.entry_date}
                    onChange={(e) => setFormData({...formData, entry_date: e.target.value})}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="description">Açıklama *</Label>
                  <Input
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({...formData, description: e.target.value})}
                    required
                    placeholder="İşlem açıklaması"
                  />
                </div>
              </div>

              <div className="border rounded p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <Label>Kayıt Satırları</Label>
                  <Button type="button" onClick={addLine} size="sm" variant="outline">
                    <Plus className="w-4 h-4 mr-1" />
                    Satır Ekle
                  </Button>
                </div>

                {formData.lines.map((line, index) => (
                  <div key={index} className="grid grid-cols-5 gap-2 items-center">
                    <select
                      value={line.account_code}
                      onChange={(e) => updateLine(index, 'account_code', e.target.value)}
                      className="col-span-2 px-3 py-2 border rounded text-sm"
                      required
                    >
                      <option value="">Hesap Seçin</option>
                      {accounts.map(acc => (
                        <option key={acc.id} value={acc.account_code}>
                          {acc.account_code} - {acc.account_name}
                        </option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      step="0.01"
                      value={line.debit}
                      onChange={(e) => updateLine(index, 'debit', e.target.value)}
                      placeholder="Borç"
                      className="text-sm"
                    />
                    <Input
                      type="number"
                      step="0.01"
                      value={line.credit}
                      onChange={(e) => updateLine(index, 'credit', e.target.value)}
                      placeholder="Alacak"
                      className="text-sm"
                    />
                    {formData.lines.length > 2 && (
                      <Button type="button" onClick={() => removeLine(index)} size="sm" variant="ghost">
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    )}
                  </div>
                ))}

                <div className="border-t pt-3 mt-3">
                  <div className="grid grid-cols-5 gap-2 font-bold text-sm">
                    <div className="col-span-2 text-right">TOPLAM:</div>
                    <div className={`text-center ${!isBalanced() ? 'text-red-600' : 'text-green-600'}`}>
                      ₺{getTotalDebit().toFixed(2)}
                    </div>
                    <div className={`text-center ${!isBalanced() ? 'text-red-600' : 'text-green-600'}`}>
                      ₺{getTotalCredit().toFixed(2)}
                    </div>
                    <div>
                      {isBalanced() ? (
                        <span className="text-green-600 text-xs">✓ Dengeli</span>
                      ) : (
                        <span className="text-red-600 text-xs">✗ Dengesiz</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <Button type="submit" className="bg-green-600 hover:bg-green-700" disabled={!isBalanced()}>
                  Kaydet
                </Button>
                <Button type="button" onClick={() => setShowForm(false)} variant="outline">
                  İptal
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="bg-gray-50">
          <CardTitle className="flex items-center">
            <FileText className="w-6 h-6 mr-2 text-green-600" />
            Yevmiye Kayıtları ({entries.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="mt-4">
          <div className="space-y-4">
            {entries.map((entry) => (
              <div key={entry.id} className="border rounded p-4">
                <div className="flex justify-between mb-2">
                  <div>
                    <span className="font-bold text-blue-600">{entry.entry_number}</span>
                    <span className="text-gray-500 ml-4">{entry.entry_date}</span>
                  </div>
                  <span className="text-sm text-gray-600">
                    ₺{entry.total_debit.toFixed(2)}
                  </span>
                </div>
                <p className="text-sm text-gray-700 mb-3">{entry.description}</p>
                <table className="w-full text-sm">
                  <tbody>
                    {entry.lines.map((line, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="py-1 font-mono">{line.account_code}</td>
                        <td className="py-1">{getAccountName(line.account_code)}</td>
                        <td className="py-1 text-right">{line.debit > 0 ? `₺${line.debit.toFixed(2)}` : '-'}</td>
                        <td className="py-1 text-right">{line.credit > 0 ? `₺${line.credit.toFixed(2)}` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          {entries.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              Henüz yevmiye kaydı eklenmemiş
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default JournalEntries;
