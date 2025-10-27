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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, HandCoins, Search, DollarSign, Clock, AlertTriangle, TrendingUp, FileText } from 'lucide-react';

const BankReceivablesManagement = ({ onLogout }) => {
  const [receivables, setReceivables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [editingReceivable, setEditingReceivable] = useState(null);
  const [selectedReceivable, setSelectedReceivable] = useState(null);
  const [summary, setSummary] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formData, setFormData] = useState({
    debtor_name: '',
    account_number: '',
    invoice_number: '',
    amount: '',
    remaining_amount: '',
    paid_amount: 0,
    due_date: '',
    status: 'Ödenmedi',
    late_fee_rate: 0,
    notes: '',
  });
  const [paymentData, setPaymentData] = useState({
    payment_date: new Date().toISOString().split('T')[0],
    payment_amount: '',
    payment_method: 'Banka Transferi',
    notes: '',
  });

  useEffect(() => {
    fetchReceivables();
    fetchSummary();
  }, [statusFilter, searchTerm]);

  const fetchReceivables = async () => {
    try {
      let url = `${API}/bank-receivables?`;
      if (statusFilter !== 'all') url += `status=${statusFilter}&`;
      if (searchTerm) url += `search=${searchTerm}`;
      
      const response = await axios.get(url);
      setReceivables(response.data);
    } catch (error) {
      toast.error('Alacaklar yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const response = await axios.get(`${API}/bank-receivables/stats/summary`);
      setSummary(response.data);
    } catch (error) {
      console.error('Summary fetch error:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingReceivable) {
        await axios.put(`${API}/bank-receivables/${editingReceivable.id}`, formData);
        toast.success('Alacak güncellendi');
      } else {
        await axios.post(`${API}/bank-receivables`, formData);
        toast.success('Alacak eklendi');
      }
      fetchReceivables();
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error('Bir hata oluştu');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Bu alacak kaydını silmek istediğinize emin misiniz?')) {
      try {
        await axios.delete(`${API}/bank-receivables/${id}`);
        toast.success('Alacak silindi');
        fetchReceivables();
      } catch (error) {
        toast.error('Silme işlemi başarısız');
      }
    }
  };

  const handleEdit = (receivable) => {
    setEditingReceivable(receivable);
    setFormData({
      debtor_name: receivable.debtor_name,
      amount: receivable.amount,
      remaining_amount: receivable.remaining_amount,
      due_date: receivable.due_date,
      status: receivable.status,
      notes: receivable.notes || '',
    });
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      debtor_name: '',
      amount: '',
      remaining_amount: '',
      due_date: '',
      status: 'Beklemede',
      notes: '',
    });
    setEditingReceivable(null);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
    }).format(amount);
  };

  const totalReceivable = receivables.reduce((sum, item) => sum + item.remaining_amount, 0);

  const getStatusColor = (status) => {
    switch (status) {
      case 'Tahsil Edildi': return 'bg-green-100 text-green-700';
      case 'Gecikmiş': return 'bg-red-100 text-red-700';
      default: return 'bg-yellow-100 text-yellow-700';
    }
  };

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Banka Alacakları</h1>
            <p className="text-gray-600 mt-1">Tüm alacak kayıtlarını yönetin</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button data-testid="add-receivable-button" className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700">
                <Plus className="w-4 h-4 mr-2" />
                Yeni Alacak Ekle
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingReceivable ? 'Alacak Düzenle' : 'Yeni Alacak Ekle'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label>Borçlu Adı</Label>
                  <Input
                    data-testid="receivable-debtor-name-input"
                    value={formData.debtor_name}
                    onChange={(e) => setFormData({ ...formData, debtor_name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Toplam Tutar (TRY)</Label>
                  <Input
                    data-testid="receivable-amount-input"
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
                    data-testid="receivable-remaining-amount-input"
                    type="number"
                    step="0.01"
                    value={formData.remaining_amount}
                    onChange={(e) => setFormData({ ...formData, remaining_amount: parseFloat(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <Label>Vade Tarihi</Label>
                  <Input
                    data-testid="receivable-due-date-input"
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Durum</Label>
                  <Select value={formData.status} onValueChange={(value) => setFormData({ ...formData, status: value })}>
                    <SelectTrigger data-testid="receivable-status-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Beklemede">Beklemede</SelectItem>
                      <SelectItem value="Tahsil Edildi">Tahsil Edildi</SelectItem>
                      <SelectItem value="Gecikmiş">Gecikmiş</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Notlar</Label>
                  <Textarea
                    data-testid="receivable-notes-input"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={3}
                  />
                </div>
                <Button type="submit" data-testid="receivable-submit-button" className="w-full bg-teal-600 hover:bg-teal-700">
                  {editingReceivable ? 'Güncelle' : 'Ekle'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Card */}
        <Card className="bg-gradient-to-br from-teal-50 to-white border-teal-200 card-hover">
          <CardHeader>
            <CardTitle className="flex items-center text-teal-700">
              <HandCoins className="w-5 h-5 mr-2" />
              Toplam Alacak
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-teal-600" data-testid="total-receivable-amount">{formatCurrency(totalReceivable)}</div>
            <p className="text-sm text-gray-600 mt-1">{receivables.length} adet kayıt</p>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Alacak Listesi</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="spinner"></div>
              </div>
            ) : receivables.length === 0 ? (
              <div className="text-center py-8 text-gray-500">Henüz alacak kaydı yok</div>
            ) : (
              <div className="table-responsive">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Borçlu</TableHead>
                      <TableHead>Kalan Tutar</TableHead>
                      <TableHead>Vade</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="text-right">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {receivables.map((receivable) => (
                      <TableRow key={receivable.id} data-testid={`receivable-row-${receivable.id}`}>
                        <TableCell className="font-medium">{receivable.debtor_name}</TableCell>
                        <TableCell className="font-semibold text-teal-600">{formatCurrency(receivable.remaining_amount)}</TableCell>
                        <TableCell>{receivable.due_date}</TableCell>
                        <TableCell>
                          <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(receivable.status)}`}>
                            {receivable.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button
                            data-testid={`edit-receivable-${receivable.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(receivable)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            data-testid={`delete-receivable-${receivable.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(receivable.id)}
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

export default BankReceivablesManagement;