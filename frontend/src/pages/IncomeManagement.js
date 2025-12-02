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
import { Plus, Pencil, Trash2, TrendingUp } from 'lucide-react';

const IncomeManagement = ({ onLogout }) => {
  const [incomes, setIncomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);
  const [formData, setFormData] = useState({
    description: '',
    amount: '',
    category: 'Ödeme',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  useEffect(() => {
    fetchIncomes();
  }, []);

  const fetchIncomes = async () => {
    try {
      const response = await axios.get(`${API}/api/incomes`);
      setIncomes(response.data);
    } catch (error) {
      toast.error('Gelirler yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingIncome) {
        await axios.put(`${API}/api/incomes/${editingIncome.id}`, formData);
        toast.success('Gelir güncellendi');
      } else {
        await axios.post(`${API}/api/incomes`, formData);
        toast.success('Gelir eklendi');
      }
      fetchIncomes();
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error('Bir hata oluştu');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Bu geliri silmek istediğinize emin misiniz?')) {
      try {
        await axios.delete(`${API}/api/incomes/${id}`);
        toast.success('Gelir silindi');
        fetchIncomes();
      } catch (error) {
        toast.error('Silme işlemi başarısız');
      }
    }
  };

  const handleEdit = (income) => {
    setEditingIncome(income);
    setFormData({
      description: income.description,
      amount: income.amount,
      category: income.category,
      date: income.date,
      notes: income.notes || '',
    });
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      description: '',
      amount: '',
      category: 'Ödeme',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
    setEditingIncome(null);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
    }).format(amount);
  };

  const totalIncome = incomes.reduce((sum, item) => sum + item.amount, 0);

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Gelir Yönetimi</h1>
            <p className="text-gray-600 mt-1">Tüm gelir kayıtlarını yönetin</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button data-testid="add-income-button" className="bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700">
                <Plus className="w-4 h-4 mr-2" />
                Yeni Gelir Ekle
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingIncome ? 'Gelir Düzenle' : 'Yeni Gelir Ekle'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label>Açıklama</Label>
                  <Input
                    data-testid="income-description-input"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Tutar (TRY)</Label>
                  <Input
                    data-testid="income-amount-input"
                    type="number"
                    step="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <Label>Kategori</Label>
                  <Select value={formData.category} onValueChange={(value) => setFormData({ ...formData, category: value })}>
                    <SelectTrigger data-testid="income-category-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Ödeme">Ödeme</SelectItem>
                      <SelectItem value="Fatura">Fatura</SelectItem>
                      <SelectItem value="Diğer">Diğer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Tarih</Label>
                  <Input
                    data-testid="income-date-input"
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Notlar</Label>
                  <Textarea
                    data-testid="income-notes-input"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={3}
                  />
                </div>
                <Button type="submit" data-testid="income-submit-button" className="w-full bg-green-600 hover:bg-green-700">
                  {editingIncome ? 'Güncelle' : 'Ekle'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Card */}
        <Card className="bg-gradient-to-br from-green-50 to-white border-green-200 card-hover">
          <CardHeader>
            <CardTitle className="flex items-center text-green-700">
              <TrendingUp className="w-5 h-5 mr-2" />
              Toplam Gelir
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600" data-testid="total-income-amount">{formatCurrency(totalIncome)}</div>
            <p className="text-sm text-gray-600 mt-1">{incomes.length} adet kayıt</p>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Gelir Listesi</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="spinner"></div>
              </div>
            ) : incomes.length === 0 ? (
              <div className="text-center py-8 text-gray-500">Henüz gelir kaydı yok</div>
            ) : (
              <div className="table-responsive">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Açıklama</TableHead>
                      <TableHead>Kategori</TableHead>
                      <TableHead>Tutar</TableHead>
                      <TableHead>Tarih</TableHead>
                      <TableHead className="text-right">...İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {incomes.map((income) => (
                      <TableRow key={income.id} data-testid={`income-row-${income.id}`}>
                        <TableCell className="font-medium">{income.description}</TableCell>
                        <TableCell>
                          <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs">
                            {income.category}
                          </span>
                        </TableCell>
                        <TableCell className="font-semibold text-green-600">{formatCurrency(income.amount)}</TableCell>
                        <TableCell>{income.date}</TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button
                            data-testid={`edit-income-${income.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(income)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            data-testid={`delete-income-${income.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(income.id)}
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

export default IncomeManagement;