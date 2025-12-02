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
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, FileText, Upload, Download } from 'lucide-react';

const LawsuitManagement = ({ onLogout }) => {
  const [lawsuits, setLawsuits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLawsuit, setEditingLawsuit] = useState(null);
  const [formData, setFormData] = useState({
    case_number: '',
    court_name: '',
    case_type: 'Alacak',
    plaintiff: '',
    defendant: '',
    case_date: '',
    hearing_date: '',
    status: 'Devam Ediyor',
    description: '',
    notes: '',
  });
  const [uploadFiles, setUploadFiles] = useState([]);

  useEffect(() => {
    fetchLawsuits();
  }, []);

  const fetchLawsuits = async () => {
    try {
      const response = await axios.get(`${API}/api/lawsuits`);
      setLawsuits(response.data);
    } catch (error) {
      toast.error('Davalar yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      let lawsuitId;
      
      if (editingLawsuit) {
        await axios.put(`${API}/api/lawsuits/${editingLawsuit.id}`, formData);
        lawsuitId = editingLawsuit.id;
        toast.success('Dava güncellendi');
      } else {
        const response = await axios.post(`${API}/api/lawsuits`, formData);
        lawsuitId = response.data.id;
        toast.success('Dava eklendi');
      }

      // Upload files if any
      if (uploadFiles.length > 0) {
        for (const file of uploadFiles) {
          const fileFormData = new FormData();
          fileFormData.append('file', file);
          fileFormData.append('lawsuit_id', lawsuitId);
          await axios.post(`${API}/api/upload`, fileFormData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
        }
        toast.success('Dosyalar yüklendi');
      }

      fetchLawsuits();
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error('Bir hata oluştu');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Bu dava kaydını silmek istediğinize emin misiniz?')) {
      try {
        await axios.delete(`${API}/api/lawsuits/${id}`);
        toast.success('Dava silindi');
        fetchLawsuits();
      } catch (error) {
        toast.error('Silme işlemi başarısız');
      }
    }
  };

  const handleEdit = (lawsuit) => {
    setEditingLawsuit(lawsuit);
    setFormData({
      case_number: lawsuit.case_number,
      court_name: lawsuit.court_name,
      case_type: lawsuit.case_type,
      plaintiff: lawsuit.plaintiff,
      defendant: lawsuit.defendant,
      case_date: lawsuit.case_date,
      hearing_date: lawsuit.hearing_date || '',
      status: lawsuit.status,
      description: lawsuit.description,
      notes: lawsuit.notes || '',
    });
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      case_number: '',
      court_name: '',
      case_type: 'Alacak',
      plaintiff: '',
      defendant: '',
      case_date: '',
      hearing_date: '',
      status: 'Devam Ediyor',
      description: '',
      notes: '',
    });
    setEditingLawsuit(null);
    setUploadFiles([]);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Kazanıldı': return 'bg-green-100 text-green-700';
      case 'Kaybedildi': return 'bg-red-100 text-red-700';
      case 'Sulh': return 'bg-blue-100 text-blue-700';
      default: return 'bg-yellow-100 text-yellow-700';
    }
  };

  const handleFileChange = (e) => {
    setUploadFiles(Array.from(e.target.files));
  };

  return (
    <Layout onLogout={onLogout}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Dava Yönetimi</h1>
            <p className="text-gray-600 mt-1">Tüm dava kayıtlarını ve dosyalarını yönetin</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button data-testid="add-lawsuit-button" className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700">
                <Plus className="w-4 h-4 mr-2" />
                Yeni Dava Ekle
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingLawsuit ? 'Dava Düzenle' : 'Yeni Dava Ekle'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Dava Numarası</Label>
                    <Input
                      data-testid="lawsuit-case-number-input"
                      value={formData.case_number}
                      onChange={(e) => setFormData({ ...formData, case_number: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Mahkeme Adı</Label>
                    <Input
                      data-testid="lawsuit-court-name-input"
                      value={formData.court_name}
                      onChange={(e) => setFormData({ ...formData, court_name: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div>
                  <Label>Dava Tipi</Label>
                  <Select value={formData.case_type} onValueChange={(value) => setFormData({ ...formData, case_type: value })}>
                    <SelectTrigger data-testid="lawsuit-case-type-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Alacak">Alacak</SelectItem>
                      <SelectItem value="Verecek">Verecek</SelectItem>
                      <SelectItem value="İdari">İdari</SelectItem>
                      <SelectItem value="Diğer">Diğer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Davacı</Label>
                    <Input
                      data-testid="lawsuit-plaintiff-input"
                      value={formData.plaintiff}
                      onChange={(e) => setFormData({ ...formData, plaintiff: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Davalı</Label>
                    <Input
                      data-testid="lawsuit-defendant-input"
                      value={formData.defendant}
                      onChange={(e) => setFormData({ ...formData, defendant: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Dava Tarihi</Label>
                    <Input
                      data-testid="lawsuit-case-date-input"
                      type="date"
                      value={formData.case_date}
                      onChange={(e) => setFormData({ ...formData, case_date: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Durum</Label>
                    <Select value={formData.status} onValueChange={(value) => setFormData({ ...formData, status: value })}>
                      <SelectTrigger data-testid="lawsuit-status-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Devam Ediyor">Devam Ediyor</SelectItem>
                        <SelectItem value="Kazanıldı">Kazanıldı</SelectItem>
                        <SelectItem value="Kaybedildi">Kaybedildi</SelectItem>
                        <SelectItem value="Sulh">Sulh</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Durum Tarihi (Opsiyon)</Label>
                  <Input
                    data-testid="lawsuit-hearing-date-input"
                    type="date"
                    value={formData.hearing_date}
                    onChange={(e) => setFormData({ ...formData, hearing_date: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Açıklama</Label>
                  <Textarea
                    data-testid="lawsuit-description-input"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                    required
                  />
                </div>
                <div>
                  <Label>Notlar</Label>
                  <Textarea
                    data-testid="lawsuit-notes-input"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={2}
                  />
                </div>
                <div>
                  <Label>Dosya Yükle</Label>
                  <Input
                    data-testid="lawsuit-file-input"
                    type="file"
                    multiple
                    onChange={handleFileChange}
                    className="cursor-pointer"
                  />
                  {uploadFiles.length > 0 && (
                    <p className="text-sm text-gray-600 mt-1">{uploadFiles.length} dosya seçildi</p>
                  )}
                </div>
                <Button type="submit" data-testid="lawsuit-submit-button" className="w-full bg-amber-600 hover:bg-amber-700">
                  {editingLawsuit ? 'Güncelle' : 'Ekle'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Toplam Dava</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-amber-600">{lawsuits.length}</div>
            </CardContent>
          </Card>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Devam Eden</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-yellow-600">
                {lawsuits.filter(l => l.status === 'Devam Ediyor').length}
              </div>
            </CardContent>
          </Card>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Kazanılan</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {lawsuits.filter(l => l.status === 'Kazanıldı').length}
              </div>
            </CardContent>
          </Card>
          <Card className="card-hover">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Kaybedilen</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">
                {lawsuits.filter(l => l.status === 'Kaybedildi').length}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Table */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Dava Listesi</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="spinner"></div>
              </div>
            ) : lawsuits.length === 0 ? (
              <div className="text-center py-8 text-gray-500">Henüz dava kaydı yok</div>
            ) : (
              <div className="table-responsive">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Dava No</TableHead>
                      <TableHead>Mahkeme</TableHead>
                      <TableHead>Tip</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead>Dosya Sayısı</TableHead>
                      <TableHead className="text-right">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lawsuits.map((lawsuit) => (
                      <TableRow key={lawsuit.id} data-testid={`lawsuit-row-${lawsuit.id}`}>
                        <TableCell className="font-medium">{lawsuit.case_number}</TableCell>
                        <TableCell>{lawsuit.court_name}</TableCell>
                        <TableCell>
                          <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded-full text-xs">
                            {lawsuit.case_type}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(lawsuit.status)}`}>
                            {lawsuit.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{lawsuit.files?.length || 0} dosya</Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button
                            data-testid={`edit-lawsuit-${lawsuit.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(lawsuit)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          {lawsuit.case_number === '2025/ÖP-001' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => window.open(`/payment-plan?id=${lawsuit.id}`, '_blank')}
                              title="Ödeme Planını Görüntüle"
                            >
                              <FileText className="w-4 h-4 text-blue-600" />
                            </Button>
                          )}
                          <Button
                            data-testid={`delete-lawsuit-${lawsuit.id}`}
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(lawsuit.id)}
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

export default LawsuitManagement;