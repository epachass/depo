import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/App';
import Layout from '@/components/Layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, FileText, Trash2, Eye, DollarSign, Search, X, Download } from 'lucide-react';

const InvoiceManagement = ({ onLogout }) => {
  const [invoices, setInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [items, setItems] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [invoicesRes, customersRes, productsRes] = await Promise.all([
        axios.get(`${API}/api/invoices`),
        axios.get(`${API}/api/customers`),
        axios.get(`${API}/api/products`)
      ]);
      setInvoices(invoicesRes.data);
      setCustomers(customersRes.data);
      setProducts(productsRes.data);
    } catch (error) {
      toast.error('Veriler yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const handleAddItem = () => {
    const product = products.find(p => p.id === selectedProduct);
    if (!product || quantity <= 0) {
      toast.error('Lütfen ürün ve miktar seçin');
      return;
    }

    const subtotal = product.unit_price * quantity;
    const newItem = {
      product_id: product.id,
      product_name: product.name,
      quantity: quantity,
      unit_price: product.unit_price,
      subtotal: subtotal
    };

    setItems([...items, newItem]);
    setSelectedProduct('');
    setQuantity(1);
  };

  const handleRemoveItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const calculateTotals = () => {
    const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const vat = subtotal * 0.30;
    const total = subtotal + vat;
    return { subtotal, vat, total };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!selectedCustomer || items.length === 0) {
      toast.error('Lütfen müşteri seçin ve ürün ekleyin');
      return;
    }

    try {
      const invoiceData = {
        customer_id: selectedCustomer,
        invoice_date: invoiceDate,
        due_date: dueDate,
        items: items,
        status: 'Beklemede'
      };

      await axios.post(`${API}/api/invoices`, invoiceData);
      toast.success('Fatura oluşturuldu');
      setDialogOpen(false);
      resetForm();
      fetchData();
    } catch (error) {
      toast.error('Fatura oluşturulamadı');
    }
  };

  const resetForm = () => {
    setSelectedCustomer('');
    setInvoiceDate(new Date().toISOString().split('T')[0]);
    setDueDate('');
    setItems([]);
  };

  const handleStatusChange = async (invoiceId, newStatus) => {
    try {
      await axios.put(`${API}/api/invoices/${invoiceId}/status?status=${newStatus}&payment_date=${new Date().toISOString().split('T')[0]}`);
      toast.success('Durum güncellendi');
      fetchData();
    } catch (error) {
      toast.error('Durum güncellenemedi');
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
    }).format(amount);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Ödendi': return 'bg-green-100 text-green-700';
      case 'Beklemede': return 'bg-yellow-100 text-yellow-700';
      case 'İptal': return 'bg-red-100 text-red-700';
      case 'Gecikmiş': return 'bg-orange-100 text-orange-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totals = calculateTotals();

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Fatura Yönetimi</h1>
            <p className="text-gray-600 mt-1">Profesyonel faturalama sistemi</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700">
                <Plus className="w-4 h-4 mr-2" />
                Yeni Fatura Oluştur
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Yeni Fatura Oluştur</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Müşteri ve Tarih Bilgileri */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Müşteri Seçin *</Label>
                    <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
                      <SelectTrigger>
                        <SelectValue placeholder="Müşteri seçin..." />
                      </SelectTrigger>
                      <SelectContent>
                        {customers.map((customer) => (
                          <SelectItem key={customer.id} value={customer.id}>
                            {customer.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Fatura Tarihi *</Label>
                    <Input
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div>
                  <Label>Vade Tarihi</Label>
                  <Input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>

                {/* Ürün Ekleme */}
                <div className="border-t pt-4">
                  <h3 className="font-semibold mb-4">Ürün Ekle</h3>
                  <div className="space-y-4">
                    <div>
                      <Label>Ürün Ara</Label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                          placeholder="İlaç adı veya kategori..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="col-span-2">
                        <Label>Ürün *</Label>
                        <Select value={selectedProduct} onValueChange={setSelectedProduct}>
                          <SelectTrigger>
                            <SelectValue placeholder="Ürün seçin..." />
                          </SelectTrigger>
                          <SelectContent className="max-h-64">
                            {filteredProducts.map((product) => (
                              <SelectItem key={product.id} value={product.id}>
                                {product.name} - {formatCurrency(product.unit_price)} ({product.category})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Miktar *</Label>
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            min="1"
                            value={quantity}
                            onChange={(e) => setQuantity(parseInt(e.target.value))}
                          />
                          <Button type="button" onClick={handleAddItem} className="bg-green-600 hover:bg-green-700">
                            <Plus className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Eklenen Ürünler */}
                {items.length > 0 && (
                  <div className="border rounded-lg p-4 bg-gray-50">
                    <h3 className="font-semibold mb-3">Eklenen Ürünler</h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Ürün</TableHead>
                          <TableHead>Miktar</TableHead>
                          <TableHead>Birim Fiyat</TableHead>
                          <TableHead>Toplam</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((item, index) => (
                          <TableRow key={index}>
                            <TableCell>{item.product_name}</TableCell>
                            <TableCell>{item.quantity}</TableCell>
                            <TableCell>{formatCurrency(item.unit_price)}</TableCell>
                            <TableCell className="font-semibold">{formatCurrency(item.subtotal)}</TableCell>
                            <TableCell>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveItem(index)}
                              >
                                <X className="w-4 h-4 text-red-500" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>

                    {/* Toplam Hesaplamalar */}
                    <div className="mt-4 space-y-2 text-right border-t pt-3">
                      <div className="flex justify-end gap-4">
                        <span className="text-gray-600">Ara Toplam:</span>
                        <span className="font-semibold w-32">{formatCurrency(totals.subtotal)}</span>
                      </div>
                      <div className="flex justify-end gap-4">
                        <span className="text-gray-600">KDV (%30):</span>
                        <span className="font-semibold w-32 text-orange-600">{formatCurrency(totals.vat)}</span>
                      </div>
                      <div className="flex justify-end gap-4 text-lg border-t pt-2">
                        <span className="font-bold">Genel Toplam:</span>
                        <span className="font-bold text-green-600 w-32">{formatCurrency(totals.total)}</span>
                      </div>
                    </div>
                  </div>
                )}

                <Button type="submit" className="w-full bg-orange-600 hover:bg-orange-700" disabled={items.length === 0}>
                  Faturayı Oluştur
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Toplam Fatura</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{invoices.length}</div>
            </CardContent>
          </Card>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Ödenen</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {invoices.filter(i => i.status === 'Ödendi').length}
              </div>
            </CardContent>
          </Card>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Bekleyen</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-yellow-600">
                {invoices.filter(i => i.status === 'Beklemede').length}
              </div>
            </CardContent>
          </Card>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Toplam Tutar</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {formatCurrency(invoices.reduce((sum, inv) => sum + inv.total_amount, 0))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Invoices Table */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Fatura Listesi</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="spinner"></div>
              </div>
            ) : invoices.length === 0 ? (
              <div className="text-center py-8 text-gray-500">Henüz fatura yok</div>
            ) : (
              <div className="table-responsive">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fatura No</TableHead>
                      <TableHead>Müşteri</TableHead>
                      <TableHead>Tarih</TableHead>
                      <TableHead>Tutar</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="text-right">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map((invoice) => (
                      <TableRow key={invoice.id}>
                        <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                        <TableCell>{invoice.customer_name}</TableCell>
                        <TableCell>{invoice.invoice_date}</TableCell>
                        <TableCell className="font-semibold">{formatCurrency(invoice.total_amount)}</TableCell>
                        <TableCell>
                          <Badge className={getStatusColor(invoice.status)}>
                            {invoice.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          {invoice.status === 'Beklemede' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleStatusChange(invoice.id, 'Ödendi')}
                              title="Ödendi Olarak İşaretle"
                            >
                              <DollarSign className="w-4 h-4 text-green-600" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => window.open(`${API}/invoices/${invoice.id}/print`, '_blank')}
                            title="Fatura Detayı"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => window.open(`${API}/invoices/${invoice.id}/pdf`, '_blank')}
                            title="PDF İndir"
                            className="text-orange-600 hover:text-orange-700"
                          >
                            <Download className="w-4 h-4" />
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

export default InvoiceManagement;
