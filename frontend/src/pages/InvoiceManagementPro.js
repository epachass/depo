import { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { 
  Plus, FileText, Download, Eye, Trash2, Filter, Calendar,
  TrendingUp, AlertCircle, CheckCircle, Clock
} from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL;

const InvoiceManagementPro = () => {
  const [invoices, setInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [filterType, setFilterType] = useState('all');
  
  const [formData, setFormData] = useState({
    document_type: 'Fatura',
    customer_id: '',
    invoice_date: new Date().toISOString().split('T')[0],
    due_date: new Date(Date.now() + 30*24*60*60*1000).toISOString().split('T')[0],
    payment_method: 'Havale/EFT',
    withholding_rate: 0,
    notes: '',
    items: []
  });

  const [currentItem, setCurrentItem] = useState({
    product_id: '',
    product_name: '',
    quantity: 1,
    unit: 'Adet',
    unit_price: 0,
    discount_rate: 0,
    vat_rate: 18,
    withholding_rate: 0
  });

  const documentTypes = [
    { value: 'Fatura', label: '📄 Fatura', color: 'blue' },
    { value: 'İrsaliye', label: '📦 İrsaliye', color: 'green' },
    { value: 'Makbuz', label: '🧾 Makbuz', color: 'purple' },
    { value: 'Bilgi Fişi', label: '📋 Bilgi Fişi', color: 'orange' },
    { value: 'Taşıma Fişi', label: '🚛 Taşıma Fişi', color: 'red' }
  ];

  const paymentMethods = ['Nakit', 'Kredi Kartı', 'Havale/EFT', 'Çek'];
  const vatRates = [1, 8, 18, 20];

  useEffect(() => {
    fetchInvoices();
    fetchCustomers();
    fetchProducts();
  }, []);

  const fetchInvoices = async () => {
    try {
      const response = await axios.get(`${API}/api/invoices`);
      setInvoices(response.data);
    } catch (error) {
      console.error('Faturalar yüklenemedi:', error);
    }
  };

  const fetchCustomers = async () => {
    try {
      const response = await axios.get(`${API}/api/customers`);
      setCustomers(response.data);
    } catch (error) {
      console.error('Müşteriler yüklenemedi:', error);
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await axios.get(`${API}/api/products`);
      setProducts(response.data);
    } catch (error) {
      console.error('Ürünler yüklenemedi:', error);
    }
  };

  const calculateItemTotals = (item) => {
    const subtotal = item.quantity * item.unit_price;
    const discount_amount = subtotal * (item.discount_rate / 100);
    const subtotal_before_vat = subtotal - discount_amount;
    const vat_amount = subtotal_before_vat * (item.vat_rate / 100);
    const withholding_amount = subtotal_before_vat * (item.withholding_rate / 100);
    const total = subtotal_before_vat + vat_amount;

    return {
      ...item,
      discount_amount,
      subtotal_before_vat,
      vat_amount,
      withholding_amount,
      total
    };
  };

  const addItemToInvoice = () => {
    if (!currentItem.product_id || currentItem.quantity <= 0) {
      alert('Lütfen ürün ve miktar bilgilerini girin');
      return;
    }

    const calculatedItem = calculateItemTotals(currentItem);
    setFormData({
      ...formData,
      items: [...formData.items, calculatedItem]
    });

    // Reset current item
    setCurrentItem({
      product_id: '',
      product_name: '',
      quantity: 1,
      unit: 'Adet',
      unit_price: 0,
      discount_rate: 0,
      vat_rate: 18,
      withholding_rate: 0
    });
  };

  const removeItem = (index) => {
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData({ ...formData, items: newItems });
  };

  const calculateInvoiceTotals = () => {
    if (formData.items.length === 0) {
      return {
        subtotal_before_discount: 0,
        total_discount: 0,
        subtotal_before_vat: 0,
        total_vat: 0,
        total_withholding: 0,
        grand_total: 0,
        payable_total: 0
      };
    }

    const subtotal_before_discount = formData.items.reduce((sum, item) => 
      sum + (item.quantity * item.unit_price), 0);
    
    const total_discount = formData.items.reduce((sum, item) => 
      sum + item.discount_amount, 0);
    
    const subtotal_before_vat = formData.items.reduce((sum, item) => 
      sum + item.subtotal_before_vat, 0);
    
    const total_vat = formData.items.reduce((sum, item) => 
      sum + item.vat_amount, 0);
    
    const total_withholding = formData.items.reduce((sum, item) => 
      sum + item.withholding_amount, 0);
    
    const grand_total = subtotal_before_vat + total_vat;
    const payable_total = grand_total - total_withholding;

    return {
      subtotal_before_discount,
      total_discount,
      subtotal_before_vat,
      total_vat,
      total_withholding,
      grand_total,
      payable_total
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (formData.items.length === 0) {
      alert('En az bir ürün eklemelisiniz');
      return;
    }

    const totals = calculateInvoiceTotals();
    const customer = customers.find(c => c.id === formData.customer_id);

    const invoiceData = {
      ...formData,
      customer_name: customer?.name || '',
      ...totals
    };

    try {
      await axios.post(`${API}/api/invoices`, invoiceData);
      alert('Belge oluşturuldu!');
      setShowForm(false);
      resetForm();
      fetchInvoices();
    } catch (error) {
      alert(error.response?.data?.detail || 'Belge oluşturulamadı');
    }
  };

  const resetForm = () => {
    setFormData({
      document_type: 'Fatura',
      customer_id: '',
      invoice_date: new Date().toISOString().split('T')[0],
      due_date: new Date(Date.now() + 30*24*60*60*1000).toISOString().split('T')[0],
      payment_method: 'Havale/EFT',
      withholding_rate: 0,
      notes: '',
      items: []
    });
  };

  const handleProductSelect = (productId) => {
    const product = products.find(p => p.id === productId);
    if (product) {
      setCurrentItem({
        ...currentItem,
        product_id: product.id,
        product_name: product.name,
        unit_price: product.unit_price,
        unit: product.unit || 'Adet'
      });
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY'
    }).format(amount || 0);
  };

  const totals = calculateInvoiceTotals();

  const getStatusBadge = (status) => {
    const badges = {
      'Beklemede': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: Clock },
      'Ödendi': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle },
      'Gecikmiş': { bg: 'bg-red-100', text: 'text-red-800', icon: AlertCircle }
    };
    const badge = badges[status] || badges['Beklemede'];
    const Icon = badge.icon;
    return (
      <span className={`px-2 py-1 rounded text-xs font-semibold ${badge.bg} ${badge.text} inline-flex items-center`}>
        <Icon className="w-3 h-3 mr-1" />
        {status}
      </span>
    );
  };

  const filteredInvoices = filterType === 'all' 
    ? invoices 
    : invoices.filter(inv => inv.document_type === filterType);

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Profesyonel Fatura Sistemi</h1>
          <p className="text-gray-600 mt-1">E-Fatura, İrsaliye, Makbuz ve Taşıma Fişi Yönetimi</p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" />
          Yeni Belge
        </Button>
      </div>

      {/* Document Type Filters */}
      <div className="flex gap-3">
        <Button
          variant={filterType === 'all' ? 'default' : 'outline'}
          onClick={() => setFilterType('all')}
          size="sm"
        >
          Tümü ({invoices.length})
        </Button>
        {documentTypes.map(type => (
          <Button
            key={type.value}
            variant={filterType === type.value ? 'default' : 'outline'}
            onClick={() => setFilterType(type.value)}
            size="sm"
          >
            {type.label} ({invoices.filter(i => i.document_type === type.value).length})
          </Button>
        ))}
      </div>

      {/* Create Form */}
      {showForm && (
        <Card className="border-2 border-blue-500">
          <CardHeader className="bg-blue-50">
            <CardTitle>Yeni Belge Oluştur</CardTitle>
          </CardHeader>
          <CardContent className="mt-4">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Document Info */}
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Belge Türü *</Label>
                  <select
                    value={formData.document_type}
                    onChange={(e) => setFormData({...formData, document_type: e.target.value})}
                    className="w-full px-3 py-2 border rounded"
                    required
                  >
                    {documentTypes.map(type => (
                      <option key={type.value} value={type.value}>{type.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Müşteri *</Label>
                  <select
                    value={formData.customer_id}
                    onChange={(e) => setFormData({...formData, customer_id: e.target.value})}
                    className="w-full px-3 py-2 border rounded"
                    required
                  >
                    <option value="">Müşteri Seçin</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Ödeme Yöntemi</Label>
                  <select
                    value={formData.payment_method}
                    onChange={(e) => setFormData({...formData, payment_method: e.target.value})}
                    className="w-full px-3 py-2 border rounded"
                  >
                    {paymentMethods.map(method => (
                      <option key={method} value={method}>{method}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Düzenleme Tarihi *</Label>
                  <Input
                    type="date"
                    value={formData.invoice_date}
                    onChange={(e) => setFormData({...formData, invoice_date: e.target.value})}
                    required
                  />
                </div>
                <div>
                  <Label>Vade Tarihi *</Label>
                  <Input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({...formData, due_date: e.target.value})}
                    required
                  />
                </div>
                <div>
                  <Label>Tevkifat Oranı (%)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.withholding_rate}
                    onChange={(e) => setFormData({...formData, withholding_rate: parseFloat(e.target.value) || 0})}
                  />
                </div>
              </div>

              {/* Add Item Section */}
              <Card className="bg-gray-50">
                <CardHeader>
                  <CardTitle className="text-lg">Ürün/Hizmet Ekle</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-5 gap-3">
                    <div className="col-span-2">
                      <Label>Ürün/Hizmet *</Label>
                      <select
                        value={currentItem.product_id}
                        onChange={(e) => handleProductSelect(e.target.value)}
                        className="w-full px-3 py-2 border rounded text-sm"
                      >
                        <option value="">Ürün Seçin</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.name} - {formatCurrency(p.unit_price)}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Miktar *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={currentItem.quantity}
                        onChange={(e) => setCurrentItem({...currentItem, quantity: parseFloat(e.target.value) || 0})}
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <Label>Birim Fiyat *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={currentItem.unit_price}
                        onChange={(e) => setCurrentItem({...currentItem, unit_price: parseFloat(e.target.value) || 0})}
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <Label>İskonto (%)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={currentItem.discount_rate}
                        onChange={(e) => setCurrentItem({...currentItem, discount_rate: parseFloat(e.target.value) || 0})}
                        className="text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-3">
                    <div>
                      <Label>KDV (%)</Label>
                      <select
                        value={currentItem.vat_rate}
                        onChange={(e) => setCurrentItem({...currentItem, vat_rate: parseFloat(e.target.value)})}
                        className="w-full px-3 py-2 border rounded text-sm"
                      >
                        {vatRates.map(rate => (
                          <option key={rate} value={rate}>%{rate}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Birim</Label>
                      <Input
                        value={currentItem.unit}
                        onChange={(e) => setCurrentItem({...currentItem, unit: e.target.value})}
                        className="text-sm"
                      />
                    </div>
                    <div className="col-span-3 flex items-end">
                      <Button type="button" onClick={addItemToInvoice} className="w-full bg-green-600 hover:bg-green-700">
                        <Plus className="w-4 h-4 mr-2" />
                        Ekle
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Items List */}
              {formData.items.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Eklenen Ürünler ({formData.items.length})</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Ürün</TableHead>
                          <TableHead className="text-right">Miktar</TableHead>
                          <TableHead className="text-right">Birim Fiyat</TableHead>
                          <TableHead className="text-right">İskonto</TableHead>
                          <TableHead className="text-right">KDV</TableHead>
                          <TableHead className="text-right">Toplam</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {formData.items.map((item, index) => (
                          <TableRow key={index}>
                            <TableCell>{item.product_name}</TableCell>
                            <TableCell className="text-right">{item.quantity} {item.unit}</TableCell>
                            <TableCell className="text-right">{formatCurrency(item.unit_price)}</TableCell>
                            <TableCell className="text-right">
                              %{item.discount_rate}
                              <br/>
                              <span className="text-xs text-gray-500">{formatCurrency(item.discount_amount)}</span>
                            </TableCell>
                            <TableCell className="text-right">
                              %{item.vat_rate}
                              <br/>
                              <span className="text-xs text-gray-500">{formatCurrency(item.vat_amount)}</span>
                            </TableCell>
                            <TableCell className="text-right font-bold">{formatCurrency(item.total)}</TableCell>
                            <TableCell>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeItem(index)}
                              >
                                <Trash2 className="w-4 h-4 text-red-600" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>

                    {/* Totals Summary */}
                    <div className="mt-6 border-t pt-4">
                      <div className="max-w-md ml-auto space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>Ara Toplam:</span>
                          <span>{formatCurrency(totals.subtotal_before_discount)}</span>
                        </div>
                        <div className="flex justify-between text-sm text-red-600">
                          <span>Toplam İskonto:</span>
                          <span>-{formatCurrency(totals.total_discount)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span>KDV Matrahı:</span>
                          <span>{formatCurrency(totals.subtotal_before_vat)}</span>
                        </div>
                        <div className="flex justify-between text-sm text-green-600">
                          <span>Toplam KDV:</span>
                          <span>+{formatCurrency(totals.total_vat)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-lg border-t pt-2">
                          <span>GENEL TOPLAM:</span>
                          <span>{formatCurrency(totals.grand_total)}</span>
                        </div>
                        {totals.total_withholding > 0 && (
                          <>
                            <div className="flex justify-between text-sm text-orange-600">
                              <span>Tevkifat:</span>
                              <span>-{formatCurrency(totals.total_withholding)}</span>
                            </div>
                            <div className="flex justify-between font-bold text-lg text-blue-600 border-t pt-2">
                              <span>ÖDENECEK TUTAR:</span>
                              <span>{formatCurrency(totals.payable_total)}</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              <div>
                <Label>Notlar</Label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  className="w-full px-3 py-2 border rounded"
                  rows={3}
                  placeholder="Ek açıklamalar..."
                />
              </div>

              <div className="flex gap-3">
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  Belge Oluştur
                </Button>
                <Button type="button" onClick={() => { setShowForm(false); resetForm(); }} variant="outline">
                  İptal
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Invoices List */}
      <Card>
        <CardHeader className="bg-gray-50">
          <CardTitle className="flex items-center">
            <FileText className="w-6 h-6 mr-2 text-blue-600" />
            Belgeler ({filteredInvoices.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="mt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Belge No</TableHead>
                <TableHead>Tür</TableHead>
                <TableHead>Müşteri</TableHead>
                <TableHead>Tarih</TableHead>
                <TableHead>Vade</TableHead>
                <TableHead className="text-right">Tutar</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead className="text-right">İşlemler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInvoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                  <TableCell>
                    <span className="text-xs px-2 py-1 bg-blue-100 text-blue-800 rounded">
                      {invoice.document_type || 'Fatura'}
                    </span>
                  </TableCell>
                  <TableCell>{invoice.customer_name}</TableCell>
                  <TableCell>{invoice.invoice_date}</TableCell>
                  <TableCell>{invoice.due_date}</TableCell>
                  <TableCell className="text-right font-bold">
                    {formatCurrency(invoice.grand_total || invoice.total_amount)}
                  </TableCell>
                  <TableCell>{getStatusBadge(invoice.status)}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="ghost" size="sm" title="PDF İndir">
                      <Download className="w-4 h-4 text-orange-600" />
                    </Button>
                    <Button variant="ghost" size="sm" title="Görüntüle">
                      <Eye className="w-4 h-4 text-blue-600" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {filteredInvoices.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              Henüz belge eklenmemiş
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default InvoiceManagementPro;
