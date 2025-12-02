import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/App';
import Layout from '@/components/Layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Building2 } from 'lucide-react';

const BankAccountsManagement = ({ onLogout }) => {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [formData, setFormData] = useState({
    bank_name: '',
    account_number: '',
    account_type: 'Vadesiz',
    balance: '',
    currency: 'TRY',
    notes: '',
  });

  useEffect(() => {
    fetchAccounts();
  }, []);

  const fetchAccounts = async () => {
    try {
      const response = await axios.get(`${API}/api/bank-accounts`);
      setAccounts(response.data);
    } catch (error) {
      toast.error('Hesaplar yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingAccount) {
        await axios.put(`${API}/api/bank-accounts/${editingAccount.id}`, formData);
        toast.success('Hesap güncellendi');
      } else {
        await axios.post(`${API}/api/bank-accounts`, formData);
        toast.success('Hesap eklendi');
      }
      fetchAccounts();
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error('Bir hata oluştu');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Bu hesabı silmek istediğinize emin misiniz?')) {
      try {
        await axios.delete(`${API}/api/bank-accounts/${id}`);
        toast.success('Hesap silindi');
        fetchAccounts();
      } catch (error) {
        toast.error('Silme işlemi başarısız');
      }
    }
  };

  const handleEdit = (account) => {
    setEditingAccount(account);
    setFormData({
      bank_name: account.bank_name,
      account_number: account.account_number,
      account_type: account.account_type,
      balance: account.balance,
      currency: account.currency,
      notes: account.notes || '',
    });
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      bank_name: '',
      account_number: '',
      account_type: 'Vadesiz',
      balance: '',
      currency: 'TRY',
      notes: '',
    });
    setEditingAccount(null);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
    }).format(amount);
  };

  const totalBalance = accounts.reduce((sum, item) => sum + item.balance, 0);

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Banka Hesapları</h1>
            <p className="text-gray-600 mt-1">Tüm banka hesaplarını yönetin</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button data-testid="add-bank-account-button" className="bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700">
                <Plus className="w-4 h-4 mr-2" />
                Yeni Hesap Ekle
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingAccount ? 'Hesap Düzenle' : 'Yeni Hesap Ekle'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label>Banka Adı</Label>
                  <Input
                    data-testid="account-bank-name-input"
                    value={formData.bank_name}
                    onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Hesap Numarası</Label>
                  <Input
                    data-testid="account-number-input"
                    value={formData.account_number}
                    onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Hesap Tipi</Label>
                  <Select value={formData.account_type} onValueChange={(value) => setFormData({ ...formData, account_type: value })}>
                    <SelectTrigger data-testid="account-type-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Vadesiz">Vadesiz</SelectItem>
                      <SelectItem value="Vadeli">Vadeli</SelectItem>
                      <SelectItem value="Kredi">Kredi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Bakiye</Label>
                  <Input
                    data-testid="account-balance-input"
                    type="number"
                    step="0.01"
                    value={formData.balance}
                    onChange={(e) => setFormData({ ...formData, balance: parseFloat(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <Label>Para Birimi</Label>
                  <Select value={formData.currency} onValueChange={(value) => setFormData({ ...formData, currency: value })}>
                    <SelectTrigger data-testid="account-currency-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRY">TRY</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="EUR">EUR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Notlar</Label>
                  <Textarea
                    data-testid="account-notes-input"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={3}
                  />
                </div>
                <Button type="submit" data-testid="account-submit-button" className="w-full bg-blue-600 hover:bg-blue-700">
                  {editingAccount ? 'Güncelle' : 'Ekle'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Card */}
        <Card className="bg-gradient-to-br from-blue-50 to-white border-blue-200 card-hover">
          <CardHeader>
            <CardTitle className="flex items-center text-blue-700">
              <Building2 className="w-5 h-5 mr-2" />
              Toplam Bakiye
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600" data-testid="total-balance-amount">{formatCurrency(totalBalance)}</div>
            <p className="text-sm text-gray-600 mt-1">{accounts.length} adet hesap</p>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Hesap Listesi</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="spinner"></div>
              </div>
            ) : accounts.length === 0 ? (
              <div className="text-center py-8 text-gray-500">Henüz hesap kaydı yok</div>
            ) : (
              <div className="table-responsive">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Banka Adı</TableHead>
                      <TableHead>Hesap No</TableHead>
                      <TableHead>Tip</TableHead>
                      <TableHead>Bakiye</TableHead>
                      <TableHead className="text-right">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounts.map((account) => (
                      <TableRow key={account.id} data-testid={`account-row-${account.id}`}>
                        <TableCell className="font-medium">{account.bank_name}</TableCell>
                        <TableCell>{account.account_number}</TableCell>
                        <TableCell>
                          <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs">
                            {account.account_type}
                          </span>
                        </TableCell>
                        <TableCell className="font-semibold text-blue-600">
                          {formatCurrency(account.balance)} {account.currency}
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button
                            data-testid={`edit-account-${account.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(account)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            data-testid={`delete-account-${account.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(account.id)}
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
};

export default BankAccountsManagement;