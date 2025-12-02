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
import { Plus, Pencil, Trash2, HandCoins, Search, DollarSign, Clock, AlertTriangle, TrendingUp, FileText, History } from 'lucide-react';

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
      const response = await axios.get(`${API}/api/bank-receivables/stats/summary`);
      setSummary(response.data);
    } catch (error) {
      console.error('Summary fetch error:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingReceivable) {
        await axios.put(`${API}/api/bank-receivables/${editingReceivable.id}`, formData);
        toast.success('Alacak güncellendi');
      } else {
        await axios.post(`${API}/api/bank-receivables`, formData);
        toast.success('Alacak eklendi');
      }
      fetchReceivables();
      fetchSummary();
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error('Bir hata oluştu');
    }
  };

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/api/bank-receivables/${selectedReceivable.id}/payment`, paymentData);
      toast.success('Ödeme kaydedildi');
      setPaymentDialogOpen(false);
      fetchReceivables();
      fetchSummary();
      setPaymentData({
        payment_date: new Date().toISOString().split('T')[0],
        payment_amount: '',
        payment_method: 'Banka Transferi',
        notes: '',
      });
    } catch (error) {
      toast.error('Ödeme kaydedilemedi');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Bu alacak kaydını silmek istediğinize emin misiniz?')) {
      try {
        await axios.delete(`${API}/api/bank-receivables/${id}`);
        toast.success('Alacak silindi');
        fetchReceivables();
        fetchSummary();
      } catch (error) {
        toast.error('Silme işlemi başarısız');
      }
    }
  };

  const handleEdit = (receivable) => {
    setEditingReceivable(receivable);
    setFormData({
      debtor_name: receivable.debtor_name,
      account_number: receivable.account_number || '',
      invoice_number: receivable.invoice_number || '',
      amount: receivable.amount,
      remaining_amount: receivable.remaining_amount,
      paid_amount: receivable.paid_amount || 0,
      due_date: receivable.due_date,
      status: receivable.status,
      late_fee_rate: receivable.late_fee_rate || 0,
      notes: receivable.notes || '',
    });
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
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
    setEditingReceivable(null);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
    }).format(amount);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Tamamen Ödendi': return 'bg-green-100 text-green-700';
      case 'Kısmen Ödendi': return 'bg-blue-100 text-blue-700';
      case 'Gecikmeli': return 'bg-red-100 text-red-700';
      case 'İtirazlı': return 'bg-purple-100 text-purple-700';
      case 'Yeniden Yapılandırıldı': return 'bg-indigo-100 text-indigo-700';
      default: return 'bg-yellow-100 text-yellow-700';
    }
  };

  const getOverdueColor = (days) => {
    if (days === 0) return 'text-green-600';
    if (days <= 30) return 'text-yellow-600';
    if (days <= 60) return 'text-orange-600';
    return 'text-red-600';
  };

  const totalReceivable = receivables.reduce((sum, item) => sum + item.remaining_amount, 0);

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Alacak Yönetimi</h1>
            <p className="text-gray-600 mt-1">Detaylı alacak takibi ve tahsilat yönetimi</p>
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
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingReceivable ? 'Alacak Düzenle' : 'Yeni Alacak Ekle'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Borçlu Adı *</Label>
                    <Input
                      data-testid="receivable-debtor-name-input"
                      value={formData.debtor_name}
                      onChange={(e) => setFormData({ ...formData, debtor_name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Hesap Numarası</Label>
                    <Input
                      data-testid="receivable-account-number-input"
                      value={formData.account_number}
                      onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <Label>Fatura Numarası</Label>
                  <Input
                    data-testid="receivable-invoice-number-input"
                    value={formData.invoice_number}
                    onChange={(e) => setFormData({ ...formData, invoice_number: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Toplam Tutar (TRY) *</Label>
                    <Input
                      data-testid="receivable-amount-input"
                      type="number"
                      step="0.01"
                      value={formData.amount}
                      onChange={(e) => {
                        const amount = parseFloat(e.target.value) || 0;
                        setFormData({ 
                          ...formData, 
                          amount: amount,
                          remaining_amount: amount - (formData.paid_amount || 0)
                        });
                      }}
                      required
                    />
                  </div>
                  <div>
                    <Label>Ödenen Tutar (TRY)</Label>
                    <Input
                      data-testid="receivable-paid-amount-input"
                      type="number"
                      step="0.01"
                      value={formData.paid_amount}
                      onChange={(e) => {
                        const paid = parseFloat(e.target.value) || 0;
                        setFormData({ 
                          ...formData, 
                          paid_amount: paid,
                          remaining_amount: (formData.amount || 0) - paid
                        });
                      }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Vade Tarihi *</Label>
                    <Input
                      data-testid="receivable-due-date-input"
                      type="date"
                      value={formData.due_date}
                      onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Gecikme Faiz Oranı (Günlük %)</Label>
                    <Input
                      data-testid="receivable-late-fee-rate-input"
                      type="number"
                      step="0.01"
                      value={formData.late_fee_rate}
                      onChange={(e) => setFormData({ ...formData, late_fee_rate: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>
                <div>
                  <Label>Durum</Label>
                  <Select value={formData.status} onValueChange={(value) => setFormData({ ...formData, status: value })}>
                    <SelectTrigger data-testid="receivable-status-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Ödenmedi">Ödenmedi</SelectItem>
                      <SelectItem value="Kısmen Ödendi">Kısmen Ödendi</SelectItem>
                      <SelectItem value="Tamamen Ödendi">Tamamen Ödendi</SelectItem>
                      <SelectItem value="Gecikmeli">Gecikmeli</SelectItem>
                      <SelectItem value="İtirazlı">İtirazlı</SelectItem>
                      <SelectItem value="Yeniden Yapılandırıldı">Yeniden Yapılandırıldı</SelectItem>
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

        {/* KPI Cards */}
        {summary && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="card-hover border-teal-100" data-testid="stat-total-receivable">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Toplam Alacak</CardTitle>
                <DollarSign className="w-5 h-5 text-teal-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-teal-600">{formatCurrency(summary.total_remaining)}</div>
                <p className="text-xs text-gray-600 mt-1">{summary.total_receivables} kayıt</p>
              </CardContent>
            </Card>

            <Card className="card-hover border-orange-100">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Vadesi Geçen</CardTitle>
                <AlertTriangle className="w-5 h-5 text-orange-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-orange-600">{formatCurrency(summary.overdue_summary.total_overdue)}</div>
                <p className="text-xs text-gray-600 mt-1">Acil takip gerekli</p>
              </CardContent>
            </Card>

            <Card className="card-hover border-green-100">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Tahsilat Oranı</CardTitle>
                <TrendingUp className="w-5 h-5 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{summary.collection_rate.toFixed(1)}%</div>
                <p className="text-xs text-gray-600 mt-1">Toplam tahsilat</p>
              </CardContent>
            </Card>

            <Card className="card-hover border-blue-100">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Tahsil Edilen</CardTitle>
                <HandCoins className="w-5 h-5 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-600">{formatCurrency(summary.total_paid)}</div>
                <p className="text-xs text-gray-600 mt-1">Toplam ödeme</p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Vade Durumu Özeti */}
        {summary && (
          <Card className="card-hover">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Clock className="w-5 h-5 mr-2" />
                Vadeye Göre Dağılım
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-5 gap-4">
                <div className="text-center">
                  <div className="text-sm text-gray-600 mb-1">Vadesi Gelmemiş</div>
                  <div className="text-lg font-bold text-green-600">{formatCurrency(summary.overdue_summary.not_due)}</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-gray-600 mb-1">0-30 Gün</div>
                  <div className="text-lg font-bold text-yellow-600">{formatCurrency(summary.overdue_summary.overdue_0_30)}</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-gray-600 mb-1">31-60 Gün</div>
                  <div className="text-lg font-bold text-orange-600">{formatCurrency(summary.overdue_summary.overdue_31_60)}</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-gray-600 mb-1">61-90 Gün</div>
                  <div className="text-lg font-bold text-red-500">{formatCurrency(summary.overdue_summary.overdue_61_90)}</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-gray-600 mb-1">90+ Gün</div>
                  <div className="text-lg font-bold text-red-700">{formatCurrency(summary.overdue_summary.overdue_90_plus)}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Search and Filter */}
        <Card className="card-hover">
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  placeholder="Borçlu adı, fatura no, hesap no ile ara..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                  data-testid="search-input"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-64" data-testid="status-filter">
                  <SelectValue placeholder="Durum Filtrele" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Durumlar</SelectItem>
                  <SelectItem value="Ödenmedi">Ödenmedi</SelectItem>
                  <SelectItem value="Kısmen Ödendi">Kısmen Ödendi</SelectItem>
                  <SelectItem value="Tamamen Ödendi">Tamamen Ödendi</SelectItem>
                  <SelectItem value="Gecikmeli">Gecikmeli</SelectItem>
                  <SelectItem value="İtirazlı">İtirazlı</SelectItem>
                </SelectContent>
              </Select>
            </div>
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
                      <TableHead>Fatura No</TableHead>
                      <TableHead>Toplam</TableHead>
                      <TableHead>Kalan</TableHead>
                      <TableHead>Vade</TableHead>
                      <TableHead>Gecikme</TableHead>
                      <TableHead>Faiz</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="text-right">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {receivables.map((receivable) => (
                      <TableRow key={receivable.id} data-testid={`receivable-row-${receivable.id}`}>
                        <TableCell className="font-medium">
                          {receivable.debtor_name}
                          {receivable.account_number && (
                            <div className="text-xs text-gray-500">{receivable.account_number}</div>
                          )}
                        </TableCell>
                        <TableCell>{receivable.invoice_number || '-'}</TableCell>
                        <TableCell className="font-semibold">{formatCurrency(receivable.amount)}</TableCell>
                        <TableCell className="font-bold text-teal-600">{formatCurrency(receivable.remaining_amount)}</TableCell>
                        <TableCell>{receivable.due_date}</TableCell>
                        <TableCell className={getOverdueColor(receivable.overdue_days || 0)}>
                          {receivable.overdue_days > 0 ? `${receivable.overdue_days} gün` : 'Vadede'}
                        </TableCell>
                        <TableCell className="text-red-600">
                          {receivable.late_fee > 0 ? formatCurrency(receivable.late_fee) : '-'}
                        </TableCell>
                        <TableCell>
                          <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(receivable.status)}`}>
                            {receivable.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button
                            data-testid={`payment-receivable-${receivable.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedReceivable(receivable);
                              setPaymentData({
                                ...paymentData,
                                payment_amount: receivable.remaining_amount
                              });
                              setPaymentDialogOpen(true);
                            }}
                            title="Ödeme Kaydet"
                          >
                            <DollarSign className="w-4 h-4 text-green-600" />
                          </Button>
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

        {/* Payment Dialog */}
        <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Ödeme Kaydet</DialogTitle>
            </DialogHeader>
            {selectedReceivable && (
              <div className="space-y-4">
                <div className="bg-gray-50 p-4 rounded-lg">
                  <div className="text-sm text-gray-600">Borçlu</div>
                  <div className="font-semibold">{selectedReceivable.debtor_name}</div>
                  <div className="text-sm text-gray-600 mt-2">Kalan Tutar</div>
                  <div className="text-2xl font-bold text-teal-600">{formatCurrency(selectedReceivable.remaining_amount)}</div>
                </div>
                <form onSubmit={handlePaymentSubmit} className="space-y-4">
                  <div>
                    <Label>Ödeme Tutarı (TRY) *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={paymentData.payment_amount}
                      onChange={(e) => setPaymentData({ ...paymentData, payment_amount: parseFloat(e.target.value) })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Ödeme Tarihi *</Label>
                    <Input
                      type="date"
                      value={paymentData.payment_date}
                      onChange={(e) => setPaymentData({ ...paymentData, payment_date: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Ödeme Yöntemi</Label>
                    <Select value={paymentData.payment_method} onValueChange={(value) => setPaymentData({ ...paymentData, payment_method: value })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Nakit">Nakit</SelectItem>
                        <SelectItem value="Banka Transferi">Banka Transferi</SelectItem>
                        <SelectItem value="Kredi Kartı">Kredi Kartı</SelectItem>
                        <SelectItem value="Çek">Çek</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Notlar</Label>
                    <Textarea
                      value={paymentData.notes}
                      onChange={(e) => setPaymentData({ ...paymentData, notes: e.target.value })}
                      rows={2}
                    />
                  </div>
                  <Button type="submit" className="w-full bg-green-600 hover:bg-green-700">
                    Ödemeyi Kaydet
                  </Button>
                </form>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
};

export default BankReceivablesManagement;
