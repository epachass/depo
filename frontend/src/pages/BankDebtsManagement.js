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
import { Plus, Pencil, Trash2, CreditCard } from 'lucide-react';

const BankDebtsManagement = ({ onLogout }) => {
  const [debts, setDebts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);
  const [formData, setFormData] = useState({
    bank_name: '',
    debt_type: 'Kredi',
    amount: '',
    remaining_amount: '',
    interest_rate: '',
    due_date: '',
    notes: '',
  });

  useEffect(() => {
    fetchDebts();
  }, []);

  const fetchDebts = async () => {
    try {
      const response = await axios.get(`${API}/api/bank-debts`);
      setDebts(response.data);
    } catch (error) {
      toast.error('Borçlar yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingDebt) {
        await axios.put(`${API}/api/bank-debts/${editingDebt.id}`, formData);
        toast.success('Borç güncellendi');
      } else {
        await axios.post(`${API}/api/bank-debts`, formData);
        toast.success('Borç eklendi');
      }
      fetchDebts();
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error('Bir hata oluştu');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Bu borç kaydını silmek istediğinize emin misiniz?')) {
      try {
        await axios.delete(`${API}/api/bank-debts/${id}`);
        toast.success('Borç silindi');
        fetchDebts();
      } catch (error) {
        toast.error('Silme işlemi başarısız');
      }
    }
  };

  const handleEdit = (debt) => {
    setEditingDebt(debt);
    setFormData({
      bank_name: debt.bank_name,
      debt_type: debt.debt_type,
      amount: debt.amount,
      remaining_amount: debt.remaining_amount,
      interest_rate: debt.interest_rate,
      due_date: debt.due_date,
      notes: debt.notes || '',
    });
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      bank_name: '',
      debt_type: 'Kredi',
      amount: '',
      remaining_amount: '',
      interest_rate: '',
      due_date: '',
      notes: '',
    });
    setEditingDebt(null);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
    }).format(amount);
  };

  const totalDebt = debts.reduce((sum, item) => sum + item.remaining_amount, 0);

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Banka Borçları</h1>
            <p className="text-gray-600 mt-1">Tüm borç kayıtlarını yönetin</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button data-testid="add-debt-button" className="bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700">
                <Plus className="w-4 h-4 mr-2" />
                Yeni Borç Ekle
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingDebt ? 'Borç Düzenle' : 'Yeni Borç Ekle'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label>Banka Adı</Label>
                  <Input
                    data-testid="debt-bank-name-input"
                    value={formData.bank_name}
                    onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Borç Tipi</Label>
                  <Select value={formData.debt_type} onValueChange={(value) => setFormData({ ...formData, debt_type: value })}>
                    <SelectTrigger data-testid="debt-type-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Kredi">Kredi</SelectItem>
                      <SelectItem value="Kredi Kartı">Kredi Kartı</SelectItem>
                      <SelectItem value="Çek">Çek</SelectItem>
                      <SelectItem value="Diğer">Diğer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Toplam Tutar (TRY)</Label>
                  <Input
                    data-testid="debt-amount-input"
                    type="number"
                    step="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <Label>Kalan Tutar (TRY)</Label>
                  <Input
                    data-testid="debt-remaining-amount-input"
                    type="number"
                    step="0.01"
                    value={formData.remaining_amount}
                    onChange={(e) => setFormData({ ...formData, remaining_amount: parseFloat(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <Label>Faiz Oranı (%)</Label>
                  <Input
                    data-testid="debt-interest-rate-input"
                    type="number"
                    step="0.01"
                    value={formData.interest_rate}
                    onChange={(e) => setFormData({ ...formData, interest_rate: parseFloat(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <Label>Vade Tarihi</Label>
                  <Input
                    data-testid="debt-due-date-input"
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Notlar</Label>
                  <Textarea
                    data-testid="debt-notes-input"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={3}
                  />
                </div>
                <Button type="submit" data-testid="debt-submit-button" className="w-full bg-purple-600 hover:bg-purple-700">
                  {editingDebt ? 'Güncelle' : 'Ekle'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Card */}
        <Card className="bg-gradient-to-br from-purple-50 to-white border-purple-200 card-hover">
          <CardHeader>
            <CardTitle className="flex items-center text-purple-700">
              <CreditCard className="w-5 h-5 mr-2" />
              Toplam Borç
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-purple-600" data-testid="total-debt-amount">{formatCurrency(totalDebt)}</div>
            <p className="text-sm text-gray-600 mt-1">{debts.length} adet kayıt</p>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Borç Listesi</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="spinner"></div>
              </div>
            ) : debts.length === 0 ? (
              <div className="text-center py-8 text-gray-500">Henüz borç kaydı yok</div>
            ) : (
              <div className="table-responsive">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Banka</TableHead>
                      <TableHead>Tip</TableHead>
                      <TableHead>Kalan Tutar</TableHead>
                      <TableHead>Faiz</TableHead>
                      <TableHead>Vade</TableHead>
                      <TableHead className="text-right">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {debts.map((debt) => (
                      <TableRow key={debt.id} data-testid={`debt-row-${debt.id}`}>
                        <TableCell className="font-medium">{debt.bank_name}</TableCell>
                        <TableCell>
                          <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs">
                            {debt.debt_type}
                          </span>
                        </TableCell>
                        <TableCell className="font-semibold text-purple-600">{formatCurrency(debt.remaining_amount)}</TableCell>
                        <TableCell>{debt.interest_rate}%</TableCell>
                        <TableCell>{debt.due_date}</TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button
                            data-testid={`edit-debt-${debt.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(debt)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            data-testid={`delete-debt-${debt.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(debt.id)}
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

export default BankDebtsManagement;